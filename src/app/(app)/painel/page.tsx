import Link from "next/link";
import { Phone, RefreshCw, UserX } from "lucide-react";
import { db } from "@/server/db";
import { exigirCtx } from "@/server/auth/sessao";
import { exigir, pode } from "@/server/auth/contexto";
import { painelDoDia } from "@/server/services/painel";
import { Card, PageHeader, Vazio } from "@/components/ui";
import { SeloStatus, situacaoVisitaStatus, type StatusVisual } from "@/components/campo";
import { fmtDia, fmtHora } from "@/lib/datas";
import { HORA_FIM, HORA_INI, agruparPorBairro } from "@/lib/painel";
import { MapPinned } from "lucide-react";
import { linkTelefone } from "@/lib/tecnico";
import { ArrasteReatribuir, Reatribuir } from "./reatribuir";

export const metadata = { title: "Painel do dia" };
export const dynamic = "force-dynamic";

// cor do bloco por status (mesmos tokens do selo) — classes por extenso para o Tailwind gerar
const BLOCO: Record<StatusVisual, string> = {
  agendada: "bg-st-agendada-bg text-st-agendada border-st-agendada",
  "a-caminho": "bg-st-a-caminho-bg text-st-a-caminho border-st-a-caminho",
  execucao: "bg-st-execucao-bg text-st-execucao border-st-execucao",
  concluida: "bg-st-concluida-bg text-st-concluida border-st-concluida",
  atrasada: "bg-st-atrasada-bg text-st-atrasada border-st-atrasada",
  atencao: "bg-st-atencao-bg text-st-atencao border-st-atencao",
  cancelada: "bg-st-cancelada-bg text-st-cancelada border-st-cancelada",
};

