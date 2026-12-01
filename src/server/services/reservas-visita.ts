/**
 * Reserva de material por visita (kit da visita).
 *
 * "Item do kit" = os_item com material, situacao 'previsto' e visita_id preenchida (criado pela OS completa).
 * Extras pedidos em campo (extra_solicitado/aprovado) não entram.
 *
 * Regras:
 *  - falta = previsto(visita) − reservado ativo(visita) − entregue(visita, em trânsito ou confirmado);
 *    assim nunca reserva de novo o que já foi entregue.
 *  - Reserva só o que houver de saldo disponível (quantidade − reservado), na posição padrão ou nos almoxarifados;
 *    nunca lança erro por falta de estoque. O CHECK do banco continua garantindo reservado ≤ saldo (R-mat-01).
 *  - Faltou material → OS com situação de material "pendente" + pendência material_necessario (chave kit:<visita>).
 *  - Liberar é compensação de uma ação já autorizada (cancelar/finalizar/conferir): só reduz o reservado,
 *    não move saldo, e é auditado. Por isso não exige material.movimentar (assimetria documentada em ACESSOS.md).
 * Visitas/OS sem itens de kit não são afetadas (comportamento antigo preservado).
 */
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { qc } from "../db/sql";
import type { DBOrTx } from "../db";
import { material, materialMovimento, materialPosicao, materialReserva, materialSaldo, ordemServico, osItem, pendencia, visita } from "../db/schema";
import { type Ctx, exigir } from "../auth/contexto";
import { ErroAcesso } from "../erros";
import { auditar } from "./auditoria";
import { garantirPendencia } from "./pendencias";
import { encerrarNotificacoes } from "./notificacoes";
import { obterConfig } from "./config";
import { fromMilli, toMilli } from "@/lib/quantidade";

export interface FaltaKit { materialId: string; nome: string; unidade: string; previsto: string; reservado: string; entregue: string; falta: string }

type CtxMin = Pick<Ctx, "usuarioId" | "empresaId">;

/** Situação do kit de uma visita, por material (leitura). */
export async function situacaoKitVisita(dbx: DBOrTx, visitaId: string) {
  const itens = await dbx.select({ materialId: osItem.materialId, quantidade: osItem.quantidade }).from(osItem)
    .where(and(eq(osItem.visitaId, visitaId), isNotNull(osItem.materialId), eq(osItem.situacao, "previsto")));
  if (!itens.length) return [];
  const ids = [...new Set(itens.map((i) => i.materialId!))];
  const [mats, res, ent] = await Promise.all([
    dbx.select({ id: material.id, nome: material.nome, unidade: material.unidade }).from(material).where(inArray(material.id, ids)),
    dbx.select({ materialId: materialReserva.materialId, q: sql<string>`sum(${qc(materialReserva.quantidade)})` }).from(materialReserva)
      .where(and(eq(materialReserva.visitaId, visitaId), eq(materialReserva.situacao, "ativa"))).groupBy(materialReserva.materialId),
    dbx.select({ materialId: materialMovimento.materialId, status: materialMovimento.status, q: sql<string>`sum(${qc(materialMovimento.quantidade)})` }).from(materialMovimento)
      .where(and(eq(materialMovimento.visitaId, visitaId), eq(materialMovimento.tipo, "entrega"), inArray(materialMovimento.status, ["em_transito", "confirmado"])))
      .groupBy(materialMovimento.materialId, materialMovimento.status),
  ]);
  return ids.map((id) => {
    const previsto = itens.filter((i) => i.materialId === id).reduce((a, i) => a + toMilli(i.quantidade), 0n);
    const reservado = toMilli(res.find((r) => r.materialId === id)?.q ?? "0");
    const entregue = ent.filter((e) => e.materialId === id).reduce((a, e) => a + toMilli(e.q), 0n);
    const confirmado = toMilli(ent.find((e) => e.materialId === id && e.status === "confirmado")?.q ?? "0");
    const falta = previsto - reservado - entregue;
    const m = mats.find((x) => x.id === id)!;
    return { materialId: id, nome: m.nome, unidade: m.unidade, previsto, reservado, entregue, confirmado, falta: falta > 0n ? falta : 0n };
  });
}

