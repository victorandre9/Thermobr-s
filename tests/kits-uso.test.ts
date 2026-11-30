/** Kits: modelos de partida genéricos e sugestão do kit pelo uso real. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { ErroAcesso, ErroNegocio } from "@/server/erros";
import { criarTiposDeModelos, sugestaoKitPorUso, aplicarSugestaoKit, obterTipoServico, listarTiposServico } from "@/server/services/tipos-servico";
import { MODELOS_SERVICO } from "@/lib/modelos-servico";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let cobre: string; let cap: string; let fita: string; let almox: string; let tipoId: string;
beforeAll(async () => {
  c = await cenario();
  [{ id: almox }] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "almoxarifado")));
  const ins = async (codigo: string, nome: string, unidade: string) => (await db.insert(s.material).values({ empresaId: c.empresaId, codigo, nome, unidade, fracionavel: unidade !== "un" }).returning())[0].id;
  cobre = await ins("CB", "Cobre", "m"); cap = await ins("CP", "Capacitor", "un"); fita = await ins("FT", "Fita", "un");
});
afterAll(async () => { await pool.end(); });

describe("Modelos de partida", () => {
  it("cria inativos, sem kit, com referência e competências; repetir não duplica", async () => {
    const r = await tx((t) => criarTiposDeModelos(t, c.ctx.gestor, ["preventiva_split", "instalacao_split_12k"]));
    expect(r.criados).toHaveLength(2);
    const tipos = await listarTiposServico(db, c.ctx.gestor);
    const inst = tipos.find((t) => t.modelo === "instalacao_split_12k")!;
    expect(inst.ativo).toBe(false);
    expect(inst.kit).toEqual([]);
    expect(inst.referencia).toContain("Tubo de cobre 1/4");
    const comps = await db.select().from(s.competencia).where(eq(s.competencia.empresaId, c.empresaId));
    expect(comps.map((x) => x.codigo)).toEqual(expect.arrayContaining(["split", "refrigeracao", "eletrica"]));
    const r2 = await tx((t) => criarTiposDeModelos(t, c.ctx.gestor, ["preventiva_split"]));
    expect(r2.criados).toHaveLength(0); expect(r2.pulados).toHaveLength(1);
    tipoId = inst.id;
  });
  it("sem configuracao.gerenciar não cria; modelo inexistente é recusado", async () => {
    await expect(tx((t) => criarTiposDeModelos(t, c.ctx.admin, ["corretiva"]))).rejects.toBeInstanceOf(ErroAcesso);
    await expect(tx((t) => criarTiposDeModelos(t, c.ctx.gestor, ["nao_existe"]))).rejects.toBeInstanceOf(ErroNegocio);
    expect(MODELOS_SERVICO.length).toBeGreaterThanOrEqual(6);
  });
});

/** OS concluída deste tipo com consumo CONFERIDO (gravado direto, como o fluxo de conferência deixa). */
async function osConcluida(consumos: Array<[string, string]>) {
  const [o] = await db.insert(s.ordemServico).values({ empresaId: c.empresaId, numero: Math.floor(Math.random() * 1e9), origem: "avulso", clienteId: c.cli.id, descricao: "Uso", abertaPor: c.ctx.gestor.usuarioId, etapa: "encerrada", tipoServicoId: tipoId }).returning();
  const [cons] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "consumo")));
  for (const [m, q] of consumos) await db.insert(s.materialMovimento).values({ empresaId: c.empresaId, materialId: m, tipo: "consumo", status: "confirmado", origemPosicaoId: almox, destinoPosicaoId: cons.id, quantidade: q, unidade: "m", osId: o.id, registradoPor: c.ctx.gestor.usuarioId });
  return o.id;
}

describe("Sugestão de kit pelo uso", () => {
  it("com menos de 3 OS concluídas não sugere", async () => {
    await osConcluida([[cobre, "3"], [cap, "1"]]);
    const r = await sugestaoKitPorUso(db, c.ctx.gestor, tipoId);
    expect(r.osAnalisadas).toBe(1); expect(r.suficiente).toBe(false);
    expect(r.linhas.every((l) => !l.incluir)).toBe(true);
    await expect(tx((t) => aplicarSugestaoKit(t, c.ctx.gestor, tipoId, [cobre], 0))).rejects.toBeInstanceOf(ErroNegocio);
  });
  it("usa a mediana, inclui o que aparece em metade ou mais das OS e arredonda unidades inteiras", async () => {
    await osConcluida([[cobre, "5"], [cap, "1"]]);
    await osConcluida([[cobre, "4"]]);
    await osConcluida([[cobre, "3.5"], [fita, "1"]]);
    const r = await sugestaoKitPorUso(db, c.ctx.gestor, tipoId);
    expect(r.osAnalisadas).toBe(4); expect(r.suficiente).toBe(true);
    const by = (id: string) => r.linhas.find((l) => l.materialId === id)!;
    expect(by(cobre)).toMatchObject({ presenca: 4, mediana: "3.750", sugerida: "3.750", incluir: true });
    expect(by(cap)).toMatchObject({ presenca: 2, incluir: true, sugerida: "1.000" });
    expect(by(fita)).toMatchObject({ presenca: 1, incluir: false });
  });
  it("aplicar troca o kit pelas linhas escolhidas; OS em andamento não entram na conta", async () => {
    const [o] = await db.insert(s.ordemServico).values({ empresaId: c.empresaId, numero: Math.floor(Math.random() * 1e9), origem: "avulso", clienteId: c.cli.id, descricao: "Aberta", abertaPor: c.ctx.gestor.usuarioId, etapa: "em_atendimento", tipoServicoId: tipoId }).returning();
    void o;
    expect((await sugestaoKitPorUso(db, c.ctx.gestor, tipoId)).osAnalisadas).toBe(4);
    const t0 = await obterTipoServico(db, c.ctx.gestor, tipoId);
    await tx((t) => aplicarSugestaoKit(t, c.ctx.gestor, tipoId, [cobre, cap], t0.versao));
    const t1 = await obterTipoServico(db, c.ctx.gestor, tipoId);
    expect(t1.kit.map((k) => [k.materialId, k.quantidade]).sort()).toEqual([[cap, "1.000"], [cobre, "3.750"]].sort());
  });
});
