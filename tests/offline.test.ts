/** Design PR 12 (D2): sem internet — fila no celular, hora do aparelho + hora do servidor, auditado. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { db, pool, cenario, tx, amanha } from "./helpers";
import { criarOS } from "@/server/services/os";
import { criarVisita, agendarVisita } from "@/server/services/agenda";
import { registrarSemInternet } from "@/server/services/offline";
import { criarFila, horaAparelhoAceitavel, origemPermitida, type Armazem } from "@/lib/fila-offline";

const memoria = (falhar = false): Armazem => { let v: string | null = null; return { ler: () => v, gravar: (x) => { if (falhar) return false; v = x; return true; } }; };

describe("fila no celular (regra pura)", () => {
  it("guarda, não duplica a mesma ação da mesma visita e remove depois do envio", () => {
    const f = criarFila(memoria());
    f.adicionar({ tipo: "a_caminho", visitaId: "v1", horaAparelho: "2026-12-01T11:00:00.000Z", dono: "u1" });
    f.adicionar({ tipo: "a_caminho", visitaId: "v1", horaAparelho: "2026-12-01T11:05:00.000Z", dono: "u1" });
    f.adicionar({ tipo: "checkin", visitaId: "v1", horaAparelho: "2026-12-01T11:30:00.000Z", dono: "u1" });
    expect(f.listar().map((i) => i.tipo)).toEqual(["a_caminho", "checkin"]);
    expect(f.listar()[0].horaAparelho).toBe("2026-12-01T11:00:00.000Z"); // vale o primeiro toque
    f.remover(f.listar()[0].id);
    expect(f.listar()).toHaveLength(1);
  });
  it("armazenamento corrompido: lista vazia, mas não sobrescreve (adicionar recusa)", () => {
    const a = memoria(); a.gravar("{lixo");
    const f = criarFila(a);
    expect(f.listar()).toEqual([]);
    expect(f.adicionar({ tipo: "checkin", visitaId: "v9", horaAparelho: "2026-12-01T11:00:00.000Z", dono: "u1" })).toBe(false);
    expect(a.ler()).toBe("{lixo");
  });
  it("aparelho que não guarda: adicionar devolve false (a tela avisa)", () => {
    expect(criarFila(memoria(true)).adicionar({ tipo: "checkin", visitaId: "v1", horaAparelho: "2026-12-01T11:00:00.000Z", dono: "u1" })).toBe(false);
  });
  it("cada usuário só vê e envia os próprios registros; recusa fica guardada com o motivo", () => {
    const f = criarFila(memoria());
    f.adicionar({ tipo: "checkin", visitaId: "v1", horaAparelho: "2026-12-01T11:00:00.000Z", dono: "tecA" });
    f.adicionar({ tipo: "checkin", visitaId: "v2", horaAparelho: "2026-12-01T11:00:00.000Z", dono: "tecB" });
    expect(f.doDono("tecB").map((i) => i.visitaId)).toEqual(["v2"]);
    const id = f.doDono("tecA")[0].id;
    f.marcarErro(id, "Faça o checklist do veículo");
    expect(f.doDono("tecA")[0].erro).toBe("Faça o checklist do veículo");
    f.limparErro(id);
    expect(f.doDono("tecA")[0].erro).toBeUndefined();
    expect(f.tem("tecA", "checkin", "v1")).toBe(true);
  });
  it("hora do aparelho aceitável: até 48 h antes e no máximo 5 min no futuro", () => {
    const agora = new Date("2026-12-01T12:00:00Z");
    expect(horaAparelhoAceitavel(new Date("2026-12-01T11:00:00Z"), agora)).toBe(true);
    expect(horaAparelhoAceitavel(new Date("2026-12-01T12:04:00Z"), agora)).toBe(true);
    expect(horaAparelhoAceitavel(new Date("2026-12-01T12:10:00Z"), agora)).toBe(false);
    expect(horaAparelhoAceitavel(new Date("2026-11-28T12:00:00Z"), agora)).toBe(false);
    expect(horaAparelhoAceitavel(new Date("x"), agora)).toBe(false);
  });
  it("envio só da mesma origem (proteção do POST com cookie)", () => {
    expect(origemPermitida("https://app.exemplo.com", "app.exemplo.com")).toBe(true);
    expect(origemPermitida("https://mal.com", "app.exemplo.com")).toBe(false);
    expect(origemPermitida(null, "app.exemplo.com")).toBe(false);
  });
});

describe("registrarSemInternet (serviço)", () => {
  let c: Awaited<ReturnType<typeof cenario>>; let n = 0;
  const visita = async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, localId: c.local.id, descricao: "OFF", equipamentos: [c.eq1.id], itens: [] }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    const [i, f] = amanha(130 + n++ * 3);
    await tx((t) => agendarVisita(t, c.ctx.gestor, v.id, i, f, { profissionalIds: [c.prof.aut] }, null));
    return v.id;
  };
  beforeAll(async () => { c = await cenario(); });
  afterAll(async () => { await pool.end(); });

  it("guarda a hora do celular e a do servidor, marca e audita; reenviar não muda", async () => {
    const vid = await visita();
    const hora = new Date(Date.now() - 20 * 60000);
    const r = await tx((t) => registrarSemInternet(t, c.ctx.aut, { tipo: "a_caminho", visitaId: vid, horaAparelho: hora }));
    expect(r.repetido).toBe(false);
    await tx((t) => registrarSemInternet(t, c.ctx.aut, { tipo: "a_caminho", visitaId: vid, horaAparelho: new Date() }));
    const [v] = await db.select().from(s.visita).where(eq(s.visita.id, vid));
    expect(v.aCaminhoAparelhoEm!.getTime()).toBe(hora.getTime());
    expect(v.aCaminhoEm!.getTime()).toBeGreaterThan(hora.getTime()); // servidor recebeu depois
    const aud = await db.select().from(s.auditoria).where(eq(s.auditoria.entidadeId, vid));
    expect(aud.some((a) => a.acao === "visita.registro_sem_internet")).toBe(true);
  });
  it("check-in sem internet usa as mesmas regras do check-in normal", async () => {
    const vid = await visita();
    await tx((t) => registrarSemInternet(t, c.ctx.aut, { tipo: "checkin", visitaId: vid, horaAparelho: new Date(Date.now() - 60000) }));
    const [v] = await db.select().from(s.visita).where(eq(s.visita.id, vid));
    expect(v.situacao).toBe("em_atendimento");
    expect(v.checkinAparelhoEm).not.toBeNull();
  });
  it("hora do celular fora do aceitável é recusada; quem não é responsável também", async () => {
    const vid = await visita();
    await expect(tx((t) => registrarSemInternet(t, c.ctx.aut, { tipo: "a_caminho", visitaId: vid, horaAparelho: new Date(Date.now() + 3600_000) }))).rejects.toThrow(/hora/i);
    await expect(tx((t) => registrarSemInternet(t, c.ctx.aut2, { tipo: "a_caminho", visitaId: vid, horaAparelho: new Date() }))).rejects.toThrow();
  });
});
