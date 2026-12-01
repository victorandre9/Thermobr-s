"use client";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Loader2, OctagonAlert, Plus, Trash2 } from "lucide-react";
import type { EstadoAcao } from "@/components/action-form";
import { Aviso, Card, Campo } from "@/components/ui";
import { ListaCandidatos, sugestaoInicial, useRecomendacao } from "@/components/sugestao-tecnicos";
import { acaoCriarOSCompleta } from "../actions";
import type { PayloadOSCompleta } from "./tipos";
import { BuscaCliente } from "./busca-cliente";

type Op = { id: string; nome: string };
type Mat = { id: string; nome: string; especificacao: string | null; unidade: string };
type Tipo = { id: string; nome: string; competencias: string[]; qtdProfissionais: number; duracaoMin: number; referencia: string | null; kit: Array<{ materialId: string; quantidade: string }> };
type Vaga = { id: string; nome: string; horaInicio: string; horaFim: string };
type Opcoes = {
  locais: Array<{ id: string; nome: string; logradouro: string | null; numero: string | null; bairro: string | null }>;
  contatos: Array<{ id: string; nome: string; telefone: string | null }>;
  equipamentos: Array<{ id: string; localId: string | null; identificacao: string | null; tipo: string; marca: string | null; modelo: string | null }>;
  contratos: Array<{ id: string; numero: string }>;
  oss: Array<{ id: string; numero: number; descricao: string }>;
  historico?: Array<{ equipamentoId: string; nome: string; servicos: Array<{ servico: string | null; resultado: string | null; quando: string | null; osNumero: number }> }>;
};
type LinhaKit = { chave: number; materialId: string; quantidade: string };

const ORIGENS = { avulso: "Serviço avulso", contrato: "Visita de contrato", retorno_garantia: "Retorno / garantia" } as const;
const PRIORIDADES = { baixa: "Baixa", normal: "Normal", alta: "Alta", urgente: "Urgente" } as const;
/** Seção da tela para cada campo de erro devolvido pelo servidor. */
const SECAO_DO_CAMPO: Record<string, string> = {
  clienteId: "cliente", localId: "cliente", contatoId: "cliente", contratoId: "cliente", osOrigemId: "cliente",
  tipoServicoId: "tipo", competencias: "tipo", qtdProfissionais: "tipo", kit: "kit", descricao: "descricao", agenda: "agenda", equipe: "agenda",
};

const somarMin = (hhmm: string, min: number) => {
  const [h, m] = hhmm.split(":").map(Number); const t = Math.min(h * 60 + m + min, 23 * 60 + 59);
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};
const qtdBR = (q: string) => { const n = Number(q); return Number.isFinite(n) ? n.toLocaleString("pt-BR", { maximumFractionDigits: 3, useGrouping: false }) : q; };
const num = (q: string) => Number(q.trim().replace(",", "."));
const novaChave = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

/** Último serviço do equipamento — ajuda a decidir o tipo de serviço sem abrir outra tela. */
function UltimoServico({ s }: { s?: { servico: string | null; resultado: string | null; quando: string | null; osNumero: number } }) {
  if (!s) return <span className="block text-[12.5px] text-muted">Sem serviço anterior registrado</span>;
  const dia = s.quando ? new Date(s.quando).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : "—";
  return <span className="block text-[12.5px] text-text-2">Último: {dia} · {s.servico ?? "serviço sem descrição"} (OS {s.osNumero}{s.resultado === "parcial" ? ", parcial" : s.resultado === "nao_realizado" ? ", não realizado" : ""})</span>;
}

