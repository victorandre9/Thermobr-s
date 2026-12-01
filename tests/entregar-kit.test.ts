/** Design PR 6: entregar o kit da visita em 1 toque (almoxarifado). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { registrarEntradaAvulsa } from "@/server/services/materiais";
import { entregarKitVisita } from "@/server/services/entregar-kit";
import { situacaoKitVisita } from "@/server/services/reservas-visita";

let c: Awaited<ReturnType<typeof cenario>>; let matA: string; let matB: string; let tipoId: string;
beforeAll(async () => {
  c = await cenario();
  const [{ id: almox }] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "almoxarifado")));
  [{ id: matA }] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "EK-A", nome: "Cobre EK", unidade: "m", fracionavel: true }).returning();
  [{ id: matB }] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "EK-B", nome: "Capacitor EK", unidade: "un" }).returning();
  await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: matA, quantidade: "20", destinoPosicaoId: almox }));
  [{ id: tipoId }] = await db.insert(s.tipoServico).values({ empresaId: c.empresaId, nome: "EK" }).returning();
});
afterAll(async () => { await pool.end(); });

let n = 0;
async function visitaComKit(agendar = true) {
  const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "EK", equipamentos: [c.eq1.id],
    itens: [{ tipo: "material" as const, descricao: "Cobre", materialId: matA, quantidade: "3", unidade: "m" }, { tipo: "material" as const, descricao: "Cap", materialId: matB, quantidade: "2", unidade: "un" }] }));
  await db.update(s.ordemServico).set({ tipoServicoId: tipoId }).where(eq(s.ordemServico.id, os.id));
  const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
  if (agendar) { const [i, f] = amanha(60 + n++ * 3); await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut] }, null)); }
  return v.id;
}

describe("entregarKitVisita", () => {
  it("entrega ao responsável tudo o que está reservado e avisa o que falta", async () => {
    const vid = await visitaComKit();
    const r = await tx((t) => entregarKitVisita(t, c.ctx.admin, { visitaId: vid, chave: "ek1" }));
    expect(r.entregues).toBe(1);
    expect(r.faltam.map((f) => f.nome)).toEqual(["Capacitor EK"]);
    const movs = await db.select().from(s.materialMovimento).where(and(eq(s.materialMovimento.visitaId, vid), eq(s.materialMovimento.tipo, "entrega")));
    expect(movs).toHaveLength(1);
    expect(movs[0]).toMatchObject({ status: "em_transito", materialId: matA, quantidade: "3.000" });
    const kit = await situacaoKitVisita(db, vid);
    expect(kit.find((k) => k.materialId === matA)!.entregue).toBe(3000n);
  });

  it("repetir o toque não entrega de novo", async () => {
    const vid = await visitaComKit();
    await tx((t) => entregarKitVisita(t, c.ctx.admin, { visitaId: vid, chave: "ek2" }));
    const r2 = await tx((t) => entregarKitVisita(t, c.ctx.admin, { visitaId: vid, chave: "ek2" }));
    expect(r2.entregues).toBe(0);
    const movs = await db.select().from(s.materialMovimento).where(and(eq(s.materialMovimento.visitaId, vid), eq(s.materialMovimento.tipo, "entrega")));
    expect(movs).toHaveLength(1);
  });

  it("visita sem técnico: pede para agendar antes", async () => {
    const vid = await visitaComKit(false);
    await expect(tx((t) => entregarKitVisita(t, c.ctx.admin, { visitaId: vid, chave: "ek3" }))).rejects.toThrow(/técnico/i);
  });

  it("técnico não entrega kit", async () => {
    const vid = await visitaComKit();
    await expect(tx((t) => entregarKitVisita(t, c.ctx.aut, { visitaId: vid, chave: "ek4" }))).rejects.toThrow();
  });
});
