/** PR-3a/3b — Reserva de material por visita (kit da visita). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import type { Ctx } from "@/server/auth/contexto";
import { criarOS, cancelarOS, conferirOS } from "@/server/services/os";
import { criarVisita, agendarVisita, cancelarVisita } from "@/server/services/agenda";
import { registrarEntradaAvulsa, registrarEntrega, confirmarRecebimento, reservarParaOS } from "@/server/services/materiais";
import { situacaoKitVisita } from "@/server/services/reservas-visita";
import { prontidaoVisita } from "@/server/services/prontidao";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let almox: string; let matA: string; let matB: string; let tipoId: string;
let dia = 1;
/** Intervalo único por teste, para não haver conflito de agenda entre os testes. */
const horario = () => { const [i, f] = amanha(6); const d = (dia++) * 86400000 * 2; return [new Date(i.getTime() + d), new Date(f.getTime() + d)] as const; };

beforeAll(async () => {
  c = await cenario();
  [{ id: almox }] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "almoxarifado")));
  const [a] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "CB", nome: "Cobre", unidade: "m", fracionavel: true }).returning();
  const [b] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "CP", nome: "Capacitor", unidade: "un" }).returning();
  matA = a.id; matB = b.id;
  await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: matA, quantidade: "100", destinoPosicaoId: almox }));
  await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: matB, quantidade: "1", destinoPosicaoId: almox }));
  const [tipo] = await db.insert(s.tipoServico).values({ empresaId: c.empresaId, nome: "Teste kit" }).returning();
  tipoId = tipo.id;
});
afterAll(async () => { await pool.end(); });

const saldo = async (m: string) => (await db.select().from(s.materialSaldo).where(and(eq(s.materialSaldo.materialId, m), eq(s.materialSaldo.posicaoId, almox))))[0];
const reservasAtivas = (visitaId: string) => db.select().from(s.materialReserva).where(and(eq(s.materialReserva.visitaId, visitaId), eq(s.materialReserva.situacao, "ativa")));

/** OS com kit (A: qa, B: qb) ligada a uma visita nova (como a OS completa fará). */
async function osComKit(qa = "3", qb = "2") {
  const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "Kit", equipamentos: [c.eq1.id],
    itens: [{ tipo: "material" as const, descricao: "Cobre", materialId: matA, quantidade: qa, unidade: "m" }, ...(qb === "0" ? [] : [{ tipo: "material" as const, descricao: "Capacitor", materialId: matB, quantidade: qb, unidade: "un" }])] }));
  await db.update(s.ordemServico).set({ tipoServicoId: tipoId }).where(eq(s.ordemServico.id, os.id));
  const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
  return { os, v };
}
const agendar = (ctx: Ctx, visitaId: string, motivo: string | null = null, prof = c.prof.aut) => { const [i, f] = horario(); return tx((t) => agendarVisita(t, ctx, visitaId, i, f, { profissionalIds: [prof] }, motivo)); };

