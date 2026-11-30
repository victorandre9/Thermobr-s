/** PR-4 — Recomendação por requisitos (antes de a OS existir). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { ErroAcesso } from "@/server/erros";
import { criarOS, atualizarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { recomendarTecnicos, recomendarTecnicosPara } from "@/server/services/recomendacao";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let outra: C;
beforeAll(async () => {
  c = await cenario(); outra = await cenario();
  await db.update(s.profissional).set({ competencias: ["split"] }).where(eq(s.profissional.id, c.prof.aut));
  await db.update(s.profissional).set({ competencias: ["split"] }).where(eq(s.profissional.id, c.prof.aut2));
  await db.update(s.profissional).set({ competencias: ["vrf"] }).where(eq(s.profissional.id, c.prof.prop));
});
afterAll(async () => { await pool.end(); });

describe("Recomendação por requisitos", () => {
  it("sem OS: elegível, ocupado e sem competência, com motivos", async () => {
    const [ini, fim] = amanha(9);
    // aut2 ocupado no horário
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Ocupa" }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, ini, fim, { profissionalIds: [c.prof.aut2] }, null));
    const r = await recomendarTecnicosPara(db, c.ctx.gestor, { clienteId: c.cli.id, localId: c.local.id, equipamentoIds: [c.eq1.id], competencias: ["SPLIT"], qtdProfissionais: 1 }, ini, fim);
    const by = (id: string) => r.candidatos.find((x) => x.profissionalId === id)!;
    expect(by(c.prof.aut).elegivel).toBe(true);
    expect(by(c.prof.aut2).impedimentos.join(" ")).toMatch(/outra visita/);
    expect(by(c.prof.prop).impedimentos.join(" ")).toMatch(/Sem competência/);
    expect(r.candidatos[0].profissionalId).toBe(c.prof.aut);
  });

  it("considera conflito de ferramenta exclusiva informada", async () => {
    const [ini, fim] = amanha(13);
    const [f] = await db.insert(s.ferramenta).values({ empresaId: c.empresaId, codigo: "BV1", nome: "Bomba de vácuo", exclusiva: true }).returning();
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Ferr" }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, ini, fim, { profissionalIds: [c.prof.prop], ferramentaIds: [f.id] }, null));
    const r = await recomendarTecnicosPara(db, c.ctx.gestor, { clienteId: c.cli.id, competencias: [], qtdProfissionais: 1 }, ini, fim, { ferramentaIds: [f.id] });
    expect(r.conflitosRecurso.join(" ")).toMatch(/Bomba de vácuo/);
  });

  it("dá o mesmo resultado que o invólucro por OS", async () => {
    const [ini, fim] = amanha(16);
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "Par", equipamentos: [c.eq1.id] }));
    await tx((t) => atualizarOS(t, c.ctx.gestor, os.id, { competenciasExigidas: ["split"], qtdProfissionais: 2 }));
    const a = await recomendarTecnicos(db, c.ctx.gestor, os.id, ini, fim);
    const b = await recomendarTecnicosPara(db, c.ctx.gestor, { clienteId: c.cli.id, localId: c.local.id, equipamentoIds: [c.eq1.id], competencias: ["split"], qtdProfissionais: 2 }, ini, fim);
    expect(b).toEqual(a);
  });

  it("recusa cliente, equipamento ou ferramenta de outra empresa e quem não gerencia agenda", async () => {
    const [ini, fim] = amanha(18);
    await expect(recomendarTecnicosPara(db, outra.ctx.gestor, { clienteId: c.cli.id, competencias: [], qtdProfissionais: 1 }, ini, fim)).rejects.toBeInstanceOf(ErroAcesso);
    await expect(recomendarTecnicosPara(db, c.ctx.gestor, { clienteId: c.cli.id, equipamentoIds: [outra.eq1.id], competencias: [], qtdProfissionais: 1 }, ini, fim)).rejects.toBeInstanceOf(ErroAcesso);
    await expect(recomendarTecnicosPara(db, c.ctx.aut, { clienteId: c.cli.id, competencias: [], qtdProfissionais: 1 }, ini, fim)).rejects.toBeInstanceOf(ErroAcesso);
  });
});
