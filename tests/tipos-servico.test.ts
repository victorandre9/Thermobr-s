/** PR-2 — Tipo de serviço + kit. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { ErroAcesso, ErroNegocio } from "@/server/erros";
import { salvarCompetencia } from "@/server/services/competencias";
import { salvarTipoServico, listarTiposServico, obterTipoServico } from "@/server/services/tipos-servico";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let outra: C;
let cobre: string; let gas: string; let inativo: string;
beforeAll(async () => {
  c = await cenario(); outra = await cenario();
  await tx((t) => salvarCompetencia(t, c.ctx.gestor, null, { nome: "Split", codigo: "split" }));
  const [m1] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "CB14", nome: "Cobre 1/4", unidade: "m", fracionavel: true }).returning();
  const [m2] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "GAS", nome: "Gás R410", unidade: "un" }).returning();
  const [m3] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "OLD", nome: "Antigo", unidade: "un", ativo: false }).returning();
  cobre = m1.id; gas = m2.id; inativo = m3.id;
});
afterAll(async () => { await pool.end(); });

const base = (extra: Partial<Parameters<typeof salvarTipoServico>[3]> = {}) => ({ nome: "Preventiva split", competencias: ["split"], qtdProfissionais: 1, duracaoMin: 120, kit: [{ materialId: cobre, quantidade: "2,5" }, { materialId: gas, quantidade: "1" }], ...extra });

describe("Tipo de serviço", () => {
  let id: string;
  it("cria com kit e competências válidas", async () => {
    const t = await tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base()));
    id = t.id;
    const o = await obterTipoServico(db, c.ctx.gestor, id);
    expect(o.kit.map((k) => [k.materialId, k.quantidade])).toEqual([[cobre, "2.500"], [gas, "1.000"]]);
    expect(o.competencias).toEqual(["split"]);
  });

  it("recusa nome repetido (sem diferenciar maiúsculas)", async () => {
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "PREVENTIVA SPLIT" })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("recusa competência fora da lista", async () => {
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "X", competencias: ["vrf"] })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("recusa fração em unidade que não aceita, material repetido e material inativo", async () => {
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "Y", kit: [{ materialId: gas, quantidade: "1,5" }] })))).rejects.toBeInstanceOf(ErroNegocio);
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "Y", kit: [{ materialId: gas, quantidade: "1" }, { materialId: gas, quantidade: "2" }] })))).rejects.toBeInstanceOf(ErroNegocio);
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "Y", kit: [{ materialId: inativo, quantidade: "1" }] })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("recusa limites de técnicos e duração", async () => {
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "Z", qtdProfissionais: 0 })))).rejects.toBeInstanceOf(ErroNegocio);
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, null, base({ nome: "Z", duracaoMin: 5 })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("editar troca o kit inteiro e exige a versão atual", async () => {
    const atual = await obterTipoServico(db, c.ctx.gestor, id);
    await tx((x) => salvarTipoServico(x, c.ctx.gestor, id, base({ kit: [{ materialId: gas, quantidade: "2" }], versao: atual.versao })));
    const o = await obterTipoServico(db, c.ctx.gestor, id);
    expect(o.kit.map((k) => k.materialId)).toEqual([gas]);
    await expect(tx((x) => salvarTipoServico(x, c.ctx.gestor, id, base({ versao: atual.versao })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("desativado some da lista de ativos, mas continua acessível", async () => {
    const atual = await obterTipoServico(db, c.ctx.gestor, id);
    await tx((x) => salvarTipoServico(x, c.ctx.gestor, id, base({ ativo: false, versao: atual.versao })));
    expect((await listarTiposServico(db, c.ctx.gestor, { apenasAtivos: true })).map((t) => t.id)).not.toContain(id);
    expect((await obterTipoServico(db, c.ctx.gestor, id)).ativo).toBe(false);
  });

  it("sem configuracao.gerenciar não grava; técnico não lê; outra empresa não enxerga", async () => {
    await expect(tx((x) => salvarTipoServico(x, c.ctx.admin, null, base({ nome: "Adm" })))).rejects.toBeInstanceOf(ErroAcesso);
    await expect(listarTiposServico(db, c.ctx.aut)).rejects.toBeInstanceOf(ErroAcesso);
    expect(await listarTiposServico(db, c.ctx.admin)).not.toHaveLength(0); // administrativo lê (os.gerenciar)
    await expect(obterTipoServico(db, outra.ctx.gestor, id)).rejects.toBeInstanceOf(ErroAcesso);
  });
});
