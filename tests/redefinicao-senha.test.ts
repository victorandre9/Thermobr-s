/** S1 (docs/seguranca-lgpd.md): só quem gerencia usuários gera link de troca de senha; senha de gestor, só outro gestor. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { pode } from "@/server/auth/contexto";
import { emitirRedefinicao } from "@/server/services/autenticacao";

let c: Awaited<ReturnType<typeof cenario>>;
beforeAll(async () => { c = await cenario(); });
afterAll(async () => { await pool.end(); });
const tokens = async (usuarioId: string) => (await db.select().from(s.redefinicaoSenha).where(eq(s.redefinicaoSenha.usuarioId, usuarioId))).length;

describe("emitirRedefinicao (S1)", () => {
  it("técnico não gera link para o gestor (nem para ninguém) e nada é gravado", async () => {
    const antes = await tokens(c.ctx.gestor.usuarioId);
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.aut, c.ctx.gestor.usuarioId))).rejects.toThrow();
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.aut, c.ctx.aut2.usuarioId))).rejects.toThrow();
    expect(await tokens(c.ctx.gestor.usuarioId)).toBe(antes);
  });
  it("financeiro não gera link", async () => {
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.fin, c.ctx.gestor.usuarioId))).rejects.toThrow();
  });
  it("administrativo: sem 'gerenciar usuários' não gera; com a permissão, nunca para um gestor", async () => {
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.admin, c.ctx.gestor.usuarioId))).rejects.toThrow();
    if (pode(c.ctx.admin, "usuario.gerenciar")) await expect(tx((t) => emitirRedefinicao(t, c.ctx.admin, c.ctx.aut.usuarioId))).resolves.toBeTypeOf("string");
    else await expect(tx((t) => emitirRedefinicao(t, c.ctx.admin, c.ctx.aut.usuarioId))).rejects.toThrow();
  });
  it("gestor gera link para técnico e para outro gestor", async () => {
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.gestor, c.ctx.aut.usuarioId))).resolves.toBeTypeOf("string");
    await expect(tx((t) => emitirRedefinicao(t, c.ctx.gestor, c.ctx.gestor2.usuarioId))).resolves.toBeTypeOf("string");
  });
});
