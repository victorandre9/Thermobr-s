/** Design PR 11 (D4/D5): página do cliente sem login — link com validade, só dados do atendimento, avaliação 1–5 uma vez. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { gerarLinkCliente, lerLinkCliente, avaliarPorLink } from "@/server/services/link-cliente";

let c: Awaited<ReturnType<typeof cenario>>; let n = 0;
async function visita() {
  const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "Limpeza do split", equipamentos: [c.eq1.id], itens: [] }));
  const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
  const [i, f] = amanha(100 + n++ * 3);
  await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut] }, null));
  return v.id;
}
const finalizar = (vid: string) => db.update(s.visita).set({ situacao: "finalizada", resultado: "concluida", checkinEm: new Date(Date.now() - 3600_000), checkoutEm: new Date() }).where(eq(s.visita.id, vid));
beforeAll(async () => { c = await cenario(); });
afterAll(async () => { await pool.end(); });

describe("gerar e ler o link", () => {
  it("gestor gera; o token não fica no banco (só o hash); a leitura mostra só o atendimento", async () => {
    const vid = await visita();
    const { token } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    expect(token.length).toBeGreaterThanOrEqual(40);
    const [l] = await db.select().from(s.linkCliente).where(eq(s.linkCliente.visitaId, vid));
    expect(l.tokenHash).not.toContain(token);
    const d = await lerLinkCliente(db, token);
    expect(d).toMatchObject({ servico: "Atendimento técnico", status: { st: "agendada" }, podeAvaliar: false, avaliacao: null });
    expect(Object.keys(d!)).not.toEqual(expect.arrayContaining(["telefone", "endereco", "documento", "valor"]));
    expect(d!.tecnico).not.toContain(" "); // só o primeiro nome
  });
  it("técnico da visita também gera (D4); técnico de fora não", async () => {
    const vid = await visita();
    await expect(tx((t) => gerarLinkCliente(t, c.ctx.aut, vid))).resolves.toHaveProperty("token");
    await expect(tx((t) => gerarLinkCliente(t, c.ctx.aut2, vid))).rejects.toThrow();
  });
  it("ajudante (auxiliar) não gera nem troca o link", async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "AUX", equipamentos: [c.eq1.id], itens: [] }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    const [i, f] = amanha(100 + n++ * 3);
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut, c.prof.aut2], responsavelId: c.prof.aut }, null));
    await expect(tx((t) => gerarLinkCliente(t, c.ctx.aut2, v.id))).rejects.toThrow();
    await expect(tx((t) => gerarLinkCliente(t, c.ctx.aut, v.id))).resolves.toHaveProperty("token");
  });

  it("gerar outro revoga o anterior", async () => {
    const vid = await visita();
    const a = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    const b = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    expect(await lerLinkCliente(db, a.token)).toBeNull();
    expect(await lerLinkCliente(db, b.token)).not.toBeNull();
  });
  it("expirado ou inventado: nulo (sem dizer o motivo)", async () => {
    const vid = await visita();
    const { token } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    await db.update(s.linkCliente).set({ expiraEm: new Date(Date.now() - 1000) }).where(eq(s.linkCliente.visitaId, vid));
    expect(await lerLinkCliente(db, token)).toBeNull();
    expect(await lerLinkCliente(db, "x".repeat(43))).toBeNull();
    expect(await lerLinkCliente(db, "")).toBeNull();
  });
});

describe("prazo do link", () => {
  it("conta do fim real; depois de 7 dias não gera mais (regerar não estica)", async () => {
    const vid = await visita();
    await db.update(s.visita).set({ situacao: "finalizada", resultado: "concluida", checkinEm: new Date(Date.now() - 9 * 86400_000), checkoutEm: new Date(Date.now() - 8 * 86400_000) }).where(eq(s.visita.id, vid));
    await expect(tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid))).rejects.toThrow(/prazo/i);
    const vid2 = await visita();
    const fim = new Date(Date.now() - 2 * 86400_000);
    await db.update(s.visita).set({ situacao: "finalizada", resultado: "concluida", checkinEm: new Date(fim.getTime() - 3600_000), checkoutEm: fim }).where(eq(s.visita.id, vid2));
    const { expiraEm } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid2));
    expect(Math.abs(expiraEm.getTime() - (fim.getTime() + 7 * 86400_000))).toBeLessThan(1000);
  });
  it("mostra o tipo de serviço, nunca a descrição livre da OS", async () => {
    const vid = await visita();
    const { token } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    expect(JSON.stringify(await lerLinkCliente(db, token))).not.toContain("Limpeza do split");
  });
});

describe("avaliação pelo link", () => {
  it("só depois de concluída, nota 1 a 5, uma vez só", async () => {
    const vid = await visita();
    const { token } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    await expect(tx((t) => avaliarPorLink(t, token, { nota: 5 }))).rejects.toThrow(/concluído|concluída/i);
    await finalizar(vid);
    expect((await lerLinkCliente(db, token))!.podeAvaliar).toBe(true);
    await expect(tx((t) => avaliarPorLink(t, token, { nota: 6 }))).rejects.toThrow(/1 a 5/);
    await tx((t) => avaliarPorLink(t, token, { nota: 4, comentario: "Rápido e limpo" }));
    await expect(tx((t) => avaliarPorLink(t, token, { nota: 1 }))).rejects.toThrow(/já/i);
    const d = await lerLinkCliente(db, token);
    expect(d).toMatchObject({ podeAvaliar: false, avaliacao: 4 });
    const [a] = await db.select().from(s.avaliacaoAtendimento).where(eq(s.avaliacaoAtendimento.visitaId, vid));
    expect(a).toMatchObject({ nota: 4, comentario: "Rápido e limpo" });
  });
  it("comentário longo é cortado em 500", async () => {
    const vid = await visita(); await finalizar(vid);
    const { token } = await tx((t) => gerarLinkCliente(t, c.ctx.gestor, vid));
    await tx((t) => avaliarPorLink(t, token, { nota: 3, comentario: "a".repeat(900) }));
    const [a] = await db.select().from(s.avaliacaoAtendimento).where(eq(s.avaliacaoAtendimento.visitaId, vid));
    expect(a.comentario!.length).toBe(500);
  });
});
