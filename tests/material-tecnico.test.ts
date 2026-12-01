/** Design PR 3: material do técnico com − / + a partir do kit da visita (continua "informado" → conferido). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { registrarEntradaAvulsa, registrarEntrega, confirmarRecebimento } from "@/server/services/materiais";
import { informarConsumoVisita, materialDaVisita } from "@/server/services/material-tecnico";
import { linhasMaterial, passoQtd } from "@/lib/tecnico";

describe("linhasMaterial (regra pura)", () => {
  const kit = [{ materialId: "a", nome: "Cobre", unidade: "m", previsto: 3000n }, { materialId: "b", nome: "Capacitor", unidade: "un", previsto: 2000n }];
  const comigo = [{ materialId: "a", nome: "Cobre", unidade: "m", quantidade: "2.000" }, { materialId: "c", nome: "Fita", unidade: "un", quantidade: "5.000" }];
  it("sugere o previsto do kit, limitado ao que está comigo e descontando o já informado", () => {
    const l = linhasMaterial(kit, comigo, [{ materialId: "a", quantidade: "0.500" }]);
    expect(l.find((x) => x.materialId === "a")).toMatchObject({ sugerido: 2000n, comigo: 2000n, noKit: true });
    expect(l.find((x) => x.materialId === "b")).toMatchObject({ sugerido: 0n, comigo: 0n, noKit: true });
    expect(l.find((x) => x.materialId === "c")).toMatchObject({ sugerido: 0n, comigo: 5000n, noKit: false });
  });
  it("itens do kit vêm primeiro; o que não está comigo nem no kit não aparece", () => {
    expect(linhasMaterial(kit, comigo, []).map((x) => x.materialId)).toEqual(["a", "b", "c"]);
  });
  it("passo do − / + por unidade", () => {
    expect(passoQtd("un")).toBe(1000n);
    expect(passoQtd("m")).toBe(500n);
    expect(passoQtd("kg")).toBe(100n);
    expect(passoQtd("l")).toBe(1000n);
  });
});

describe("informarConsumoVisita (serviço)", () => {
  let c: Awaited<ReturnType<typeof cenario>>; let matA: string; let matB: string; let visitaId: string; let osId: string;
  beforeAll(async () => {
    c = await cenario();
    const [{ id: almox }] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "almoxarifado")));
    [{ id: matA }] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "MT-A", nome: "Cobre MT", unidade: "m", fracionavel: true }).returning();
    [{ id: matB }] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "MT-B", nome: "Capacitor MT", unidade: "un" }).returning();
    await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: matA, quantidade: "50", destinoPosicaoId: almox }));
    await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: matB, quantidade: "5", destinoPosicaoId: almox }));
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "MT", equipamentos: [c.eq1.id],
      itens: [{ tipo: "material" as const, descricao: "Cobre", materialId: matA, quantidade: "3", unidade: "m" }, { tipo: "material" as const, descricao: "Cap", materialId: matB, quantidade: "1", unidade: "un" }] }));
    osId = os.id;
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    visitaId = v.id;
    const [i, f] = amanha(40);
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut] }, null));
    for (const [m, q] of [[matA, "3"], [matB, "1"]] as const) {
      const ent = await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: m, quantidade: q, origemPosicaoId: almox, profissionalId: c.prof.aut, visitaId: v.id }));
      await tx((t) => confirmarRecebimento(t, c.ctx.aut, ent.id));
    }
  });
  afterAll(async () => { await pool.end(); });

  it("lista o kit da visita com a sugestão", async () => {
    const l = await materialDaVisita(db, c.ctx.aut, visitaId);
    expect(l.find((x) => x.materialId === matA)).toMatchObject({ sugerido: 3000n, noKit: true });
  });

  it("informa vários itens de uma vez, como consumo informado (aguarda conferência)", async () => {
    const movs = await tx((t) => informarConsumoVisita(t, c.ctx.aut, { visitaId, itens: [{ materialId: matA, quantidade: "2.5" }, { materialId: matB, quantidade: "0" }], chave: "k1" }));
    expect(movs).toHaveLength(1);
    const [m] = await db.select().from(s.materialMovimento).where(eq(s.materialMovimento.id, movs[0].id));
    expect(m).toMatchObject({ tipo: "consumo", status: "informado", visitaId, osId, quantidade: "2.500" });
  });

  it("repetir o mesmo envio (mesma chave) não duplica", async () => {
    await tx((t) => informarConsumoVisita(t, c.ctx.aut, { visitaId, itens: [{ materialId: matA, quantidade: "2.5" }], chave: "k1" }));
    const ms = await db.select().from(s.materialMovimento).where(and(eq(s.materialMovimento.visitaId, visitaId), eq(s.materialMovimento.tipo, "consumo")));
    expect(ms).toHaveLength(1);
  });

  it("sem nenhuma quantidade é erro claro", async () => {
    await expect(tx((t) => informarConsumoVisita(t, c.ctx.aut, { visitaId, itens: [{ materialId: matA, quantidade: "0" }], chave: "k2" }))).rejects.toThrow(/quantidade/i);
  });

  it("quantidade inválida (não numérica) é erro claro, não é descartada calada", async () => {
    await expect(tx((t) => informarConsumoVisita(t, c.ctx.aut, { visitaId, itens: [{ materialId: matA, quantidade: "2 m" }, { materialId: matB, quantidade: "1" }], chave: "k5" }))).rejects.toThrow(/inválida/i);
  });

  it("quem não é da visita não informa", async () => {
    await expect(tx((t) => informarConsumoVisita(t, c.ctx.aut2, { visitaId, itens: [{ materialId: matA, quantidade: "1" }], chave: "k3" }))).rejects.toThrow();
  });
});