describe("Reserva do kit ao agendar", () => {
  it("nova visita adota os itens de kit sem visita (OS criada por tipo de serviço)", async () => {
    const { v } = await osComKit();
    const kit = await situacaoKitVisita(db, v.id);
    expect(kit).toHaveLength(2);
  });

  it("reserva o que tem saldo, sinaliza o resto e não duplica ao reagendar", async () => {
    const antesB = await saldo(matB);
    const { os, v } = await osComKit("3", "2");
    await agendar(c.ctx.gestor, v.id);
    const rs = await reservasAtivas(v.id);
    expect(rs.find((r) => r.materialId === matA)!.quantidade).toBe("3.000");
    expect(rs.find((r) => r.materialId === matB)!.quantidade).toBe((Number(antesB.quantidade) - Number(antesB.reservado) >= 1 ? 1 : 0).toFixed(3));
    const [o] = await db.select().from(s.ordemServico).where(eq(s.ordemServico.id, os.id));
    expect(o.situacaoMaterial).toBe("pendente");
    const [p] = await db.select().from(s.pendencia).where(and(eq(s.pendencia.chave, `kit:${v.id}`), eq(s.pendencia.situacao, "aberta")));
    expect(p.tipo).toBe("material_necessario");
    // reagendar: mantém, não reserva em dobro
    await agendar(c.ctx.gestor, v.id, "cliente pediu");
    const rs2 = await reservasAtivas(v.id);
    expect(rs2.map((r) => [r.materialId, r.quantidade]).sort()).toEqual(rs.map((r) => [r.materialId, r.quantidade]).sort());
    // reservado nunca passa do saldo (CHECK)
    const sb = await saldo(matB);
    expect(Number(sb.reservado)).toBeLessThanOrEqual(Number(sb.quantidade));
  });

  it("cancelar a visita libera a reserva e fecha a pendência do kit", async () => {
    const { v } = await osComKit("5", "1");
    const antes = await saldo(matA);
    await agendar(c.ctx.gestor, v.id);
    expect(Number((await saldo(matA)).reservado)).toBe(Number(antes.reservado) + 5);
    await tx((t) => cancelarVisita(t, c.ctx.gestor, v.id, "cliente desistiu"));
    expect((await saldo(matA)).reservado).toBe(antes.reservado);
    expect(await reservasAtivas(v.id)).toHaveLength(0);
    const ps = await db.select().from(s.pendencia).where(and(eq(s.pendencia.chave, `kit:${v.id}`), eq(s.pendencia.situacao, "aberta")));
    expect(ps).toHaveLength(0);
    // itens do kit ficam sem visita para a próxima visita adotar
    expect(await situacaoKitVisita(db, v.id)).toHaveLength(0);
  });

  it("sem material.movimentar agenda, mas não reserva", async () => {
    const semMat: Ctx = { ...c.ctx.gestor, grants: new Map([...c.ctx.gestor.grants].filter(([k]) => k !== "material.movimentar")) };
    const { v } = await osComKit("2", "1");
    await agendar(semMat, v.id);
    expect(await reservasAtivas(v.id)).toHaveLength(0);
    const [vv] = await db.select().from(s.visita).where(eq(s.visita.id, v.id));
    expect(vv.situacao).toBe("agendada");
  });

  it("entrega parcial e depois remarcar não reserva de novo o que já foi entregue", async () => {
    const { os, v } = await osComKit("4", "0");
    await agendar(c.ctx.gestor, v.id);
    await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: matA, quantidade: "3", origemPosicaoId: almox, profissionalId: c.prof.aut, visitaId: v.id }));
    expect((await reservasAtivas(v.id))[0].quantidade).toBe("1.000");
    await agendar(c.ctx.gestor, v.id, "remarcado");
    const rs = await reservasAtivas(v.id);
    expect(rs).toHaveLength(1);
    expect(rs[0].quantidade).toBe("1.000"); // 4 previsto − 3 entregue − 1 reservado = 0 a reservar
  });
});

