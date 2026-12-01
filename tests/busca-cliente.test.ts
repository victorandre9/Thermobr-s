/** Design PR 4: Nova OS — busca de cliente (nome, telefone, documento, endereço) e histórico dos equipamentos. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/server/db/schema";
import { db, pool, cenario } from "./helpers";
import { buscarClientes, historicoEquipamentos } from "@/server/services/busca-cliente";

let c: Awaited<ReturnType<typeof cenario>>; let cliId: string; let eqId: string;
beforeAll(async () => {
  c = await cenario();
  const [cli] = await db.insert(s.cliente).values({ empresaId: c.empresaId, nome: "Padaria São João", documento: "12.345.678/0001-90", telefone: "(19) 3232-1010" }).returning();
  cliId = cli.id;
  await db.insert(s.clienteContato).values({ clienteId: cli.id, nome: "Marta", telefone: "(19) 99876-5432" });
  const [loc] = await db.insert(s.clienteLocal).values({ clienteId: cli.id, nome: "Loja", logradouro: "Rua das Acácias", numero: "45", bairro: "Cambuí", cidade: "Campinas" }).returning();
  const [e] = await db.insert(s.equipamento).values({ clienteId: cli.id, localId: loc.id, identificacao: "Split salão", tipo: "split" }).returning();
  eqId = e.id;
  const [os] = await db.insert(s.ordemServico).values({ empresaId: c.empresaId, clienteId: cli.id, localId: loc.id, numero: 99001, descricao: "Preventiva", origem: "avulso", abertaPor: c.ctx.gestor.usuarioId }).returning();
  const [v] = await db.insert(s.visita).values({ empresaId: c.empresaId, osId: os.id, sequencia: 1, situacao: "finalizada", resultado: "concluida", checkoutEm: new Date("2026-10-05T15:00:00Z") }).returning();
  await db.insert(s.visitaExecucao).values({ visitaId: v.id, equipamentoId: e.id, servicoRealizado: "Limpeza e carga de gás", testeFuncionamento: "ok", resultado: "concluido" });
});
afterAll(async () => { await pool.end(); });

describe("buscarClientes", () => {
  it.each([["nome sem acento", "sao joao"], ["parte do nome", "padaria"], ["documento só dígitos", "12345678"], ["telefone do cliente", "3232"], ["telefone do contato", "998765"], ["bairro", "cambui"], ["rua", "acacias"]])("acha por %s", async (_n, q) => {
    const r = await buscarClientes(db, c.ctx.gestor, q);
    expect(r.map((x) => x.id)).toContain(cliId);
  });
  it("mostra um detalhe para confirmar (telefone · bairro)", async () => {
    const [r] = (await buscarClientes(db, c.ctx.gestor, "padaria")).filter((x) => x.id === cliId);
    expect(r.detalhe).toContain("Cambuí");
    expect(r.detalhe).toContain("(19) 3232-1010");
  });
  it("menos de 2 letras não busca", async () => {
    expect(await buscarClientes(db, c.ctx.gestor, "p")).toEqual([]);
  });
  it("técnico não busca clientes", async () => {
    await expect(buscarClientes(db, c.ctx.aut, "padaria")).rejects.toThrow();
  });
});

describe("historicoEquipamentos", () => {
  it("últimos serviços por equipamento, com data e resultado", async () => {
    const h = await historicoEquipamentos(db, c.ctx.gestor, cliId);
    const it = h.find((x) => x.equipamentoId === eqId)!;
    expect(it.servicos[0]).toMatchObject({ servico: "Limpeza e carga de gás", resultado: "concluido" });
    expect(it.servicos[0].quando).toBeInstanceOf(Date);
  });
  it("cliente de outra empresa / sem permissão: erro", async () => {
    await expect(historicoEquipamentos(db, c.ctx.aut, cliId)).rejects.toThrow();
  });
});

describe("resumoPorque", () => {
  it("impedimento primeiro; senão até 2 motivos com +N", async () => {
    const { resumoPorque } = await import("@/lib/resumo-recomendacao");
    expect(resumoPorque({ elegivel: false, impedimentos: ["Agenda ocupada", "Sem competência"], motivos: ["x"] })).toBe("Agenda ocupada (+1)");
    expect(resumoPorque({ elegivel: true, impedimentos: [], motivos: ["Tem split", "Atende o bairro", "Menos carga"] })).toBe("Tem split · Atende o bairro · +1");
    expect(resumoPorque({ elegivel: true, impedimentos: [], motivos: [] })).toBe("Sem critérios a destacar");
  });
});
