/** Design PR 8 (D1): "a caminho" é campo novo; a situação da visita continua agendada até o check-in. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { marcarACaminho } from "@/server/services/execucao";
import { situacaoVisitaStatus } from "@/components/campo";
import { proximaEtapaVisita } from "@/lib/tecnico";

let c: Awaited<ReturnType<typeof cenario>>; let n = 0;
async function visita(prof = "aut" as const) {
  const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "AC", equipamentos: [c.eq1.id], itens: [] }));
  const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
  const [i, f] = amanha(80 + n++ * 3);
  await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof[prof]] }, null));
  return v.id;
}
beforeAll(async () => { c = await cenario(); });
afterAll(async () => { await pool.end(); });

describe("marcarACaminho", () => {
  it("registra o horário do servidor e mantém a visita agendada; repetir não muda o horário", async () => {
    const vid = await visita();
    const r1 = await tx((t) => marcarACaminho(t, c.ctx.aut, vid));
    const r2 = await tx((t) => marcarACaminho(t, c.ctx.aut, vid));
    expect(r2.repetido).toBe(true);
    expect(r2.aCaminhoEm.getTime()).toBe(r1.aCaminhoEm.getTime());
    const [v] = await db.select().from(s.visita).where(eq(s.visita.id, vid));
    expect(v.situacao).toBe("agendada");
    const aud = await db.select().from(s.auditoria).where(eq(s.auditoria.entidadeId, vid));
    expect(aud.some((a) => a.acao === "visita.a_caminho")).toBe(true);
  });
  it("só o responsável marca", async () => {
    const vid = await visita();
    await expect(tx((t) => marcarACaminho(t, c.ctx.aut2, vid))).rejects.toThrow();
  });
});

describe("tela", () => {
  it("selo 'A caminho' quando agendada com a_caminho_em", () => {
    expect(situacaoVisitaStatus("agendada", null, { aCaminho: true })).toEqual({ st: "a-caminho", rotulo: "A caminho" });
  });
  it("etapas: a caminho → iniciar atendimento", () => {
    const base = { situacao: "agendada", podeConduzir: true, precisaChecklist: false, souEquipe: true, chegadaEm: null, saidaEm: null, fichasCompletas: false, temFoto: false };
    expect(proximaEtapaVisita({ ...base, aCaminho: false })?.codigo).toBe("a_caminho");
    expect(proximaEtapaVisita({ ...base, aCaminho: true })?.codigo).toBe("checkin");
    expect(proximaEtapaVisita({ ...base, precisaChecklist: true, aCaminho: false })?.codigo).toBe("checklist");
  });
});