/** Posições de onde a reserva automática sai: a padrão configurada (Q3) ou, sem ela, os almoxarifados ativos. */
async function posicoesDeReserva(dbx: DBOrTx, empresaId: string): Promise<string[]> {
  const cfg = await obterConfig(dbx, empresaId);
  const padrao = cfg.materiais.almoxarifadoPadraoId;
  if (padrao) {
    const [p] = await dbx.select({ id: materialPosicao.id }).from(materialPosicao)
      .where(and(eq(materialPosicao.id, padrao), eq(materialPosicao.empresaId, empresaId), eq(materialPosicao.ativo, true), eq(materialPosicao.virtual, false)));
    if (p) return [p.id];
  }
  const ps = await dbx.select({ id: materialPosicao.id }).from(materialPosicao)
    .where(and(eq(materialPosicao.empresaId, empresaId), eq(materialPosicao.tipo, "almoxarifado"), eq(materialPosicao.ativo, true), eq(materialPosicao.virtual, false)))
    .orderBy(asc(materialPosicao.nome));
  return ps.map((p) => p.id);
}

/**
 * Reserva o que faltar do kit da visita (exige material.movimentar). Idempotente: chamar de novo não reserva em dobro.
 * Devolve o que ainda falta depois de reservar o saldo disponível.
 */
export async function sincronizarReservasVisita(tx: DBOrTx, ctx: Ctx, visitaId: string): Promise<FaltaKit[]> {
  exigir(ctx, "material.movimentar");
  const [v] = await tx.select().from(visita).where(and(eq(visita.id, visitaId), eq(visita.empresaId, ctx.empresaId)));
  if (!v) throw new ErroAcesso();
  if (v.situacao === "cancelada" || v.situacao === "finalizada") return [];
  const kit = await situacaoKitVisita(tx, visitaId);
  if (!kit.length) return [];
  const posicoes = await posicoesDeReserva(tx, ctx.empresaId);
  const reservadoAgora: Array<{ materialId: string; q: string }> = [];
  // ordem fixa (material, posição) para evitar bloqueio cruzado entre transações
  for (const k of [...kit].sort((a, b) => a.materialId.localeCompare(b.materialId))) {
    let falta = k.falta;
    if (falta <= 0n || !posicoes.length) continue;
    const saldos = await tx.select().from(materialSaldo)
      .where(and(eq(materialSaldo.materialId, k.materialId), inArray(materialSaldo.posicaoId, posicoes)))
      .orderBy(asc(materialSaldo.posicaoId)).for("update");
    // posição padrão primeiro; sem padrão, a de maior disponível
    const ordenados = saldos.map((s) => ({ s, disp: toMilli(s.quantidade) - toMilli(s.reservado) }))
      .sort((a, b) => (b.disp > a.disp ? 1 : b.disp < a.disp ? -1 : 0));
    for (const { s, disp } of ordenados) {
      if (falta <= 0n) break;
      const take = disp < falta ? disp : falta;
      if (take <= 0n) continue;
      const q = fromMilli(take);
      await tx.update(materialSaldo).set({ reservado: sql`${qc(materialSaldo.reservado)} + ${q}::numeric`, atualizadoEm: new Date() })
        .where(and(eq(materialSaldo.materialId, s.materialId), eq(materialSaldo.posicaoId, s.posicaoId)));
      const [ex] = await tx.select().from(materialReserva)
        .where(and(eq(materialReserva.visitaId, visitaId), eq(materialReserva.materialId, k.materialId), eq(materialReserva.posicaoId, s.posicaoId), eq(materialReserva.situacao, "ativa")));
      if (ex) await tx.update(materialReserva).set({ quantidade: fromMilli(toMilli(ex.quantidade) + take) }).where(eq(materialReserva.id, ex.id));
      else await tx.insert(materialReserva).values({ empresaId: ctx.empresaId, materialId: k.materialId, posicaoId: s.posicaoId, osId: v.osId, visitaId, quantidade: q, criadoPor: ctx.usuarioId });
      falta -= take;
      reservadoAgora.push({ materialId: k.materialId, q });
    }
  }
  if (reservadoAgora.length) await auditar(tx, ctx, { acao: "material.kit_reservado", entidadeTipo: "visita", entidadeId: visitaId, depois: reservadoAgora });
  return atualizarSituacaoMaterialOS(tx, ctx, v.osId);
}

