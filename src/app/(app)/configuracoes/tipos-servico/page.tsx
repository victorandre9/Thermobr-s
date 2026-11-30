import { and, asc, eq } from "drizzle-orm";
import { db } from "@/server/db";
import { material } from "@/server/db/schema";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir } from "@/server/auth/contexto";
import { listarCompetencias } from "@/server/services/competencias";
import { listarTiposServico, sugestaoKitPorUso } from "@/server/services/tipos-servico";
import { MODELOS_SERVICO } from "@/lib/modelos-servico";
import { ActionForm, Enviar } from "@/components/action-form";
import { Badge, Card, Campo, PageHeader } from "@/components/ui";
import { SeletorCompetencias, type OpcaoCompetencia } from "@/components/seletor-competencias";
import { formatQtd } from "@/lib/quantidade";
import { acaoAplicarSugestaoKit, acaoModelosServico, acaoTipoServico } from "../actions";

export const metadata = { title: "Tipos de serviço" };
const LINHAS_KIT = 8;

type Mat = { id: string; nome: string; especificacao: string | null; unidade: string };
type Tipo = Awaited<ReturnType<typeof listarTiposServico>>[number];

function Formulario({ t, catalogo, mats }: { t?: Tipo; catalogo: OpcaoCompetencia[]; mats: Mat[] }) {
  const kit = t?.kit ?? [];
  const p = t ? `t-${t.id}-` : "novo-";
  return (
    <ActionForm action={acaoTipoServico} className="space-y-3" resetar={!t}>
      {t && <><input type="hidden" name="id" value={t.id} /><input type="hidden" name="versao" value={t.versao} /></>}
      <div className="grid gap-3 sm:grid-cols-[1fr_140px_140px_120px]">
        <Campo rotulo="Nome" nome={`${p}nome`} obrigatorio><input id={`${p}nome`} name="nome" defaultValue={t?.nome} className="input" required placeholder="Ex.: Preventiva split" /></Campo>
        <Campo rotulo="Técnicos" nome={`${p}qtd`}><input id={`${p}qtd`} name="qtdProfissionais" type="number" min={1} max={10} defaultValue={t?.qtdProfissionais ?? 1} className="input" /></Campo>
        <Campo rotulo="Duração (min)" nome={`${p}dur`}><input id={`${p}dur`} name="duracaoMin" type="number" min={15} max={1440} step={15} defaultValue={t?.duracaoMin ?? 120} className="input" /></Campo>
        <Campo rotulo="Situação" nome={`${p}ativo`}><select id={`${p}ativo`} name="ativo" defaultValue={t?.ativo === false ? "0" : "1"} className="select"><option value="1">Ativo</option><option value="0">Inativo</option></select></Campo>
      </div>
      <SeletorCompetencias catalogo={catalogo} selecionadas={t?.competencias ?? []} legenda="Competências exigidas" />
      <fieldset><legend className="label">Kit de material (copiado para a OS na criação)</legend>
        <div className="grid gap-2 sm:grid-cols-2">{Array.from({ length: LINHAS_KIT }, (_, i) => (
          <div key={i} className="grid grid-cols-[1fr_100px] gap-2">
            <select name={`kit${i}_material`} defaultValue={kit[i]?.materialId ?? ""} className="select" aria-label={`Material ${i + 1} do kit`}><option value="">—</option>{mats.map((m) => <option key={m.id} value={m.id}>{m.nome} {m.especificacao ?? ""} ({m.unidade})</option>)}</select>
            <input name={`kit${i}_qtd`} defaultValue={kit[i] ? formatQtd(kit[i].quantidade) : ""} placeholder="Qtd." className="input" aria-label={`Quantidade ${i + 1} do kit`} />
          </div>
        ))}</div>
      </fieldset>
      <Campo rotulo="Materiais de referência (só texto — não reserva nada)" nome={`${p}ref`} dica="Lista de apoio para montar o kit real. O kit acima é o que reserva estoque."><textarea id={`${p}ref`} name="referencia" rows={3} defaultValue={t?.referencia ?? ""} className="textarea" /></Campo>
      <Enviar className={t ? "btn btn-ghost btn-sm" : "btn btn-primary"}>{t ? "Salvar alterações" : "Cadastrar tipo de serviço"}</Enviar>
    </ActionForm>
  );
}

