/** PR-5 — OS completa em uma transação (AC-001, 005, 006, 007, 008, 009, 011). */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import type { Ctx } from "@/server/auth/contexto";
import { ErroAcesso, ErroNegocio } from "@/server/erros";
import { salvarCompetencia } from "@/server/services/competencias";
import { salvarTipoServico, obterTipoServico } from "@/server/services/tipos-servico";
import { registrarEntradaAvulsa } from "@/server/services/materiais";
import { criarOSCompleta, type NovaOSCompleta } from "@/server/services/os-completa";
import { visitasSemAgenda } from "@/server/services/agenda";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let almox: string; let comSaldo: string; let semSaldo: string; let tipoId: string;
let n = 0; const chave = () => `t-${Date.now()}-${n++}`;
let h = 0; const horario = () => { const [i, f] = amanha(6); const d = (++h) * 86400000 * 3; return [new Date(i.getTime() + d), new Date(f.getTime() + d)] as const; };
const semPerm = (ctx: Ctx, ...perms: string[]): Ctx => ({ ...ctx, grants: new Map([...ctx.grants].filter(([k]) => !perms.includes(k))) });

beforeAll(async () => {
  c = await cenario();
  [{ id: almox }] = await db.select().from(s.materialPosicao).where(and(eq(s.materialPosicao.empresaId, c.empresaId), eq(s.materialPosicao.tipo, "almoxarifado")));
  const [a] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "CB", nome: "Cobre 1/4", unidade: "m", fracionavel: true }).returning();
  const [b] = await db.insert(s.material).values({ empresaId: c.empresaId, codigo: "CP", nome: "Capacitor", unidade: "un" }).returning();
  comSaldo = a.id; semSaldo = b.id;
  await tx((t) => registrarEntradaAvulsa(t, c.ctx.admin, { materialId: comSaldo, quantidade: "200", destinoPosicaoId: almox }));
  await tx((t) => salvarCompetencia(t, c.ctx.gestor, null, { nome: "Split", codigo: "split" }));
  await db.update(s.profissional).set({ competencias: ["split"] }).where(eq(s.profissional.id, c.prof.aut));
  const t = await tx((x) => salvarTipoServico(x, c.ctx.gestor, null, { nome: "Preventiva split", competencias: ["split"], qtdProfissionais: 1, duracaoMin: 120, kit: [{ materialId: comSaldo, quantidade: "3" }] }));
  tipoId = t.id;
});
afterAll(async () => { await pool.end(); });

const dados = (extra: Partial<NovaOSCompleta> = {}, comAgenda = true, prof = c.prof.aut): NovaOSCompleta => {
  const [ini, fim] = horario();
  return {
    chave: chave(),
    os: { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, equipamentos: [c.eq1.id], descricao: "Preventiva", tipoServicoId: tipoId, competencias: ["split"], qtdProfissionais: 1 },
    kit: [{ materialId: comSaldo, quantidade: "3" }],
    agenda: comAgenda ? { inicio: ini, fim, profissionalIds: [prof], responsavelId: prof } : null,
    ...extra,
  };
};
const reservasDaVisita = (v: string) => db.select().from(s.materialReserva).where(and(eq(s.materialReserva.visitaId, v), eq(s.materialReserva.situacao, "ativa")));
const contador = async () => (await db.select().from(s.contador).where(and(eq(s.contador.empresaId, c.empresaId), eq(s.contador.chave, "os"))))[0]?.valor ?? 0;

