/** Design PR 5: Painel do dia — atrasadas no topo, linha do tempo por técnico, reatribuir com motivo. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { painelDoDia, reatribuirVisita } from "@/server/services/painel";
import { blocoTimeline, atrasoVisita } from "@/lib/painel";

describe("regras puras do painel", () => {
  const dia = "2026-12-01"; // 00:00 SP = 03:00Z
  const h = (hh: number, mm = 0) => new Date(Date.UTC(2026, 11, 1, hh + 3, mm));
  it("bloco na linha do tempo (7h–19h) em %", () => {
    expect(blocoTimeline(h(7), h(10), dia)).toEqual({ esquerda: 0, largura: 25 });
    expect(blocoTimeline(h(13), h(19), dia)).toEqual({ esquerda: 50, largura: 50 });
  });
  it("corta o que sai da janela e garante largura mínima visível", () => {
    const a = blocoTimeline(h(6), h(8), dia), b = blocoTimeline(h(18), h(21), dia);
    expect(a.esquerda).toBe(0); expect(a.largura).toBeCloseTo(100 / 12, 6);
    expect(b.esquerda).toBeCloseTo((11 / 12) * 100, 6); expect(b.largura).toBeCloseTo(100 / 12, 6);
    expect(blocoTimeline(h(10), h(10, 5), dia).largura).toBeGreaterThanOrEqual(4);
  });
  it("atraso: agendada que passou do início; em atendimento que passou do fim", () => {
    const agora = h(10, 30);
    expect(atrasoVisita({ situacao: "agendada", inicio: h(9), fim: h(11) }, agora)).toBe("Não iniciada — previsto 09:00");
    expect(atrasoVisita({ situacao: "agendada", inicio: h(11), fim: h(12) }, agora)).toBeNull();
    expect(atrasoVisita({ situacao: "em_atendimento", inicio: h(8), fim: h(10) }, agora)).toBe("Passou do fim previsto (10:00)");
    expect(atrasoVisita({ situacao: "finalizada", inicio: h(8), fim: h(9) }, agora)).toBeNull();
  });
});

describe("painelDoDia e reatribuirVisita", () => {
  let c: Awaited<ReturnType<typeof cenario>>; let visitaId: string;
  const ini = new Date(Date.now() - 2 * 3600_000), fim = new Date(Date.now() + 3600_000);
  beforeAll(async () => {
    c = await cenario();
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "Painel", equipamentos: [c.eq1.id], itens: [] }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    visitaId = v.id;
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, ini, fim, { profissionalIds: [c.prof.aut] }, null));
  });
  afterAll(async () => { await pool.end(); });

  it("lista técnicos com seus blocos e a visita atrasada no topo", async () => {
    const p = await painelDoDia(db, c.ctx.gestor, new Date());
    const t = p.tecnicos.find((x) => x.id === c.prof.aut)!;
    expect(t.blocos.some((b) => b.visitaId === visitaId)).toBe(true);
    expect(p.atrasadas.map((a) => a.visitaId)).toContain(visitaId);
    expect(p.atualizadoEm).toBeInstanceOf(Date);
  });

  it("reatribuir exige motivo", async () => {
    await expect(tx((t) => reatribuirVisita(t, c.ctx.gestor, { visitaId, deProfissionalId: c.prof.aut, paraProfissionalId: c.prof.aut2, motivo: " " }))).rejects.toThrow(/motivo/i);
  });

  it("reatribuir para quem já está na visita é recusado (não encolhe a equipe calado)", async () => {
    await expect(tx((t) => reatribuirVisita(t, c.ctx.gestor, { visitaId, deProfissionalId: c.prof.aut, paraProfissionalId: c.prof.aut, motivo: "x" }))).rejects.toThrow();
  });

  it("reatribuir troca o técnico no mesmo horário e guarda o motivo", async () => {
    await tx((t) => reatribuirVisita(t, c.ctx.gestor, { visitaId, deProfissionalId: c.prof.aut, paraProfissionalId: c.prof.aut2, motivo: "Técnico com o carro quebrado" }));
    const rs = await db.select().from(s.agendaReserva).where(and(eq(s.agendaReserva.visitaId, visitaId), eq(s.agendaReserva.ativo, true)));
    expect(rs.map((r) => r.profissionalId)).toEqual([c.prof.aut2]);
    const reag = await db.select().from(s.visitaReagendamento).where(eq(s.visitaReagendamento.visitaId, visitaId));
    expect(reag.at(-1)?.motivo).toBe("Técnico com o carro quebrado");
  });

  it("técnico não abre o painel nem reatribui", async () => {
    await expect(painelDoDia(db, c.ctx.aut, new Date())).rejects.toThrow();
    await expect(tx((t) => reatribuirVisita(t, c.ctx.aut, { visitaId, deProfissionalId: c.prof.aut2, paraProfissionalId: c.prof.aut, motivo: "x" }))).rejects.toThrow();
  });
});

describe("arrastar para reatribuir", () => {
  it("só visita agendada, para outro técnico", async () => {
    const { podeSoltar } = await import("@/lib/painel");
    expect(podeSoltar({ profissionalId: "a", situacao: "agendada", visitaId: "v" }, "b")).toBe(true);
    expect(podeSoltar({ profissionalId: "a", situacao: "agendada", visitaId: "v" }, "a")).toBe(false);
    expect(podeSoltar({ profissionalId: "a", situacao: "em_atendimento", visitaId: "v" }, "b")).toBe(false);
    expect(podeSoltar({ profissionalId: "a", situacao: null, visitaId: null }, "b")).toBe(false);
  });
});

describe("mapa por bairro (D6, sem GPS)", () => {
  it("agrupa visitas por bairro, conta por status e lista técnicos; atrasadas primeiro", async () => {
    const { agruparPorBairro } = await import("@/lib/painel");
    const agora = new Date("2026-12-01T15:00:00Z");
    const b = (visitaId: string, bairro: string | null, situacao: string, tecnico: string, ini: string) =>
      ({ visitaId, bairro, situacao, resultado: null, aCaminho: false, tecnico, inicio: new Date(ini), fim: new Date(new Date(ini).getTime() + 3600_000) });
    const g = agruparPorBairro([
      b("1", "Centro", "agendada", "Ana", "2026-12-01T16:00:00Z"),
      b("1", "Centro", "agendada", "Beto", "2026-12-01T16:00:00Z"), // mesma visita, 2 técnicos
      b("2", "centro ", "em_atendimento", "Caio", "2026-12-01T14:00:00Z"),
      b("3", "Cambuí", "agendada", "Ana", "2026-12-01T13:00:00Z"), // atrasada
      b("4", null, "agendada", "Duda", "2026-12-01T17:00:00Z"),
    ], agora);
    expect(g.map((x) => x.bairro)).toEqual(["Cambuí", "Centro", "Sem bairro"]);
    expect(g[1]).toMatchObject({ total: 2, tecnicos: ["Ana", "Beto", "Caio"] });
    expect(g[1].porStatus).toMatchObject({ agendada: 1, execucao: 1 });
    expect(g[0].porStatus).toMatchObject({ atrasada: 1 });
  });
});
