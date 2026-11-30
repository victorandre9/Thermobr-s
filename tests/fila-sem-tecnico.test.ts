/** PR-6 — Fila "Sem técnico". */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { db, pool, cenario, tx } from "./helpers";
import { ErroAcesso } from "@/server/erros";
import { criarOS, cancelarOS } from "@/server/services/os";
import { criarVisita, visitasSemAgenda } from "@/server/services/agenda";

type C = Awaited<ReturnType<typeof cenario>>;
let c: C; let outra: C;
beforeAll(async () => { c = await cenario(); outra = await cenario(); });
afterAll(async () => { await pool.end(); });

describe("Fila Sem técnico", () => {
  it("lista só visitas não agendadas da empresa, sem OS canceladas; técnico não vê", async () => {
    const os = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Fila" }));
    const v = await tx((t) => criarVisita(t, c.ctx.gestor, os.id, {}));
    const os2 = await tx((t) => criarOS(t, c.ctx.gestor, { origem: "avulso", clienteId: c.cli.id, descricao: "Cancelada" }));
    const v2 = await tx((t) => criarVisita(t, c.ctx.gestor, os2.id, {}));
    await tx((t) => cancelarOS(t, c.ctx.gestor, os2.id, "teste"));
    const ids = (await visitasSemAgenda(db, c.ctx.gestor)).map((x) => x.id);
    expect(ids).toContain(v.id);
    expect(ids).not.toContain(v2.id);
    expect((await visitasSemAgenda(db, outra.ctx.gestor)).map((x) => x.id)).not.toContain(v.id);
    await expect(visitasSemAgenda(db, c.ctx.aut)).rejects.toBeInstanceOf(ErroAcesso);
  });
});