/** Recalcula a situação de material da OS a partir dos kits das visitas ativas. Só mexe em OS que têm itens de kit. */
export async function atualizarSituacaoMaterialOS(tx: DBOrTx, ctx: CtxMin, osId: string): Promise<FaltaKit[]> {
  const vs = await tx.select({ id: visita.id, situacao: visita.situacao, seq: visita.sequencia }).from(visita).where(eq(visita.osId, osId));
  const faltas: FaltaKit[] = [];
  let temKit = false;
  for (const v of vs) {
    const chave = `kit:${v.id}`;
    const ativa = v.situacao !== "cancelada" && v.situacao !== "finalizada";
    const kit = ativa ? await situacaoKitVisita(tx, v.id) : [];
    if (kit.length) temKit = true;
    // só visitas com data contam como "faltando agora"; sem data o material fica apenas previsto
    const comData = v.situacao === "agendada" || v.situacao === "em_atendimento";
    const fv = comData ? kit.filter((k) => k.falta > 0n).map((k) => ({ materialId: k.materialId, nome: k.nome, unidade: k.unidade, previsto: fromMilli(k.previsto), reservado: fromMilli(k.reservado), entregue: fromMilli(k.entregue), falta: fromMilli(k.falta) })) : [];
    faltas.push(...fv);
    if (fv.length) {
      await garantirPendencia(tx, ctx, { tipo: "material_necessario", chave, osId, visitaId: v.id, entidadeTipo: "visita", entidadeId: v.id, prioridade: "alta",
        titulo: `Material do kit em falta — visita ${v.seq}`, descricao: fv.map((f) => `${f.nome}: falta ${f.falta} ${f.unidade}`).join("; ") });
    } else {
      const fechadas = await tx.update(pendencia).set({ situacao: "resolvida", resolucao: "Kit reservado/entregue", resolvidaPor: ctx.usuarioId, resolvidaEm: new Date() })
        .where(and(eq(pendencia.empresaId, ctx.empresaId), eq(pendencia.chave, chave), inArray(pendencia.situacao, ["aberta", "em_andamento"]))).returning({ id: pendencia.id });
      for (const p of fechadas) await encerrarNotificacoes(tx, ctx.empresaId, `pendencia:${p.id}`);
    }
  }
  if (!temKit) return faltas;
  const [o] = await tx.select({ s: ordemServico.situacaoMaterial }).from(ordemServico).where(eq(ordemServico.id, osId));
  const agendadas = vs.some((v) => v.situacao === "agendada" || v.situacao === "em_atendimento");
  const nova = faltas.length ? "pendente" : agendadas ? "disponivel" : o.s === "pendente" ? "pendente" : "nao_avaliado";
  if (nova !== o.s) await tx.update(ordemServico).set({ situacaoMaterial: nova }).where(eq(ordemServico.id, osId));
  return faltas;
}

async function liberar(tx: DBOrTx, ctx: CtxMin, cond: ReturnType<typeof and>, ref: { tipo: string; id: string }, motivo: string) {
  const rs = await tx.update(materialReserva).set({ situacao: "cancelada" }).where(and(cond, eq(materialReserva.situacao, "ativa"))).returning();
  for (const r of rs) {
    await tx.update(materialSaldo).set({ reservado: sql`greatest(${qc(materialSaldo.reservado)} - ${r.quantidade}::numeric, 0)`, atualizadoEm: new Date() })
      .where(and(eq(materialSaldo.materialId, r.materialId), eq(materialSaldo.posicaoId, r.posicaoId)));
  }
  if (rs.length) await auditar(tx, ctx, { acao: "material.reserva_liberada", entidadeTipo: ref.tipo, entidadeId: ref.id, motivo, depois: { origem: "compensacao", reservas: rs.map((r) => ({ materialId: r.materialId, posicaoId: r.posicaoId, q: r.quantidade })) } });
  return rs.length;
}