describe("Entrega e prontidão por visita", () => {
  it("entrega consome a reserva da visita certa e nunca a de outra visita", async () => {
    const { os, v } = await osComKit("2", "0");
    const v2 = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    await db.insert(s.osItem).values({ osId: os.id, tipo: "material", descricao: "Cobre v2", materialId: matA, quantidade: "5", unidade: "m", visitaId: v2.id });
    await agendar(c.ctx.gestor, v.id);
    await agendar(c.ctx.gestor, v2.id, null, c.prof.aut2);
    await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: matA, quantidade: "2", origemPosicaoId: almox, profissionalId: c.prof.aut2, visitaId: v2.id }));
    expect((await reservasAtivas(v.id))[0].quantidade).toBe("2.000"); // v1 intacta
    expect((await reservasAtivas(v2.id))[0].quantidade).toBe("3.000");
    // sem visita e com reservas de duas visitas: não consome nenhuma
    await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: matA, quantidade: "1", origemPosicaoId: almox, profissionalId: c.prof.aut, osId: os.id }));
    expect((await reservasAtivas(v.id))[0].quantidade).toBe("2.000");
    expect((await reservasAtivas(v2.id))[0].quantidade).toBe("3.000");
  });

  it("prontidão: só reservado = alerta; entregue e confirmado = ok", async () => {
    const { os, v } = await osComKit("2", "0");
    await agendar(c.ctx.gestor, v.id);
    let p = await prontidaoVisita(db, c.ctx.gestor, v.id);
    expect(p.itens.find((i) => i.codigo === "materiais")!.status).toBe("alerta");
    const mov = await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: matA, quantidade: "2", origemPosicaoId: almox, profissionalId: c.prof.aut, visitaId: v.id }));
    p = await prontidaoVisita(db, c.ctx.gestor, v.id);
    expect(p.itens.find((i) => i.codigo === "materiais")!.status).toBe("alerta"); // em trânsito
    await tx((t) => confirmarRecebimento(t, c.ctx.aut, mov.id));
    p = await prontidaoVisita(db, c.ctx.gestor, v.id);
    expect(p.itens.find((i) => i.codigo === "materiais")!.status).toBe("ok");
  });

  it("reserva antiga, só por OS, continua funcionando na entrega", async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Legado" }));
    const r = await tx((t) => reservarParaOS(t, c.ctx.admin, { osId: os.id, materialId: matA, quantidade: "2", posicaoId: almox }));
    expect(r.visitaId).toBeNull();
    await tx((t) => registrarEntrega(t, c.ctx.admin, { materialId: matA, quantidade: "2", origemPosicaoId: almox, profissionalId: c.prof.aut, osId: os.id }));
    const [rr] = await db.select().from(s.materialReserva).where(eq(s.materialReserva.id, r.id));
    expect(rr.situacao).toBe("atendida");
  });
});

describe("Liberação ao encerrar", () => {
  it("cancelar a OS libera material (inclusive reserva antiga) e o veículo reservado", async () => {
    const { os, v } = await osComKit("2", "0");
    const [i, f] = horario();
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut], veiculoId: c.v2.id }, null));
    await tx((t) => reservarParaOS(t, c.ctx.admin, { osId: os.id, materialId: matA, quantidade: "1", posicaoId: almox }));
    const antes = await saldo(matA);
    await tx((t) => cancelarOS(t, c.ctx.gestor, os.id, "teste"));
    expect(Number((await saldo(matA)).reservado)).toBe(Number(antes.reservado) - 3);
    const recs = await db.select().from(s.recursoReserva).where(and(eq(s.recursoReserva.visitaId, v.id), eq(s.recursoReserva.ativo, true)));
    expect(recs).toHaveLength(0);
  });

  it("OS conferida e encerrada não deixa material reservado", async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Encerrar" }));
    await tx((t) => reservarParaOS(t, c.ctx.admin, { osId: os.id, materialId: matA, quantidade: "1", posicaoId: almox }));
    await tx((t) => conferirOS(t, c.ctx.gestor, os.id, undefined, "encerramento de teste"));
    const ativas = await db.select().from(s.materialReserva).where(and(eq(s.materialReserva.osId, os.id), eq(s.materialReserva.situacao, "ativa")));
    expect(ativas).toHaveLength(0);
  });

  it("duas visitas disputando o último item ao mesmo tempo: nunca reserva além do saldo", async () => {
    const [m] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "ULT", nome: "Último", unidade: "un" }).returning();
    await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: m.id, quantidade: "1", destinoPosicaoId: almox }));
    const mk = async (prof: string) => {
      const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Disputa", itens: [{ tipo: "material", descricao: "Último", materialId: m.id, quantidade: "1", unidade: "un" }] }));
      await db.update(s.ordemServico).set({ tipoServicoId: tipoId }).where(eq(s.ordemServico.id, os.id));
      const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
      return { v, prof };
    };
    const a = await mk(c.prof.aut); const b = await mk(c.prof.aut2);
    const [i, f] = horario();
    await Promise.all([a, b].map((x) => tx((t) => agendarVisita(t, c.ctx.gestor, x.v.id, i, f, { profissionalIds: [x.prof] }, null))));
    const [sl] = await db.select().from(s.materialSaldo).where(and(eq(s.materialSaldo.materialId, m.id), eq(s.materialSaldo.posicaoId, almox)));
    expect(sl.reservado).toBe("1.000");
    const total = [...await reservasAtivas(a.v.id), ...await reservasAtivas(b.v.id)];
    expect(total).toHaveLength(1);
  });
});