describe("OS completa", () => {
  it("AC-001: cria OS + visita agendada + kit previsto + reserva ligada à visita", async () => {
    const r = await tx((t) => criarOSCompleta(t, c.ctx.gestor, dados()));
    expect(r.repetido).toBe(false);
    expect(r.visita!.situacao).toBe("agendada");
    const [resp] = await db.select().from(s.agendaReserva).where(and(eq(s.agendaReserva.visitaId, r.visita!.id), eq(s.agendaReserva.ativo, true)));
    expect(resp.papelNaVisita).toBe("responsavel");
    const itens = await db.select().from(s.osItem).where(eq(s.osItem.osId, r.os.id));
    expect(itens).toHaveLength(1);
    expect(itens[0]).toMatchObject({ materialId: comSaldo, quantidade: "3.000", visitaId: r.visita!.id, situacao: "previsto" });
    const rs = await reservasDaVisita(r.visita!.id);
    expect(rs.map((x) => x.quantidade)).toEqual(["3.000"]);
    expect(r.os.situacaoMaterial).toBe("disponivel");
    expect(r.os.competenciasExigidas).toEqual(["split"]);
    expect(r.os.tipoServicoId).toBe(tipoId);
    expect(r.os.etapa).toBe("pronta_para_atendimento");
  });

  it("AC-005: sem data/técnico → visita não agendada, só previsto, na fila Sem técnico", async () => {
    const r = await tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({}, false)));
    expect(r.visita!.situacao).toBe("nao_agendada");
    expect(await reservasDaVisita(r.visita!.id)).toHaveLength(0);
    expect(r.os.situacaoMaterial).toBe("nao_avaliado");
    const fila = await visitasSemAgenda(db, c.ctx.gestor);
    expect(fila.map((x) => x.id)).toContain(r.visita!.id);
  });

  it("AC-005: sem agenda.gerenciar → só a OS, com o kit previsto na OS", async () => {
    const r = await tx((t) => criarOSCompleta(t, semPerm(c.ctx.gestor, "agenda.gerenciar"), dados({}, false)));
    expect(r.visita).toBeNull();
    const itens = await db.select().from(s.osItem).where(eq(s.osItem.osId, r.os.id));
    expect(itens[0].visitaId).toBeNull();
    expect(await db.select().from(s.visita).where(eq(s.visita.osId, r.os.id))).toHaveLength(0);
  });

  it("AC-006: item sem saldo → reserva o que há, OS aguardando material + pendência, e salva mesmo assim", async () => {
    const r = await tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({ kit: [{ materialId: comSaldo, quantidade: "2" }, { materialId: semSaldo, quantidade: "1" }] })));
    expect(r.faltas.map((f) => f.materialId)).toEqual([semSaldo]);
    expect(r.os.situacaoMaterial).toBe("pendente");
    expect(r.os.etapa).toBe("aguardando_material");
    const [p] = await db.select().from(s.pendencia).where(and(eq(s.pendencia.chave, `kit:${r.visita!.id}`), eq(s.pendencia.situacao, "aberta")));
    expect(p.tipo).toBe("material_necessario");
    expect((await reservasDaVisita(r.visita!.id)).map((x) => x.materialId)).toEqual([comSaldo]);
  });

  it("AC-006/009: sem material.movimentar agenda, mas não reserva", async () => {
    const r = await tx((t) => criarOSCompleta(t, semPerm(c.ctx.gestor, "material.movimentar"), dados()));
    expect(r.visita!.situacao).toBe("agendada");
    expect(await reservasDaVisita(r.visita!.id)).toHaveLength(0);
  });

  it("AC-007: conflito de agenda desfaz tudo (sem OS, visita, reserva ou número consumido)", async () => {
    const d1 = dados(); const d2 = { ...dados(), agenda: d1.agenda };
    const antesN = await contador();
    const antesOS = (await db.select().from(s.ordemServico).where(eq(s.ordemServico.empresaId, c.empresaId))).length;
    const rs = await Promise.allSettled([tx((t) => criarOSCompleta(t, c.ctx.gestor, d1)), tx((t) => criarOSCompleta(t, c.ctx.gestor, d2))]);
    const ok = rs.filter((x) => x.status === "fulfilled"); const falhou = rs.filter((x) => x.status === "rejected") as PromiseRejectedResult[];
    expect(ok).toHaveLength(1); expect(falhou).toHaveLength(1);
    expect(falhou[0].reason).toBeInstanceOf(ErroNegocio);
    expect((falhou[0].reason as ErroNegocio).campo).toBe("equipe");
    expect(await contador()).toBe(antesN + 1);
    expect((await db.select().from(s.ordemServico).where(eq(s.ordemServico.empresaId, c.empresaId))).length).toBe(antesOS + 1);
    const orfas = await db.select().from(s.materialReserva).where(and(eq(s.materialReserva.empresaId, c.empresaId), eq(s.materialReserva.situacao, "ativa")));
    expect(orfas.every((r) => r.visitaId)).toBe(true);
  });

  it("AC-008: a mesma chave em sequência e em paralelo cria uma única OS", async () => {
    const d = dados({}, false);
    const a = await tx((t) => criarOSCompleta(t, c.ctx.gestor, d));
    const b = await tx((t) => criarOSCompleta(t, c.ctx.gestor, d));
    expect(b.repetido).toBe(true); expect(b.os.id).toBe(a.os.id);
    const d2 = dados({}, false);
    const [x, y] = await Promise.all([tx((t) => criarOSCompleta(t, c.ctx.gestor, d2)), tx((t) => criarOSCompleta(t, c.ctx.gestor, d2))]);
    expect(x.os.id).toBe(y.os.id);
    expect([x.repetido, y.repetido].sort()).toEqual([false, true]);
  });

  it("AC-009: seção de agenda forjada sem permissão é recusada e nada é gravado", async () => {
    const antes = (await db.select().from(s.ordemServico).where(eq(s.ordemServico.empresaId, c.empresaId))).length;
    await expect(tx((t) => criarOSCompleta(t, semPerm(c.ctx.gestor, "agenda.gerenciar"), dados()))).rejects.toBeInstanceOf(ErroAcesso);
    await expect(tx((t) => criarOSCompleta(t, c.ctx.aut, dados()))).rejects.toBeInstanceOf(ErroAcesso);
    expect((await db.select().from(s.ordemServico).where(eq(s.ordemServico.empresaId, c.empresaId))).length).toBe(antes);
  });

  it("AC-011: editar o kit do tipo depois não altera a OS já criada; tipo inativo é recusado", async () => {
    const r = await tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({}, false)));
    const atual = await obterTipoServico(db, c.ctx.gestor, tipoId);
    await tx((t) => salvarTipoServico(t, c.ctx.gestor, tipoId, { nome: "Preventiva split", competencias: ["split"], qtdProfissionais: 1, duracaoMin: 120, kit: [{ materialId: comSaldo, quantidade: "9" }], versao: atual.versao }));
    const itens = await db.select().from(s.osItem).where(eq(s.osItem.osId, r.os.id));
    expect(itens.map((i) => i.quantidade)).toEqual(["3.000"]);
    const a2 = await obterTipoServico(db, c.ctx.gestor, tipoId);
    await tx((t) => salvarTipoServico(t, c.ctx.gestor, tipoId, { nome: "Preventiva split", competencias: ["split"], qtdProfissionais: 1, duracaoMin: 120, kit: [], ativo: false, versao: a2.versao }));
    await expect(tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({}, false)))).rejects.toBeInstanceOf(ErroNegocio);
    const a3 = await obterTipoServico(db, c.ctx.gestor, tipoId);
    await tx((t) => salvarTipoServico(t, c.ctx.gestor, tipoId, { nome: "Preventiva split", competencias: ["split"], qtdProfissionais: 1, duracaoMin: 120, kit: [{ materialId: comSaldo, quantidade: "3" }], ativo: true, versao: a3.versao }));
  });

  it("recusa competência fora da lista e kit inválido", async () => {
    await expect(tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({ os: { ...dados().os, competencias: ["vrf"] } })))).rejects.toBeInstanceOf(ErroNegocio);
    await expect(tx((t) => criarOSCompleta(t, c.ctx.gestor, dados({ kit: [{ materialId: semSaldo, quantidade: "1,5" }] })))).rejects.toBeInstanceOf(ErroNegocio);
  });

  it("AC-002: o serviço responde em menos de 1 s no banco de teste", async () => {
    const t0 = performance.now();
    await tx((t) => criarOSCompleta(t, c.ctx.gestor, dados()));
    expect(performance.now() - t0).toBeLessThan(1000);
  });
});