function SugestaoUso({ t, s }: { t: Tipo; s: Awaited<ReturnType<typeof sugestaoKitPorUso>> }) {
  return (
    <div className="mt-3 rounded-lg border border-line p-3">
      <b className="text-[13px] text-navy">Sugestão pelo uso</b>
      <p className="hint !pl-0">Consumo conferido nas últimas {s.osAnalisadas} OS concluídas deste tipo. Entra no kit o material usado em pelo menos metade delas; quantidade = mediana de quando foi usado.</p>
      {!s.suficiente ? <p className="mt-1 text-[13px] text-muted">Ainda sem dados suficientes: {s.osAnalisadas} de {s.minimo} OS concluídas necessárias.</p> : s.linhas.length === 0 ? <p className="mt-1 text-[13px] text-muted">Nenhum consumo conferido nessas OS.</p> : (
        <ActionForm action={acaoAplicarSugestaoKit} className="mt-2 space-y-2"><input type="hidden" name="id" value={t.id} /><input type="hidden" name="versao" value={t.versao} />
          <div className="tbl-wrap"><table className="tbl"><thead><tr><th>Usar</th><th>Material</th><th>Usado em</th><th>Mediana</th><th>Média por OS</th><th>Sugerido</th></tr></thead>
            <tbody>{s.linhas.map((l) => (
              <tr key={l.materialId}><td><input type="checkbox" name="materiais" value={l.materialId} defaultChecked={l.incluir} aria-label={`Usar ${l.nome}`} /></td><td>{l.nome}</td><td>{l.presenca} de {s.osAnalisadas}</td><td>{formatQtd(l.mediana, l.unidade)}</td><td>{formatQtd(l.media, l.unidade)}</td><td><b>{formatQtd(l.sugerida, l.unidade)}</b></td></tr>
            ))}</tbody></table></div>
          <Enviar className="btn btn-ghost btn-sm">Usar como kit (substitui o kit atual)</Enviar>
        </ActionForm>
      )}
    </div>
  );
}

export default async function TiposServico() {
  const ctx = await exigirCtx(); exigir(ctx, "configuracao.gerenciar");
  const [tipos, catalogo, mats] = await Promise.all([
    listarTiposServico(db, ctx), listarCompetencias(db, ctx),
    db.select({ id: material.id, nome: material.nome, especificacao: material.especificacao, unidade: material.unidade }).from(material).where(and(eq(material.empresaId, ctx.empresaId), eq(material.ativo, true))).orderBy(asc(material.nome)),
  ]);
  const sugestoes = new Map(await Promise.all(tipos.map(async (t) => [t.id, await sugestaoKitPorUso(db, ctx, t.id)] as const)));
  return (
    <div className="max-w-4xl space-y-5">
      <PageHeader titulo="Tipos de serviço" voltar={{ href: "/configuracoes", rotulo: "Configurações" }} subtitulo="Ao escolher o tipo na Nova OS, competências, nº de técnicos, duração e kit são preenchidos (e podem ser editados naquela OS). Mudar o tipo aqui não altera OS já criadas." />
      {tipos.length === 0 && <Card><p className="text-[13px] text-muted">Nenhum tipo cadastrado ainda.</p></Card>}
      {tipos.map((t) => (
        <Card key={t.id}>
          <details>
            <summary className="flex cursor-pointer flex-wrap items-center gap-2">
              <b className="text-navy">{t.nome}</b>{!t.ativo && <Badge tom="neutro">inativo</Badge>}{t.modelo && <Badge tom="atencao" icone={false}>modelo</Badge>}
              <span className="text-[12.5px] text-muted">{t.qtdProfissionais} técnico(s) · {t.duracaoMin} min · {t.competencias.join(", ") || "sem competências"} · kit: {t.kit.length ? t.kit.map((k) => `${k.nome} ${formatQtd(k.quantidade, k.unidade)}`).join("; ") : "vazio"}</span>
            </summary>
            {t.modelo && <div className="mt-3"><Badge tom="atencao">Modelo genérico — revise antes de ativar</Badge></div>}
            <SugestaoUso t={t} s={sugestoes.get(t.id)!} />
            <div className="mt-3"><Formulario t={t} catalogo={catalogo} mats={mats} /></div>
          </details>
        </Card>
      ))}
      <Card titulo="Novo tipo de serviço"><Formulario catalogo={catalogo} mats={mats} /></Card>
      <Card titulo="Começar com modelos de partida (genéricos)">
        <p className="mb-3 text-[13px] text-text-2">Modelos de mercado para quem ainda não sabe os kits. São criados <b>inativos e sem kit</b> — só com competências, técnicos, duração e uma lista de materiais de referência em texto. Revise, ative e deixe o kit real vir do uso (&quot;Sugestão pelo uso&quot;).</p>
        <ActionForm action={acaoModelosServico} className="space-y-2">
          {MODELOS_SERVICO.map((m) => (
            <label key={m.chave} className="flex gap-2 rounded-lg border border-line p-2 text-[13px]"><input type="checkbox" name="modelos" value={m.chave} className="mt-1" />
              <span><b>{m.nome}</b> · {m.qtdProfissionais} técnico(s) · {m.duracaoMin} min<span className="block text-[12.5px] text-muted">Referência: {m.referencia.join("; ")}</span></span></label>
          ))}
          <Enviar className="btn btn-ghost">Criar modelos escolhidos (inativos)</Enviar>
        </ActionForm>
      </Card>
    </div>
  );
}
