/**
 * Painel do dia (design PR 5): técnicos com a linha do tempo de hoje, atrasadas no topo e reatribuição com motivo.
 * Reatribuir = reagendar no mesmo horário com outro técnico (mesma regra de motivo do reagendamento, R-ag-05).
 */
import { and, eq, inArray, sql } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { agendaReserva, cliente, clienteContato, ordemServico, recursoReserva, visita } from "../db/schema";
import { type Ctx, exigir } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { qc } from "../db/sql";
import { agendaPeriodo, agendarVisita, visitasSemAgenda } from "./agenda";
import { listarProfissionais } from "./usuarios";
import { diaSP, intervaloDiaSP } from "@/lib/datas";
import { atrasoVisita, blocoTimeline } from "@/lib/painel";

export async function painelDoDia(dbx: DBOrTx, ctx: Ctx, agora: Date) {
  exigir(ctx, "agenda.ver", "empresa");
  const dia = diaSP(agora);
  const [i0, i1] = intervaloDiaSP(dia);
  const [reservas, profs, fila] = await Promise.all([
    agendaPeriodo(dbx, ctx, i0, i1),
    listarProfissionais(dbx, ctx, { somenteAtivos: true }),
    exigirOuVazio(ctx) ? visitasSemAgenda(dbx, ctx) : Promise.resolve([]),
  ]);
  const visitas = reservas.filter((r) => r.visitaId && r.visitaSituacao !== "cancelada");
  const ids = [...new Set(visitas.map((r) => r.visitaId!))];
  const tels = ids.length ? await dbx.select({ visitaId: visita.id, telefone: sql<string | null>`coalesce(${clienteContato.telefone}, ${cliente.telefone})` })
    .from(visita).innerJoin(ordemServico, eq(ordemServico.id, visita.osId)).innerJoin(cliente, eq(cliente.id, ordemServico.clienteId)).leftJoin(clienteContato, eq(clienteContato.id, ordemServico.contatoId))
    .where(inArray(visita.id, ids)) : [];
  const tecnicos = profs.filter((p) => ["tecnico", "ajudante"].includes(p.funcao)).map((p) => ({
    id: p.id, nome: p.nome, vinculo: p.vinculo,
    blocos: reservas.filter((r) => r.profissionalId === p.id).map((r) => {
      const ini = new Date(r.inicio), fim = new Date(r.fim);
      return { reservaId: r.reservaId, visitaId: r.visitaId, tipo: r.tipo, situacao: r.visitaSituacao, resultado: r.visitaResultado, aCaminho: !!r.visitaACaminho, papel: r.papel, clienteNome: r.clienteNome, osNumero: r.osNumero, bairro: r.bairro, motivo: r.motivo, inicio: ini, fim, ...blocoTimeline(ini, fim, dia) };
    }),
  }));
  // atrasadas: uma linha por visita (pela reserva do responsável), técnicos juntos
  const atrasadas = ids.map((vid) => {
    const rs = visitas.filter((r) => r.visitaId === vid);
    const r = rs.find((x) => x.papel === "responsavel") ?? rs[0];
    const motivo = atrasoVisita({ situacao: r.visitaSituacao, inicio: new Date(r.inicio), fim: new Date(r.fim) }, agora);
    return motivo ? { visitaId: vid, motivo, clienteNome: r.clienteNome, osNumero: r.osNumero, bairro: r.bairro, situacao: r.visitaSituacao, inicio: new Date(r.inicio), fim: new Date(r.fim),
      responsavelId: r.profissionalId, tecnicos: rs.map((x) => x.profissionalNome).join(", "), telefone: tels.find((t) => t.visitaId === vid)?.telefone ?? null } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
  return { dia, atualizadoEm: agora, tecnicos, atrasadas, semTecnico: fila.length };
}
const exigirOuVazio = (ctx: Ctx) => { try { exigir(ctx, "agenda.gerenciar"); return true; } catch { return false; } };

/** Troca um técnico da visita por outro, no mesmo horário, com motivo obrigatório. Veículo e ferramentas reservados continuam. */
export async function reatribuirVisita(tx: DBOrTx, ctx: Ctx, d: { visitaId: string; deProfissionalId: string; paraProfissionalId: string; motivo: string }) {
  exigir(ctx, "agenda.gerenciar");
  if (!d.motivo?.trim()) throw new ErroNegocio("Informe o motivo da reatribuição.", "motivo");
  if (d.deProfissionalId === d.paraProfissionalId) throw new ErroNegocio("Escolha outro técnico.", "para");
  const rs = await tx.select({ p: agendaReserva.profissionalId, papel: agendaReserva.papelNaVisita, ini: sql<string>`lower(${qc(agendaReserva.periodo)})`, fim: sql<string>`upper(${qc(agendaReserva.periodo)})` })
    .from(agendaReserva).where(and(eq(agendaReserva.visitaId, d.visitaId), eq(agendaReserva.empresaId, ctx.empresaId), eq(agendaReserva.ativo, true)));
  if (!rs.some((r) => r.p === d.deProfissionalId)) throw new ErroAcesso();
  if (rs.some((r) => r.p === d.paraProfissionalId)) throw new ErroNegocio("Esse técnico já está nesta visita. Escolha outro.", "para");
  const resp = rs.find((r) => r.papel === "responsavel")?.p ?? rs[0].p;
  const ids = rs.map((r) => (r.p === d.deProfissionalId ? d.paraProfissionalId : r.p));
  const rec = await tx.select({ veiculoId: recursoReserva.veiculoId, ferramentaId: recursoReserva.ferramentaId }).from(recursoReserva)
    .where(and(eq(recursoReserva.visitaId, d.visitaId), eq(recursoReserva.ativo, true)));
  return agendarVisita(tx, ctx, d.visitaId, new Date(rs[0].ini), new Date(rs[0].fim), {
    profissionalIds: ids, responsavelId: resp === d.deProfissionalId ? d.paraProfissionalId : resp,
    veiculoId: rec.find((x) => x.veiculoId)?.veiculoId ?? null, ferramentaIds: rec.filter((x) => x.ferramentaId).map((x) => x.ferramentaId!),
  }, d.motivo.trim());
}