/** Libera as reservas ativas da visita (cancelamento ou fim do atendimento). Compensação interna. */
export async function liberarReservasVisita(tx: DBOrTx, ctx: CtxMin, visitaId: string, motivo: string) {
  return liberar(tx, ctx, and(eq(materialReserva.empresaId, ctx.empresaId), eq(materialReserva.visitaId, visitaId)), { tipo: "visita", id: visitaId }, motivo);
}

/** Libera TODAS as reservas ativas da OS, inclusive as antigas só por OS (aprovado: Q1/Q2). Compensação interna. */
export async function liberarReservasOS(tx: DBOrTx, ctx: CtxMin, osId: string, motivo: string) {
  return liberar(tx, ctx, and(eq(materialReserva.empresaId, ctx.empresaId), eq(materialReserva.osId, osId)), { tipo: "os", id: osId }, motivo);
}

/** Itens do kit de uma visita cancelada voltam a ficar "sem visita" (para a próxima visita adotar). */
export async function desvincularKitVisita(tx: DBOrTx, visitaId: string) {
  await tx.update(osItem).set({ visitaId: null }).where(and(eq(osItem.visitaId, visitaId), isNotNull(osItem.materialId), eq(osItem.situacao, "previsto")));
}

/** Nova visita de OS criada a partir de tipo de serviço adota os itens de kit sem visita. */
export async function adotarKitSemVisita(tx: DBOrTx, osId: string, visitaId: string) {
  const [o] = await tx.select({ t: ordemServico.tipoServicoId }).from(ordemServico).where(eq(ordemServico.id, osId));
  if (!o?.t) return 0;
  const r = await tx.update(osItem).set({ visitaId }).where(and(eq(osItem.osId, osId), sql`${qc(osItem.visitaId)} is null`, isNotNull(osItem.materialId), eq(osItem.situacao, "previsto"), eq(osItem.tipo, "material"))).returning({ id: osItem.id });
  return r.length;
}

/** Fecha a pendência de falta do kit da visita (visita finalizada/cancelada). */
export async function encerrarPendenciaKit(tx: DBOrTx, ctx: CtxMin, visitaId: string, resolucao: string) {
  const fechadas = await tx.update(pendencia).set({ situacao: "resolvida", resolucao, resolvidaPor: ctx.usuarioId, resolvidaEm: new Date() })
    .where(and(eq(pendencia.empresaId, ctx.empresaId), eq(pendencia.chave, `kit:${visitaId}`), inArray(pendencia.situacao, ["aberta", "em_andamento"]))).returning({ id: pendencia.id });
  for (const p of fechadas) await encerrarNotificacoes(tx, ctx.empresaId, `pendencia:${p.id}`);
}

/** Quanto de cada material está disponível para a reserva automática (mesmas posições usadas ao reservar). */
export async function disponivelParaKit(dbx: DBOrTx, ctx: Ctx, materialIds: string[]): Promise<Record<string, string>> {
  exigir(ctx, "material.ver");
  if (!materialIds.length) return {};
  const posicoes = await posicoesDeReserva(dbx, ctx.empresaId);
  const out: Record<string, string> = Object.fromEntries(materialIds.map((m) => [m, "0.000"]));
  if (!posicoes.length) return out;
  const rows = await dbx.select({ m: materialSaldo.materialId, q: materialSaldo.quantidade, r: materialSaldo.reservado }).from(materialSaldo)
    .innerJoin(material, eq(material.id, materialSaldo.materialId))
    .where(and(eq(material.empresaId, ctx.empresaId), inArray(materialSaldo.materialId, materialIds), inArray(materialSaldo.posicaoId, posicoes)));
  for (const r of rows) out[r.m] = fromMilli(toMilli(out[r.m]) + toMilli(r.q) - toMilli(r.r));
  return out;
}
