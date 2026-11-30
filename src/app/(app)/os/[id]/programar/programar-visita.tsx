"use client";
import { useMemo, useState } from "react";
import { ActionForm, Enviar } from "@/components/action-form";
import { Card, Campo } from "@/components/ui";
import { ListaCandidatos, sugestaoInicial, useRecomendacao } from "@/components/sugestao-tecnicos";
import { acaoAgendar } from "../../actions";

type Vaga = { id: string; nome: string; horaInicio: string; horaFim: string };
type Op = { id: string; nome: string };

/**
 * Programação da visita sem campos escondidos: a recomendação é recalculada sozinha ao mudar dia, hora,
 * veículo ou ferramentas, e o envio usa exatamente o que está na tela (CP-03/CP-04).
 */
export function ProgramarVisita({ osId, visitaId, reagendamento, vagas, veiculos, exclusivas, inicial, atuais }: {
  osId: string; visitaId: string; reagendamento: boolean; vagas: Vaga[]; veiculos: Op[]; exclusivas: Op[];
  inicial: { dia: string; hi: string; hf: string }; atuais: string[];
}) {
  const [dia, setDia] = useState(inicial.dia);
  const [hi, setHi] = useState(inicial.hi);
  const [hf, setHf] = useState(inicial.hf);
  const [veiculoId, setVeiculoId] = useState("");
  const [ferramentas, setFerramentas] = useState<string[]>([]);
  const [escolha, setEscolha] = useState<{ selecionados: string[]; responsavel: string | null } | null>(null);

  const consulta = useMemo(() => {
    if (!dia || !hi || !hf) return null;
    const p = new URLSearchParams({ osId, visitaId, dia, hi, hf });
    if (veiculoId) p.set("veiculoId", veiculoId);
    if (ferramentas.length) p.set("ferramentas", ferramentas.join(","));
    return p.toString();
  }, [osId, visitaId, dia, hi, hf, veiculoId, ferramentas]);
  const rec = useRecomendacao(consulta);
  // sugestão só a partir de um resultado que corresponde ao que está na tela; depois a escolha é do gestor
  const atual = escolha ?? (rec.dados && rec.chave === consulta ? sugestaoInicial(rec.dados, atuais) : { selecionados: [], responsavel: null });

  return (
    <div className="space-y-5">
      <Card titulo="1. Intervalo e recursos">
        <div className="grid gap-3 sm:grid-cols-[1fr_120px_120px_1fr]">
          <Campo rotulo="Dia" nome="dia"><input id="dia" type="date" value={dia} onChange={(e) => setDia(e.target.value)} className="input" required /></Campo>
          <Campo rotulo="Início" nome="hi"><input id="hi" type="time" value={hi} onChange={(e) => setHi(e.target.value)} className="input" required /></Campo>
          <Campo rotulo="Fim" nome="hf"><input id="hf" type="time" value={hf} onChange={(e) => setHf(e.target.value)} className="input" required /></Campo>
          <Campo rotulo="Veículo (recurso exclusivo)" nome="veiculoSel"><select id="veiculoSel" value={veiculoId} onChange={(e) => setVeiculoId(e.target.value)} className="select"><option value="">—</option>{veiculos.map((x) => <option key={x.id} value={x.id}>{x.nome}</option>)}</select></Campo>
        </div>
        {vagas.length > 0 && <div className="mt-3 flex flex-wrap gap-2">{vagas.map((g) => (
          <button key={g.id} type="button" className="chip" aria-pressed={hi === g.horaInicio.slice(0, 5) && hf === g.horaFim.slice(0, 5)} aria-current={hi === g.horaInicio.slice(0, 5) && hf === g.horaFim.slice(0, 5) ? "true" : undefined} onClick={() => { setHi(g.horaInicio.slice(0, 5)); setHf(g.horaFim.slice(0, 5)); }}>{g.nome} {g.horaInicio.slice(0, 5)}–{g.horaFim.slice(0, 5)}</button>
        ))}{vagas.length >= 2 && <button type="button" className="chip" onClick={() => { setHi(vagas[0].horaInicio.slice(0, 5)); setHf(vagas[vagas.length - 1].horaFim.slice(0, 5)); }}>Dia inteiro (várias vagas)</button>}</div>}
        {exclusivas.length > 0 && <fieldset className="mt-3"><legend className="label">Ferramentas exclusivas a reservar</legend><div className="flex flex-wrap gap-3">{exclusivas.map((f) => (
          <label key={f.id} className="flex items-center gap-1 text-[13px]"><input type="checkbox" checked={ferramentas.includes(f.id)} onChange={(e) => setFerramentas(e.target.checked ? [...ferramentas, f.id] : ferramentas.filter((x) => x !== f.id))} />{f.nome}</label>
        ))}</div></fieldset>}
      </Card>
      <Card titulo="2. Técnicos indicados">
        <ActionForm action={acaoAgendar} className="space-y-3">
          <input type="hidden" name="osId" value={osId} /><input type="hidden" name="visitaId" value={visitaId} />
          <input type="hidden" name="dia" value={dia} /><input type="hidden" name="horaInicio" value={hi} /><input type="hidden" name="horaFim" value={hf} />
          {veiculoId && <input type="hidden" name="veiculoId" value={veiculoId} />}
          {ferramentas.map((f) => <input key={f} type="hidden" name="ferramentas" value={f} />)}
          {atual.selecionados.map((p) => <input key={p} type="hidden" name="profissionais" value={p} />)}
          {atual.responsavel && <input type="hidden" name="responsavelId" value={atual.responsavel} />}
          <ListaCandidatos dados={rec.dados} carregando={rec.carregando} erro={rec.erro} selecionados={atual.selecionados} responsavel={atual.responsavel} onChange={(s, r) => setEscolha({ selecionados: s, responsavel: r })} idErro="programar" />
          {reagendamento && <Campo rotulo="Motivo do reagendamento" nome="motivo" obrigatorio><input id="motivo" name="motivo" className="input" required /></Campo>}
          <p className="hint">A escolha é sua: a indicação não agenda sozinha. Profissionais não elegíveis só serão aceitos se não houver conflito; sobreposição é bloqueada no servidor.</p>
          <Enviar className="btn btn-primary btn-lg">Confirmar agendamento</Enviar>
        </ActionForm>
      </Card>
    </div>
  );
}