export function NovaOSCompleta({ clientes, tipos, catalogo, vagas, veiculos, exclusivas, materiais, perms, inicial }: {
  clientes: Op[]; tipos: Tipo[]; catalogo: Array<{ codigo: string; nome: string }>; vagas: Vaga[]; veiculos: Op[]; exclusivas: Op[]; materiais: Mat[];
  perms: { agenda: boolean; material: boolean; verMaterial: boolean }; inicial: { clienteId: string | null; dia: string };
}) {
  const router = useRouter();
  const [estado, formAction, enviando] = useActionState<EstadoAcao, FormData>(acaoCriarOSCompleta, null);
  const [idem] = useState(novaChave); // mesma chave enquanto a tela estiver aberta: toque duplo não duplica (AC-008)

  // ---- cliente
  const [clienteId, setClienteId] = useState(inicial.clienteId ?? "");
  const [opcoes, setOpcoes] = useState<Opcoes | null>(null);
  const [carregandoCli, setCarregandoCli] = useState(false); const [erroCli, setErroCli] = useState("");
  const [localId, setLocalId] = useState(""); const [contatoId, setContatoId] = useState("");
  const [equipamentos, setEquipamentos] = useState<string[]>([]);
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [origem, setOrigem] = useState<keyof typeof ORIGENS>("avulso");
  const [contratoId, setContratoId] = useState(""); const [osOrigemId, setOsOrigemId] = useState("");
  const [prioridade, setPrioridade] = useState<keyof typeof PRIORIDADES>("normal");
  const [aprovada, setAprovada] = useState(true);
  // ---- tipo e kit
  const [tipoId, setTipoId] = useState("");
  const [competencias, setCompetencias] = useState<string[]>([]);
  const [qtd, setQtd] = useState(1);
  const [duracao, setDuracao] = useState(120);
  const [kit, setKit] = useState<LinhaKit[]>([]);
  const editado = useRef({ competencias: false, qtd: false, duracao: false, kit: false, descricao: false, fim: false });
  const seq = useRef(0);
  const [descricao, setDescricao] = useState("");
  const [instrucoes, setInstrucoes] = useState("");
  // ---- agenda
  const [agendar, setAgendar] = useState(perms.agenda);
  const [dia, setDia] = useState(inicial.dia);
  const [hi, setHi] = useState(vagas[0]?.horaInicio.slice(0, 5) ?? "08:00");
  const [hf, setHf] = useState(somarMin(vagas[0]?.horaInicio.slice(0, 5) ?? "08:00", 120));
  const [veiculoId, setVeiculoId] = useState("");
  const [ferramentas, setFerramentas] = useState<string[]>([]);
  const [escolha, setEscolha] = useState<{ selecionados: string[]; responsavel: string | null } | null>(null);
  const [disp, setDisp] = useState<{ verificado: boolean; disponivel: Record<string, string> } | null>(null);

  // carrega locais/equipamentos do cliente sem recarregar a página (CP-10)
  useEffect(() => {
    setOpcoes(null); setLocalId(""); setContatoId(""); setEquipamentos([]); setContratoId(""); setOsOrigemId("");
    if (!clienteId) return;
    const ctrl = new AbortController(); setCarregandoCli(true); setErroCli("");
    fetch(`/api/clientes/${clienteId}/opcoes`, { signal: ctrl.signal, cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then((o: Opcoes) => {
      setOpcoes(o);
      if (o.locais.length === 1) setLocalId(o.locais[0].id);
      if (o.contatos.length === 1) setContatoId(o.contatos[0].id);
      if (o.equipamentos.length === 1) setEquipamentos([o.equipamentos[0].id]);
      setCarregandoCli(false);
    }).catch((e) => { setCarregandoCli(false); if ((e as Error)?.name !== "AbortError") setErroCli("Não foi possível carregar locais e equipamentos deste cliente. Escolha o cliente de novo."); });
    return () => ctrl.abort();
  }, [clienteId]);

  // fim = início + duração do tipo (até o gestor mexer no fim)
  useEffect(() => { if (!editado.current.fim) setHf(somarMin(hi, duracao)); }, [hi, duracao]);

  // aviso de falta antes de salvar (CP-08)
  const kitMats = kit.filter((k) => k.materialId).map((k) => k.materialId).sort().join(",");
  useEffect(() => {
    if (!kitMats || !perms.verMaterial) { setDisp(null); return; }
    const ctrl = new AbortController();
    fetch(`/api/materiais/disponibilidade?m=${kitMats}`, { signal: ctrl.signal, cache: "no-store" }).then((r) => r.json()).then(setDisp).catch(() => {});
    return () => ctrl.abort();
  }, [kitMats, perms.verMaterial]);

  function aplicarTipo(id: string) {
    const t = tipos.find((x) => x.id === id);
    setTipoId(id);
    if (!t) return;
    const e = editado.current;
    const algum = e.competencias || e.qtd || e.duracao || e.kit;
    const substituir = !algum || window.confirm("Você já editou competências, técnicos, duração ou kit. Substituir pelos valores do novo tipo de serviço?");
    if (substituir || !e.competencias) setCompetencias(t.competencias);
    if (substituir || !e.qtd) setQtd(t.qtdProfissionais);
    if (substituir || !e.duracao) setDuracao(t.duracaoMin);
    if (substituir || !e.kit) setKit(t.kit.map((k) => ({ chave: ++seq.current, materialId: k.materialId, quantidade: qtdBR(k.quantidade) })));
    if (substituir) Object.assign(e, { competencias: false, qtd: false, duracao: false, kit: false });
    if (!e.descricao) setDescricao(t.nome);
  }

  // recomendação recalculada a cada mudança (sem botão "Verificar")
  const consulta = useMemo(() => {
    if (!perms.agenda || !agendar || !clienteId || !dia || !hi || !hf) return null;
    const p = new URLSearchParams({ clienteId, dia, hi, hf, qtd: String(qtd) });
    if (localId) p.set("localId", localId);
    if (equipamentos.length) p.set("eq", equipamentos.join(","));
    if (competencias.length) p.set("comp", competencias.join(","));
    if (veiculoId) p.set("veiculoId", veiculoId);
    if (ferramentas.length) p.set("ferramentas", ferramentas.join(","));
    return p.toString();
  }, [perms.agenda, agendar, clienteId, localId, equipamentos, competencias, qtd, dia, hi, hf, veiculoId, ferramentas]);
  const rec = useRecomendacao(consulta);
  const equipe = escolha ?? (rec.dados && rec.chave === consulta ? sugestaoInicial(rec.dados) : { selecionados: [], responsavel: null });

  // sucesso → abre a OS; erro → foco na seção do problema
  useEffect(() => {
    if (estado?.ok && estado.redirecionar) router.push(estado.redirecionar);
    if (estado && !estado.ok) document.getElementById(`sec-${(estado.campo && SECAO_DO_CAMPO[estado.campo]) || "salvar"}`)?.focus();
  }, [estado, router]);
  const erroEm = (secao: string) => estado && !estado.ok && ((estado.campo && SECAO_DO_CAMPO[estado.campo]) || "salvar") === secao ? estado.erro : null;

  const faltas = disp?.verificado ? kit.filter((k) => k.materialId && num(k.quantidade) > Number(disp.disponivel[k.materialId] ?? 0)) : [];

  function salvar() {
    const payload: PayloadOSCompleta = {
      os: { origem, clienteId, localId: localId || null, contatoId: contatoId || null, descricao, prioridade, contratoId: origem === "contrato" ? contratoId || null : null, osOrigemId: origem === "retorno_garantia" ? osOrigemId || null : null, equipamentos, aprovada: origem === "avulso" ? aprovada : undefined, tipoServicoId: tipoId || null, competencias, qtdProfissionais: qtd },
      kit: kit.filter((k) => k.materialId).map((k) => ({ materialId: k.materialId, quantidade: k.quantidade })),
      instrucoes: instrucoes || null,
      agenda: perms.agenda && agendar ? { dia, horaInicio: hi, horaFim: hf, profissionais: equipe.selecionados, responsavelId: equipe.responsavel, veiculoId: veiculoId || null, ferramentas } : null,
    };
    const fd = new FormData(); fd.set("payload", JSON.stringify(payload)); fd.set("_idem", idem);
    startTransition(() => formAction(fd)); // sem <form action>: o React não limpa a tela em caso de erro
  }

  const Erro = ({ secao }: { secao: string }) => { const e = erroEm(secao); return e ? <div id={`err-${secao}`} role="alert" className="mt-3 flex gap-2 rounded-lg border border-bad-line bg-bad-soft px-3 py-2 text-[13px] text-bad"><OctagonAlert size={16} className="mt-0.5 shrink-0" />{e}</div> : null; };
  const secao = (id: string) => ({ id: `sec-${id}`, tabIndex: -1, "aria-describedby": erroEm(id) ? `err-${id}` : undefined, className: "outline-none" });

  return (
    <form onSubmit={(e) => { e.preventDefault(); salvar(); }} className="space-y-4" noValidate>
      <div {...secao("cliente")}><Card titulo="1. Cliente">
        <div className="grid gap-3 sm:grid-cols-2">
          <BuscaCliente onEscolher={setClienteId} />
          <Campo rotulo="Cliente" nome="cliente" obrigatorio><select id="cliente" value={clienteId} onChange={(e) => setClienteId(e.target.value)} className="select" required><option value="">Selecione…</option>{clientes.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
          {erroCli && <p role="alert" className="text-[13px] text-bad sm:col-span-2">{erroCli}</p>}
          {carregandoCli && <p className="hint flex items-center gap-2 self-end"><Loader2 size={14} className="animate-spin" aria-hidden />Carregando locais e equipamentos…</p>}
          {opcoes && <>
            <Campo rotulo="Local" nome="local"><select id="local" value={localId} onChange={(e) => setLocalId(e.target.value)} className="select"><option value="">—</option>{opcoes.locais.map((l) => <option key={l.id} value={l.id}>{l.nome}{[l.logradouro, l.numero, l.bairro].some(Boolean) ? ` — ${[l.logradouro, l.numero, l.bairro].filter(Boolean).join(", ")}` : ""}</option>)}</select></Campo>
            <Campo rotulo="Contato" nome="contato"><select id="contato" value={contatoId} onChange={(e) => setContatoId(e.target.value)} className="select"><option value="">—</option>{opcoes.contatos.map((c) => <option key={c.id} value={c.id}>{c.nome} {c.telefone ?? ""}</option>)}</select></Campo>
            <fieldset className="sm:col-span-2"><legend className="label">Equipamentos</legend>
              {opcoes.equipamentos.length === 0 ? <p className="hint">Cliente sem equipamentos cadastrados.</p> : <div className="grid gap-1 sm:grid-cols-2">{opcoes.equipamentos.map((e) => (
                <label key={e.id} className="flex min-h-toque items-start gap-2 py-1 text-[13.5px]"><input type="checkbox" className="mt-1" checked={equipamentos.includes(e.id)} onChange={(ev) => setEquipamentos(ev.target.checked ? [...equipamentos, e.id] : equipamentos.filter((x) => x !== e.id))} />
                  <span>{[e.identificacao, e.tipo, e.marca, e.modelo].filter(Boolean).join(" · ")}<UltimoServico s={opcoes.historico?.find((h) => h.equipamentoId === e.id)?.servicos[0]} /></span></label>
              ))}</div>}
            </fieldset>
          </>}
        </div>
        <button type="button" className="mt-3 text-[13px] font-semibold text-ice-strong" aria-expanded={maisOpcoes} onClick={() => setMaisOpcoes(!maisOpcoes)}>{maisOpcoes ? "Menos opções" : "Mais opções (origem, contrato, retorno, prioridade)"}</button>
        {maisOpcoes && <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <Campo rotulo="Origem" nome="origem"><select id="origem" value={origem} onChange={(e) => setOrigem(e.target.value as keyof typeof ORIGENS)} className="select">{Object.entries(ORIGENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          <Campo rotulo="Prioridade" nome="prioridade"><select id="prioridade" value={prioridade} onChange={(e) => setPrioridade(e.target.value as keyof typeof PRIORIDADES)} className="select">{Object.entries(PRIORIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Campo>
          {origem === "contrato" && <Campo rotulo="Contrato" nome="contrato" obrigatorio><select id="contrato" value={contratoId} onChange={(e) => setContratoId(e.target.value)} className="select"><option value="">—</option>{opcoes?.contratos.map((k) => <option key={k.id} value={k.id}>{k.numero}</option>)}</select></Campo>}
          {origem === "retorno_garantia" && <Campo rotulo="OS original" nome="osOrigem" obrigatorio><select id="osOrigem" value={osOrigemId} onChange={(e) => setOsOrigemId(e.target.value)} className="select"><option value="">—</option>{opcoes?.oss.map((o) => <option key={o.id} value={o.id}>#{o.numero} — {o.descricao.slice(0, 40)}</option>)}</select></Campo>}
          {origem === "avulso" && <label className="flex items-center gap-2 self-end text-[13.5px]"><input type="checkbox" checked={aprovada} onChange={(e) => setAprovada(e.target.checked)} />Serviço já aprovado pelo cliente (desmarcado: fica em rascunho e não gera cobrança)</label>}
        </div>}
        <Erro secao="cliente" />
      </Card></div>

      <div {...secao("tipo")}><Card titulo="2. Tipo de serviço">
        {tipos.length === 0 ? <Aviso tom="atencao">Nenhum tipo de serviço cadastrado. Cadastre em Configurações → Tipos de serviço, ou use o formulário clássico.</Aviso> : (
          <div className="grid gap-3 sm:grid-cols-[1fr_130px_150px]">
            <Campo rotulo="Tipo de serviço" nome="tipo"><select id="tipo" value={tipoId} onChange={(e) => aplicarTipo(e.target.value)} className="select"><option value="">Selecione…</option>{tipos.map((t) => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Campo>
            <Campo rotulo="Técnicos" nome="qtd"><input id="qtd" type="number" min={1} max={10} value={qtd} onChange={(e) => { editado.current.qtd = true; setQtd(Math.max(1, Math.min(10, Number(e.target.value) || 1))); }} className="input" /></Campo>
            <Campo rotulo="Duração (min)" nome="duracao"><input id="duracao" type="number" min={15} step={15} value={duracao} onChange={(e) => { editado.current.duracao = true; setDuracao(Math.max(15, Number(e.target.value) || 15)); }} className="input" /></Campo>
          </div>
        )}
        <fieldset className="mt-3"><legend className="label">Competências exigidas</legend>
          {catalogo.length === 0 ? <p className="hint">Nenhuma competência cadastrada.</p> : <div className="flex flex-wrap gap-x-4 gap-y-1">{catalogo.map((c) => (
            <label key={c.codigo} className="flex items-center gap-1.5 text-[13px]"><input type="checkbox" checked={competencias.includes(c.codigo)} onChange={(e) => { editado.current.competencias = true; setCompetencias(e.target.checked ? [...competencias, c.codigo] : competencias.filter((x) => x !== c.codigo)); }} />{c.nome}</label>
          ))}</div>}
        </fieldset>
        <Erro secao="tipo" />
      </Card></div>

      <div {...secao("kit")}><Card titulo="3. Kit de material">
        {kit.length === 0 && <p className="hint">Sem material previsto. Escolha um tipo de serviço ou adicione abaixo.</p>}
        {(() => { const ref = tipos.find((t) => t.id === tipoId)?.referencia; return ref ? <p className="mb-2 text-[12.5px] text-muted"><b>Materiais de referência do tipo</b> (só texto, não reserva): {ref.split("\n").join("; ")}</p> : null; })()}
        <ul className="space-y-2">{kit.map((k, i) => {
          const d = disp?.verificado && k.materialId ? Number(disp.disponivel[k.materialId] ?? 0) : null;
          const m = materiais.find((x) => x.id === k.materialId);
          const falta = d !== null && num(k.quantidade) > d;
          return (
            <li key={k.chave} className="grid items-center gap-2 sm:grid-cols-[1fr_110px_150px_auto]">
              <select value={k.materialId} onChange={(e) => { editado.current.kit = true; setKit(kit.map((x) => x.chave === k.chave ? { ...x, materialId: e.target.value } : x)); }} className="select" aria-label={`Material ${i + 1}`}><option value="">Material…</option>{materiais.map((mm) => <option key={mm.id} value={mm.id}>{mm.nome} {mm.especificacao ?? ""} ({mm.unidade})</option>)}</select>
              <input value={k.quantidade} onChange={(e) => { editado.current.kit = true; setKit(kit.map((x) => x.chave === k.chave ? { ...x, quantidade: e.target.value } : x)); }} className="input" aria-label={`Quantidade ${i + 1}`} inputMode="decimal" />
              <span className={`text-[12.5px] ${falta ? "font-semibold text-warn" : "text-muted"}`}>{d === null ? (k.materialId && !perms.verMaterial ? "saldo não verificado" : "") : `${falta ? "falta · " : ""}disp. ${d.toLocaleString("pt-BR", { maximumFractionDigits: 3 })} ${m?.unidade ?? ""}`}</span>
              <button type="button" className="btn btn-ghost btn-sm" aria-label={`Remover material ${i + 1}`} onClick={() => { editado.current.kit = true; setKit(kit.filter((x) => x.chave !== k.chave)); }}><Trash2 size={14} /></button>
            </li>
          );
        })}</ul>
        <button type="button" className="btn btn-ghost btn-sm mt-2" onClick={() => { editado.current.kit = true; setKit([...kit, { chave: ++seq.current, materialId: "", quantidade: "1" }]); }}><Plus size={14} />Adicionar material</button>
        {faltas.length > 0 && <div className="mt-3"><Aviso tom="atencao">Sem saldo suficiente para: {faltas.map((f) => materiais.find((m) => m.id === f.materialId)?.nome).join(", ")}. A OS será salva mesmo assim e ficará aguardando material.</Aviso></div>}
        {!perms.material && kit.length > 0 && <p className="hint mt-2">Você não movimenta material: o kit fica previsto e o almoxarifado faz a reserva.</p>}
        <Erro secao="kit" />
      </Card></div>

      <div {...secao("agenda")}><Card titulo="4. Data e técnicos">
        {!perms.agenda ? <Aviso tom="info">Você não tem permissão de agenda: a OS será criada sem visita, com o kit previsto. Quem gerencia a agenda programa depois.</Aviso> : <>
          <label className="mb-3 flex items-center gap-2 text-[13.5px]"><input type="checkbox" checked={!agendar} onChange={(e) => setAgendar(!e.target.checked)} />Ainda sem data (a visita vai para a fila &quot;Sem técnico&quot;)</label>
          <fieldset disabled={!agendar} className={agendar ? "" : "opacity-60"}>
            <div className="grid gap-3 sm:grid-cols-[1fr_120px_120px_1fr]">
              <Campo rotulo="Dia" nome="dia"><input id="dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="input" /></Campo>
              <Campo rotulo="Início" nome="hi"><input id="hi" type="time" value={hi} onChange={(e) => setHi(e.target.value)} className="input" /></Campo>
              <Campo rotulo="Fim" nome="hf"><input id="hf" type="time" value={hf} onChange={(e) => { editado.current.fim = true; setHf(e.target.value); }} className="input" /></Campo>
              <Campo rotulo="Veículo (recurso exclusivo)" nome="veiculo"><select id="veiculo" value={veiculoId} onChange={(e) => setVeiculoId(e.target.value)} className="select"><option value="">—</option>{veiculos.map((v) => <option key={v.id} value={v.id}>{v.nome}</option>)}</select></Campo>
            </div>
            {vagas.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{vagas.map((g) => {
              const on = hi === g.horaInicio.slice(0, 5);
              return <button key={g.id} type="button" className="chip" aria-pressed={on} aria-current={on ? "true" : undefined} onClick={() => { editado.current.fim = false; setHi(g.horaInicio.slice(0, 5)); }}>{g.nome} {g.horaInicio.slice(0, 5)}</button>;
            })}</div>}
            {exclusivas.length > 0 && <fieldset className="mt-3"><legend className="label">Ferramentas exclusivas</legend><div className="flex flex-wrap gap-3">{exclusivas.map((f) => (
              <label key={f.id} className="flex items-center gap-1 text-[13px]"><input type="checkbox" checked={ferramentas.includes(f.id)} onChange={(e) => setFerramentas(e.target.checked ? [...ferramentas, f.id] : ferramentas.filter((x) => x !== f.id))} />{f.nome}</label>
            ))}</div></fieldset>}
            <div className="mt-4">
              {!clienteId ? <p className="hint">Escolha o cliente para ver os técnicos indicados.</p> :
                <ListaCandidatos dados={rec.dados} carregando={rec.carregando} erro={rec.erro} selecionados={equipe.selecionados} responsavel={equipe.responsavel} onChange={(s, r) => setEscolha({ selecionados: s, responsavel: r })} idErro="agenda" />}
            </div>
          </fieldset>
        </>}
        <Erro secao="agenda" />
      </Card></div>

      <div {...secao("descricao")}><Card titulo="5. Descrição">
        <Campo rotulo="Descrição da solicitação" nome="descricao" obrigatorio><textarea id="descricao" rows={2} value={descricao} onChange={(e) => { editado.current.descricao = true; setDescricao(e.target.value); }} className="textarea" /></Campo>
        <div className="mt-3"><Campo rotulo="Instruções para o técnico (opcional)" nome="instrucoes"><textarea id="instrucoes" rows={2} value={instrucoes} onChange={(e) => setInstrucoes(e.target.value)} className="textarea" /></Campo></div>
        <Erro secao="descricao" />
      </Card></div>

      <div {...secao("salvar")} className="sticky bottom-3 z-10 outline-none">
        <div className="card flex flex-wrap items-center gap-3 p-3">
          <button type="submit" className="btn btn-primary btn-lg" disabled={enviando || !clienteId} aria-busy={enviando}>{enviando ? <><Loader2 size={16} className="animate-spin" aria-hidden />Salvando…</> : perms.agenda && agendar ? "Criar OS e agendar" : "Criar OS"}</button>
          <span className="text-[12.5px] text-muted">{perms.agenda && agendar ? (equipe.responsavel ? `${dia.split("-").reverse().join("/")} ${hi}–${hf} · responsável: ${rec.dados?.candidatos.find((c) => c.profissionalId === equipe.responsavel)?.nome ?? "—"}` : "Escolha ao menos um técnico ou marque “Ainda sem data”.") : "A visita ficará na fila “Sem técnico”."}</span>
          {estado?.ok && <span role="status" className="flex items-center gap-1 text-[13px] text-ok"><CheckCircle2 size={16} />{estado.msg}</span>}
        </div>
        <Erro secao="salvar" />
      </div>
    </form>
  );
}
