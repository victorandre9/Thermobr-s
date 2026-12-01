/**
 * Design — PR 2: técnico "Hoje" + 1 botão por etapa.
 * Regras puras (sem banco): próxima etapa da visita, organização do dia, Ligar e Rota.
 */
import { describe, expect, it } from "vitest";
import { proximaEtapaVisita, organizarDia, linkTelefone, linksRota, type EstadoEtapa } from "@/lib/tecnico";

const base: EstadoEtapa = { situacao: "agendada", podeConduzir: true, precisaChecklist: false, souEquipe: true, chegadaEm: null, saidaEm: null, fichasCompletas: false, temFoto: false };

describe("proximaEtapaVisita", () => {
  it.each<[string, Partial<EstadoEtapa>, string | null, string | null]>([
    ["responsável, falta checklist do veículo", { precisaChecklist: true }, "checklist", "/checklist-hoje"],
    ["responsável, pronto para iniciar", {}, "checkin", null],
    ["ajudante sem chegada", { podeConduzir: false }, "chegada", "#participacao"],
    ["ajudante já chegou (agendada)", { podeConduzir: false, chegadaEm: new Date() }, null, null],
    ["em atendimento, ficha incompleta", { situacao: "em_atendimento" }, "ficha", "#ficha"],
    ["em atendimento, ficha ok sem foto", { situacao: "em_atendimento", fichasCompletas: true }, "foto", "#fotos"],
    ["em atendimento, foto ok e material do kit pendente", { situacao: "em_atendimento", fichasCompletas: true, temFoto: true, materialPendente: true }, "material", "#material"],
    ["em atendimento, tudo pronto", { situacao: "em_atendimento", fichasCompletas: true, temFoto: true }, "encerrar", "#encerrar"],
    ["ajudante em atendimento já chegou", { situacao: "em_atendimento", podeConduzir: false, chegadaEm: new Date() }, "saida", "#participacao"],
    ["ajudante em atendimento já saiu", { situacao: "em_atendimento", podeConduzir: false, chegadaEm: new Date(), saidaEm: new Date() }, null, null],
    ["finalizada", { situacao: "finalizada" }, null, null],
    ["cancelada", { situacao: "cancelada" }, null, null],
    ["não agendada (escritório decide)", { situacao: "nao_agendada" }, null, null],
    ["quem não é da equipe nem conduz", { podeConduzir: false, souEquipe: false }, null, null],
  ])("%s", (_n, mud, codigo, href) => {
    const e = proximaEtapaVisita({ ...base, ...mud });
    expect(e?.codigo ?? null).toBe(codigo);
    if (e) { expect(e.href ?? null).toBe(href); expect(e.rotulo.length).toBeGreaterThan(3); }
  });
  it("checklist só bloqueia quem conduz", () => {
    expect(proximaEtapaVisita({ ...base, podeConduzir: false, precisaChecklist: true })?.codigo).toBe("chegada");
  });
});

describe("organizarDia", () => {
  const v = (id: string, situacao: string, h: number) => ({ id, situacao, inicio: new Date(Date.UTC(2026, 11, 1, h)) });
  it("Agora = primeira pendente; Depois = demais; Concluídas à parte; progresso", () => {
    const d = organizarDia([v("c", "finalizada", 11), v("a", "agendada", 13), v("b", "agendada", 16)], []);
    expect(d.agora?.id).toBe("a");
    expect(d.depois.map((x) => x.id)).toEqual(["b"]);
    expect(d.concluidas.map((x) => x.id)).toEqual(["c"]);
    expect(d).toMatchObject({ total: 3, feitas: 1 });
  });
  it("visita em atendimento vira Agora, mesmo de outro dia", () => {
    const d = organizarDia([v("a", "agendada", 13)], [v("x", "em_atendimento", 8)]);
    expect(d.agora?.id).toBe("x");
    expect(d.depois.map((x) => x.id)).toEqual(["a"]);
  });
  it("não repete a visita em atendimento que também é de hoje", () => {
    const d = organizarDia([v("x", "em_atendimento", 8), v("a", "agendada", 13)], [v("x", "em_atendimento", 8)]);
    expect(d.agora?.id).toBe("x");
    expect(d.depois.map((x) => x.id)).toEqual(["a"]);
    expect(d.total).toBe(2);
  });
  it("dia vazio", () => {
    expect(organizarDia([], [])).toMatchObject({ agora: null, depois: [], concluidas: [], total: 0, feitas: 0 });
  });
  it("finalizada com resultado parcial conta como feita (já saiu do local)", () => {
    expect(organizarDia([v("p", "finalizada", 9)], []).feitas).toBe(1);
  });
});

describe("Ligar e Rota", () => {
  it("telefone vira tel: só com dígitos; DDI 55 quando vem com DDD", () => {
    expect(linkTelefone("(11) 98765-4321")).toBe("tel:+5511987654321");
    expect(linkTelefone("+55 11 3333-4444")).toBe("tel:+551133334444");
    expect(linkTelefone("3333-4444")).toBe("tel:33334444");
    expect(linkTelefone(null)).toBeNull();
    expect(linkTelefone("sem")).toBeNull();
  });
  it("Android: geo: abre a escolha de app (Waze aparece se instalado)", () => {
    const r = linksRota("Rua A, 10, Centro, Campinas", "android");
    expect(r?.principal).toBe("geo:0,0?q=Rua%20A%2C%2010%2C%20Centro%2C%20Campinas");
    expect(r?.waze).toBeUndefined();
  });
  it("iPhone: Apple Maps + link do Waze", () => {
    const r = linksRota("Rua A, 10", "ios");
    expect(r?.principal).toBe("https://maps.apple.com/?q=Rua%20A%2C%2010");
    expect(r?.waze).toBe("https://waze.com/ul?q=Rua%20A%2C%2010&navigate=yes");
  });
  it("computador: Google Maps + Waze", () => {
    const r = linksRota("Rua A", "outro");
    expect(r?.principal).toBe("https://www.google.com/maps/search/?api=1&query=Rua%20A");
    expect(r?.waze).toContain("waze.com");
  });
  it("sem endereço não há rota", () => {
    expect(linksRota("", "android")).toBeNull();
    expect(linksRota(null, "ios")).toBeNull();
  });
});

describe("cabeçalho e endereço", () => {
  it("título do dia", async () => {
    const { tituloHoje } = await import("@/lib/tecnico");
    expect(tituloHoje("2026-12-01")).toBe("Hoje, ter 1 dez");
    expect(tituloHoje("2027-03-07")).toBe("Hoje, dom 7 mar");
  });
  it("endereço numa linha, sem buracos", async () => {
    const { enderecoLinha } = await import("@/lib/tecnico");
    expect(enderecoLinha({ logradouro: "Rua A", numero: "10", bairro: "Centro", cidade: "Campinas" })).toBe("Rua A, 10 · Centro · Campinas");
    expect(enderecoLinha({ bairro: "Centro" })).toBe("Centro");
    expect(enderecoLinha({})).toBe("");
  });
});
