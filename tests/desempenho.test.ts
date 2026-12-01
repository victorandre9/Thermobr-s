/** Design PR 7: Desempenho v2 — pontualidade, retrabalho em 30 dias, tempo por tipo, material × kit (sem nota). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { desempenho } from "@/server/services/desempenho";
import { amostra, TOLERANCIA_MIN } from "@/lib/desempenho";

describe("regras puras", () => {
  it("amostra pequena (< 10) não vira ranking", () => {
    expect(amostra(9)).toBe("poucos");
    expect(amostra(10)).toBe("ok");
    expect(TOLERANCIA_MIN).toBe(15);
  });
});

describe("desempenho (banco)", () => {
  let c: Awaited<ReturnType<typeof cenario>>; let tipoId: string;
  const dia = (d: number, h: number) => new Date(Date.UTC(2026, 10, d, h + 3)); // novembro/2026, horário SP
  async function visitaFinalizada(d: number, atrasoMin: number, resultado: string, minutos: number) {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "D", equipamentos: [c.eq1.id], itens: [] }));
    await db.update(s.ordemServico).set({ tipoServicoId: tipoId }).where(eq(s.ordemServico.id, os.id));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, dia(d, 9), dia(d, 11), { profissionalIds: [c.prof.aut] }, null));
    const ci = new Date(dia(d, 9).getTime() + atrasoMin * 60000);
    await db.update(s.visita).set({ situacao: "finalizada", resultado, checkinEm: ci, checkoutEm: new Date(ci.getTime() + minutos * 60000) }).where(eq(s.visita.id, v.id));
    await db.insert(s.visitaExecucao).values({ visitaId: v.id, equipamentoId: c.eq1.id, servicoRealizado: "x", testeFuncionamento: "ok", resultado: "concluido" });
    return v.id;
  }
  beforeAll(async () => {
    c = await cenario();
    [{ id: tipoId }] = await db.insert(s.tipoServico).values({ empresaId: c.empresaId, nome: "Desemp", duracaoMin: 60 }).returning();
    await visitaFinalizada(2, 5, "concluida", 90);   // pontual; volta ao mesmo equipamento no dia 12 → retrabalho
    await visitaFinalizada(12, 40, "concluida", 30); // atrasada 40 min
  });
  afterAll(async () => { await pool.end(); });

  it("por técnico: pontualidade, retrabalho e tempo médio, com 'poucos dados'", async () => {
    const r = await desempenho(db, c.ctx.gestor, "2026-11-01", "2026-11-30");
    const t = r.tecnicos.find((x) => x.profissionalId === c.prof.aut)!;
    expect(t).toMatchObject({ finalizadas: 2, pontuais: 1, pontualidade: 50, retrabalhos: 1, retrabalho: 50, minutosMedio: 60, amostra: "poucos" });
  });

  it("por tipo de serviço: tempo real × duração cadastrada", async () => {
    const r = await desempenho(db, c.ctx.gestor, "2026-11-01", "2026-11-30");
    const tp = r.tipos.find((x) => x.tipoId === tipoId)!;
    expect(tp).toMatchObject({ visitas: 2, minutosMedio: 60, duracaoCadastrada: 60 });
  });

  it("técnico não vê o desempenho da equipe", async () => {
    await expect(desempenho(db, c.ctx.aut, "2026-11-01", "2026-11-30")).rejects.toThrow();
  });
});
