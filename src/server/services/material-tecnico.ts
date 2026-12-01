/**
 * Material do técnico na visita (design PR 3): lista do kit com sugestão e informe em lote.
 * Cada item vira um consumo "informado" (aguarda conferência) pelo mesmo informarMovimento de sempre.
 */
import { and, eq, inArray, ne } from "drizzle-orm";
import type { DBOrTx } from "../db";
import { material, materialMovimento, osItem, visita } from "../db/schema";
import { isNull, isNotNull } from "drizzle-orm";
import { toMilli } from "@/lib/quantidade";
import { type Ctx, exigir } from "../auth/contexto";
import { ErroAcesso, ErroNegocio } from "../erros";
import { visitaDoProfissionalSQL } from "./escopo";
import { informarMovimento, minhaCustodia } from "./materiais";
import { situacaoKitVisita } from "./reservas-visita";
import { linhasMaterial } from "@/lib/tecnico";

async function minhaVisita(dbx: DBOrTx, ctx: Ctx, visitaId: string) {
  exigir(ctx, "material.informar", "proprio");
  if (!ctx.profissional) throw new ErroAcesso();
  const [v] = await dbx.select({ id: visita.id, osId: visita.osId }).from(visita)
    .where(and(eq(visita.id, visitaId), eq(visita.empresaId, ctx.empresaId), visitaDoProfissionalSQL(ctx.profissional.id)));
  if (!v) throw new ErroAcesso();
  return v;
}

export async function materialDaVisita(dbx: DBOrTx, ctx: Ctx, visitaId: string) {
  const v = await minhaVisita(dbx, ctx, visitaId);
  const [kitVisita, cust, ja] = await Promise.all([
    situacaoKitVisita(dbx, visitaId),
    minhaCustodia(dbx, ctx),
    dbx.select({ materialId: materialMovimento.materialId, quantidade: materialMovimento.quantidade }).from(materialMovimento)
      .where(and(eq(materialMovimento.visitaId, visitaId), eq(materialMovimento.tipo, "consumo"), ne(materialMovimento.status, "recusado"), eq(materialMovimento.registradoPor, ctx.usuarioId))),
  ]);
  // OS sem kit ligado à visita (formulário clássico, OS sem tipo): usa o material previsto na OS
  const kit = kitVisita.length ? kitVisita : await materialPrevistoOS(dbx, v.osId);
  return linhasMaterial(kit, cust.saldos.map((x) => ({ ...x, quantidade: String(x.quantidade) })), ja.map((j) => ({ materialId: j.materialId, quantidade: String(j.quantidade) })));
}

/** Informa o consumo de vários itens de uma vez. Quantidade 0 é ignorada; repetir o envio (mesma chave) não duplica. */
export async function informarConsumoVisita(tx: DBOrTx, ctx: Ctx, d: { visitaId: string; itens: Array<{ materialId: string; quantidade: string }>; chave?: string | null }) {
  const v = await minhaVisita(tx, ctx, d.visitaId);
  const num = (q: string) => Number(q.trim().replace(",", "."));
  // vazio ou zero = item não usado; qualquer outro valor precisa ser um número positivo (nada é descartado calado)
  const invalido = d.itens.find((i) => i.quantidade.trim() !== "" && !(Number.isFinite(num(i.quantidade)) && num(i.quantidade) >= 0));
  if (invalido) throw new ErroNegocio("Quantidade inválida em um dos materiais. Use só números (ex.: 1,5).", "quantidade");
  const itens = d.itens.filter((i) => num(i.quantidade) > 0);
  if (!itens.length) throw new ErroNegocio("Informe a quantidade de pelo menos um material.", "quantidade");
  if (d.chave) {
    const chaves = itens.map((i) => `${d.chave}:${i.materialId}`);
    const ja = await tx.select().from(materialMovimento).where(and(eq(materialMovimento.empresaId, ctx.empresaId), inArray(materialMovimento.chaveIdempotencia, chaves)));
    if (ja.length) return ja;
  }
  const movs = [];
  for (const i of itens) movs.push(await informarMovimento(tx, ctx, { tipo: "consumo", materialId: i.materialId, quantidade: i.quantidade, osId: v.osId, visitaId: v.id, chave: d.chave ? `${d.chave}:${i.materialId}` : null }));
  return movs;
}

async function materialPrevistoOS(dbx: DBOrTx, osId: string) {
  const itens = await dbx.select({ materialId: osItem.materialId, quantidade: osItem.quantidade, nome: material.nome, unidade: material.unidade })
    .from(osItem).innerJoin(material, eq(material.id, osItem.materialId))
    .where(and(eq(osItem.osId, osId), isNotNull(osItem.materialId), isNull(osItem.visitaId), eq(osItem.situacao, "previsto")));
  const por = new Map<string, { materialId: string; nome: string; unidade: string; previsto: bigint }>();
  for (const i of itens) {
    const a = por.get(i.materialId!) ?? { materialId: i.materialId!, nome: i.nome, unidade: i.unidade, previsto: 0n };
    a.previsto += toMilli(i.quantidade);
    por.set(i.materialId!, a);
  }
  return [...por.values()];
}