/** Painel do dia do gestor: atrasadas no topo (Ligar / Reatribuir), linha do tempo por técnico, "Atualizado às…". */
export default async function Painel() {
  const ctx = await exigirCtx(); exigir(ctx, "agenda.ver", "empresa");
  const agora = new Date();
  const p = await painelDoDia(db, ctx, agora);
  const gerencia = pode(ctx, "agenda.gerenciar");
  const opcoes = p.tecnicos.map((t) => ({ id: t.id, nome: t.nome }));
  const bairros = agruparPorBairro(p.tecnicos.flatMap((t) => t.blocos.map((b) => ({ visitaId: b.visitaId, bairro: b.bairro, situacao: b.situacao, resultado: b.resultado, aCaminho: b.aCaminho, tecnico: t.nome, inicio: b.inicio, fim: b.fim }))), agora);
  const ROT: Record<string, string> = { atrasada: "atrasada(s)", "a-caminho": "a caminho", execucao: "em atendimento", agendada: "agendada(s)", concluida: "concluída(s)", atencao: "parcial/pendente" };
  const ORDEM = ["atrasada", "a-caminho", "execucao", "agendada", "atencao", "concluida"] as const;
  const horas = Array.from({ length: HORA_FIM - HORA_INI + 1 }, (_, i) => HORA_INI + i);
  return (
    <div className="space-y-5">
      <PageHeader titulo="Painel do dia" subtitulo={<>{fmtDia(p.dia)} · Atualizado às {fmtHora(p.atualizadoEm)}</>}
        acoes={<><Link href="/painel" className="btn btn-ghost"><RefreshCw size={16} aria-hidden="true" />Atualizar</Link>{p.semTecnico > 0 && <Link href="/agenda#sem-tecnico" className="btn btn-ghost"><UserX size={16} aria-hidden="true" />Sem técnico ({p.semTecnico})</Link>}</>} />

      <section aria-labelledby="h-atrasadas">
        <h2 id="h-atrasadas" className="mb-2 text-[16px] font-semibold text-navy">Atrasadas ({p.atrasadas.length})</h2>
        {p.atrasadas.length === 0 ? <div className="card"><Vazio titulo="Nenhuma visita atrasada agora">O que passar do horário aparece aqui primeiro.</Vazio></div> : (
          <ul className="grid gap-3 lg:grid-cols-2">{p.atrasadas.map((a) => {
            const tel = linkTelefone(a.telefone);
            return (
              <li key={a.visitaId} className="rounded-card border-l-4 border-st-atrasada bg-surface p-4 shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0"><Link href={`/visitas/${a.visitaId}`} className="font-bold text-navy hover:underline">{a.clienteNome}</Link>
                    <div className="text-[13px] text-text-2">OS {a.osNumero} · {fmtHora(a.inicio)}–{fmtHora(a.fim)}{a.bairro ? ` · ${a.bairro}` : ""} · {a.tecnicos}</div></div>
                  <SeloStatus st="atrasada">{a.motivo}</SeloStatus>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {tel && <a href={tel} className="btn btn-ghost"><Phone size={16} aria-hidden="true" />Ligar para o cliente</a>}
                  {gerencia && a.situacao === "agendada" && <Reatribuir visitaId={a.visitaId} deId={a.responsavelId} deNome={a.tecnicos.split(",")[0]} cliente={a.clienteNome ?? ""} opcoes={opcoes} />}
                </div>
              </li>
            );
          })}</ul>
        )}
      </section>

      <Card titulo="Linha do tempo de hoje" pad={false}>
        {p.tecnicos.length === 0 ? <Vazio titulo="Nenhum técnico ativo" /> : (
          <div className="overflow-x-auto p-4" role="region" aria-label="Linha do tempo por técnico (role para o lado)" tabIndex={0}>
            <ArrasteReatribuir opcoes={opcoes}><div className="min-w-[720px]">
              <div className="ml-40 flex justify-between text-[12px] text-muted" aria-hidden="true">{horas.map((h) => <span key={h} className="w-0 text-center">{h}h</span>)}</div>
              <ul className="mt-1 space-y-2">{p.tecnicos.map((t) => (
                <li key={t.id} className="flex items-center gap-2" data-linha-prof={t.id}>
                  <div className="w-38 shrink-0 pr-2"><div className="truncate text-[13.5px] font-semibold text-navy">{t.nome}</div><div className="text-[12px] text-muted">{t.blocos.filter((b) => b.visitaId).length} visita(s)</div></div>
                  <div className="relative h-14 flex-1 rounded-lg bg-surface-2 [[data-alvo]_&]:ring-2 [[data-alvo]_&]:ring-navy">
                    {t.blocos.length === 0 && <span className="absolute inset-0 flex items-center px-3 text-[12.5px] text-muted">Livre o dia todo</span>}
                    {t.blocos.map((b) => {
                      const { st, rotulo } = b.visitaId ? situacaoVisitaStatus(b.situacao ?? "", b.resultado, { inicio: b.inicio, agora, aCaminho: b.aCaminho }) : { st: "cancelada" as const, rotulo: b.motivo ?? "Indisponível" };
                      const txt = `${fmtHora(b.inicio)}–${fmtHora(b.fim)} · ${b.clienteNome ?? rotulo}${b.osNumero ? ` (OS ${b.osNumero})` : ""} · ${rotulo}`;
                      const estilo = { left: `${b.esquerda}%`, width: `${b.largura}%` };
                      const cls = `absolute inset-y-1 overflow-hidden rounded-md border-l-4 px-1.5 py-1 text-[12px] leading-tight ${BLOCO[st]}`;
                      return b.visitaId
                        ? <Link key={b.reservaId} href={`/visitas/${b.visitaId}`} style={estilo} className={cls} title={txt}
                            {...(gerencia && b.situacao === "agendada" ? { draggable: true, "data-arrastar": "", "data-visita": b.visitaId, "data-de": t.id, "data-de-nome": t.nome, "data-cliente": b.clienteNome ?? "", "data-situacao": b.situacao } : {})}><span className="block truncate font-semibold">{b.clienteNome}</span><span className="block truncate">{rotulo}</span><span className="sr-only">{`, ${fmtHora(b.inicio)} a ${fmtHora(b.fim)}${b.osNumero ? `, OS ${b.osNumero}` : ""}`}</span></Link>
                        : <span key={b.reservaId} style={estilo} className={cls} title={txt}><span className="block truncate">{rotulo}</span></span>;
                    })}
                  </div>
                </li>
              ))}</ul>
              <p className="mt-3 flex flex-wrap gap-2 text-[12px]" aria-label="Legenda">
                <SeloStatus st="agendada">Agendada</SeloStatus><SeloStatus st="execucao">Em atendimento</SeloStatus><SeloStatus st="concluida">Concluída</SeloStatus><SeloStatus st="atrasada">Atrasada</SeloStatus><SeloStatus st="atencao">Parcial / pendente</SeloStatus>
              </p>
              {gerencia && <p className="mt-2 text-[12.5px] text-muted">Dica: arraste uma visita agendada para a linha de outro técnico para reatribuir. Também dá pelo botão “Reatribuir” nas atrasadas ou na própria visita.</p>}
            </div></ArrasteReatribuir>
          </div>
        )}
      </Card>
      <Card titulo="Mapa por bairro" icone={MapPinned}>
        <p className="mb-3 text-[13px] text-muted">Sem GPS ao vivo: cada visita aparece no bairro do endereço do cliente.</p>
        {bairros.length === 0 ? <Vazio titulo="Nenhuma visita hoje" /> : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{bairros.map((g) => (
            <li key={g.bairro} className={`rounded-card bg-surface p-3 shadow-card ${g.porStatus.atrasada ? "border-l-4 border-st-atrasada" : ""}`}>
              <div className="flex items-baseline justify-between gap-2"><h3 className="font-bold text-navy">{g.bairro}</h3><span className="text-[13px] text-text-2">{g.total} visita(s)</span></div>
              <div className="mt-2 flex flex-wrap gap-1.5">{ORDEM.filter((k) => g.porStatus[k]).map((k) => <SeloStatus key={k} st={k}>{g.porStatus[k]} {ROT[k]}</SeloStatus>)}</div>
              <p className="mt-2 text-[12.5px] text-text-2">Técnicos: {g.tecnicos.join(", ")}</p>
            </li>
          ))}</ul>
        )}
      </Card>
    </div>
  );
}
