/** PR-1 — Competências viram lista fechada. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { ErroAcesso, ErroNegocio } from "@/server/erros";
import { listarCompetencias, salvarCompetencia, validarCompetencias, normalizarCompetencias } from "@/server/services/competencias";
import { atualizarProfissional } from "@/server/services/usuarios";
import { criarOS, atualizarOS } from "@/server/services/os";
import { recomendarTecnicos } from "@/server/services/recomendacao";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let outra: C;
beforeAll(async () => { c = await cenario(); outra = await cenario(); });
afterAll(async () => { await pool.end(); });

describe("Catálogo de competências", () => {
  it("cadastra, normaliza o código e lista só as ativas quando pedido", async () => {
    const a = await tx((t) => salvarCompetencia(t, c.ctx.gestor, null, { nome: "Instalação de split", codigo: " Split " }));
    expect(a.codigo).toBe("split");
    const b = await tx((t) => salvarCompetencia(t, c.ctx.gestor, null, { nome: "VRF" }));
    expect(b.codigo).toBe("vrf");
    await tx((t) => salvarCompetencia(t, c.ctx.gestor, b.id, { nome: "VRF", ativo: false }));
    const ativas = await listarCompetencias(db, c.ctx.gestor, { apenasAtivas: true });
    expect(ativas.map((x) => x.codigo)).toEqual(["split"]);
    const todas = await listarCompetencias(db, c.ctx.gestor);
    expect(todas.map((x) => x.codigo).sort()).toEqual(["split", "vrf"]);
  });

  it("recusa código repetido", async () => {
    await expect(tx((t) => salvarCompetencia(t, c.ctx.gestor, null, { nome: "Split de novo", codigo: "SPLIT" }))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("sem configuracao.gerenciar não cadastra", async () => {
    await expect(tx((t) => salvarCompetencia(t, c.ctx.admin, null, { nome: "Elétrica" }))).rejects.toBeInstanceOf(ErroAcesso);
    await expect(tx((t) => salvarCompetencia(t, c.ctx.aut, null, { nome: "Elétrica" }))).rejects.toBeInstanceOf(ErroAcesso);
  });

  it("validação estrita recusa código desconhecido ou inativo", async () => {
    expect(await validarCompetencias(db, c.ctx.gestor, ["Split", "split"])).toEqual(["split"]);
    await expect(validarCompetencias(db, c.ctx.gestor, ["pmoc"])).rejects.toBeInstanceOf(ErroNegocio);
    await expect(validarCompetencias(db, c.ctx.gestor, ["vrf"])).rejects.toBeInstanceOf(ErroNegocio); // inativa
  });

  it("outra empresa não enxerga nem valida o catálogo", async () => {
    expect(await listarCompetencias(db, outra.ctx.gestor)).toEqual([]);
    await expect(validarCompetencias(db, outra.ctx.gestor, ["split"])).rejects.toBeInstanceOf(ErroNegocio);
  });
});

describe("Caminhos antigos só normalizam", () => {
  it("profissional e OS gravam minúsculas sem repetição; competência inativa marcada é mantida", async () => {
    const p = await tx((t) => atualizarProfissional(t, c.ctx.gestor, c.prof.aut, { competencias: ["Split", " split", "VRF", ""] }));
    expect(p.competencias).toEqual(["split", "vrf"]); // vrf está inativa e continua gravada
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Normaliza" }));
    const o = await tx((t) => atualizarOS(t, c.ctx.gestor, os.id, { competenciasExigidas: ["SPLIT"] }));
    expect(o.competenciasExigidas).toEqual(["split"]);
  });

  it("recomendação compara sem diferenciar maiúsculas (dado antigo gravado direto no banco)", async () => {
    await db.update(s.profissional).set({ competencias: ["Split"] }).where(eq(s.profissional.id, c.prof.aut2));
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Rec" }));
    await db.update(s.ordemServico).set({ competenciasExigidas: ["split"] }).where(eq(s.ordemServico.id, os.id));
    const [ini, fim] = amanha(8);
    const r = await recomendarTecnicos(db, c.ctx.gestor, os.id, ini, fim);
    expect(r.candidatos.find((x) => x.profissionalId === c.prof.aut2)!.elegivel).toBe(true);
  });

  it("normalizarCompetencias troca espaços internos por _", () => {
    expect(normalizarCompetencias(["Ar Central", "ar_central"])).toEqual(["ar_central"]);
  });
});
