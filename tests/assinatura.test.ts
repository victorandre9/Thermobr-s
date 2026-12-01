/** Design PR 10 (D3): assinatura desenhada opcional na ciência; "ciência não é aprovação" continua. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita } from "@/server/services/agenda";
import { emitirRelatorio, registrarCiencia } from "@/server/services/relatorio-atendimento";
import { assinaturaValida, MAX_ASSINATURA } from "@/lib/assinatura";

describe("assinaturaValida (regra pura)", () => {
  it("aceita só comandos M/L e números (sem script, sem outros comandos)", () => {
    expect(assinaturaValida("M10 20 L30 40 L35 42 M50 50 L60 60")).toBe(true);
    expect(assinaturaValida("M10 20")).toBe(false); // sem traço não é assinatura
    expect(assinaturaValida('M10 20 L30 40"/><script>')).toBe(false);
    expect(assinaturaValida("M10 20 C1 2 3 4 5 6")).toBe(false);
    expect(assinaturaValida("M1 1 L2 2 ".repeat(MAX_ASSINATURA))).toBe(false);
  });
});

describe("registrarCiencia com assinatura", () => {
  let c: Awaited<ReturnType<typeof cenario>>;
  const relatorio = async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "AS", equipamentos: [c.eq1.id], itens: [] }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    await db.update(s.visita).set({ situacao: "finalizada", resultado: "concluida", checkinEm: new Date(Date.now() - 3600_000), checkoutEm: new Date() }).where(eq(s.visita.id, v.id));
    return tx((t) => emitirRelatorio(t, c.ctx.admin, { osId: os.id, visitaId: v.id, anexosIds: [] }));
  };
  beforeAll(async () => { c = await cenario(); });
  afterAll(async () => { await pool.end(); });

  it("guarda a assinatura junto com o nome", async () => {
    const r = await relatorio();
    await tx((t) => registrarCiencia(t, c.ctx.admin, r.id, { situacao: "registrada", nome: "Dona Maria", assinatura: "M10 20 L30 40" }));
    const [x] = await db.select().from(s.relatorioAtendimento).where(eq(s.relatorioAtendimento.id, r.id));
    expect(x).toMatchObject({ cienciaSituacao: "registrada", cienciaNome: "Dona Maria", cienciaAssinatura: "M10 20 L30 40" });
  });
  it("sem assinatura continua valendo (opcional)", async () => {
    const r = await relatorio();
    await tx((t) => registrarCiencia(t, c.ctx.admin, r.id, { situacao: "registrada", nome: "Sr. João" }));
    const [x] = await db.select().from(s.relatorioAtendimento).where(eq(s.relatorioAtendimento.id, r.id));
    expect(x.cienciaAssinatura).toBeNull();
  });
  it("assinatura inválida é recusada; e não vale para ausente/recusada", async () => {
    const r = await relatorio();
    await expect(tx((t) => registrarCiencia(t, c.ctx.admin, r.id, { situacao: "registrada", nome: "X", assinatura: "<svg onload=1>" }))).rejects.toThrow(/assinatura/i);
    await expect(tx((t) => registrarCiencia(t, c.ctx.admin, r.id, { situacao: "recusada", observacao: "não quis", assinatura: "M1 1 L2 2" }))).rejects.toThrow(/assinatura/i);
  });
});

describe("QuadroAssinatura (tela)", () => {
  it("é opcional, tem rótulo acessível e envia o campo 'assinatura'", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { QuadroAssinatura } = await import("@/components/assinatura");
    const html = renderToStaticMarkup(createElement(QuadroAssinatura));
    expect(html).toContain('name="assinatura"');
    expect(html).toContain('role="img"');
    expect(html).toContain("Assinatura (opcional)");
    expect(html).toContain("Ciência não é aprovação");
  });
});
