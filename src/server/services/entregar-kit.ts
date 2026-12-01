/**
 * Entregar o kit da visita em 1 toque (design PR 6). Para cada reserva ativa da visita, registra a entrega
 * ao técnico responsável (mesma regra de sempre: em trânsito até ele confirmar; consome a reserva DESTA visita).
 */
import { and, eq } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { agendaReserva, materialReserva } from "../db/schema";
import { type Ctx, exigir } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { registrarEntrega } from "./materiais";
import { situacaoKitVisita } from "./reservas-visita";
import { visita } from "../db/schema";
import { fromMilli } from "@/lib/quantidade";

export async function entregarKitVisita(tx: DBOrTx, ctx: Ctx, d: { visitaId: string; chave?: string | null }) {
  exigir(ctx, "material.movimentar");
  const [v] = await tx.select({ id: visita.id, osId: visita.osId }).from(visita).where(and(eq(visita.id, d.visitaId), eq(visita.empresaId, ctx.empresaId)));
  if (!v) throw new ErroAcesso();
  const equipe = await tx.select({ p: agendaReserva.profissionalId, papel: agendaReserva.papelNaVisita }).from(agendaReserva)
    .where(and(eq(agendaReserva.visitaId, v.id), eq(agendaReserva.ativo, true)));
  const resp = equipe.find((e) => e.papel === "responsavel")?.p ?? equipe[0]?.p;
  if (!resp) throw new ErroNegocio("Defina o técnico da visita antes de entregar o kit.");
  const reservas = await tx.select().from(materialReserva).where(and(eq(materialReserva.visitaId, v.id), eq(materialReserva.situacao, "ativa")));
  let entregues = 0;
  for (const r of reservas) {
    await registrarEntrega(tx, ctx, { materialId: r.materialId, quantidade: String(r.quantidade), origemPosicaoId: r.posicaoId, profissionalId: resp, osId: v.osId, visitaId: v.id, chave: d.chave ? `${d.chave}:${r.id}` : null });
    entregues++;
  }
  const kit = await situacaoKitVisita(tx, v.id);
  const faltam = kit.filter((k) => k.falta > 0n).map((k) => ({ nome: k.nome, quantidade: fromMilli(k.falta), unidade: k.unidade }));
  return { entregues, faltam };
}
