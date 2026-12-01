/**
 * Design — PR 1: componentes de campo.
 *  - SeloStatus: cor + ícone + texto (nunca só cor), um por status do desenho (agendada, a caminho, execução,
 *    concluída, atrasada, atenção, cancelada).
 *  - situacaoVisitaStatus: regra única que traduz situação/resultado da visita no status visual.
 *  - BotaoCampo (56px / ação principal 64px) e BarraAcao (barra do polegar).
 */
import { describe, expect, it } from "vitest";
import { createElement as h } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import path from "node:path";
import { SeloStatus, BotaoCampo, BarraAcao, STATUS_VISUAIS, situacaoVisitaStatus } from "@/components/campo";
import { SituacaoVisita } from "@/components/status";

describe("SeloStatus", () => {
  it("cada status tem ícone (svg), texto e classes do próprio token", () => {
    for (const st of STATUS_VISUAIS) {
      const html = renderToStaticMarkup(h(SeloStatus, { st, children: "Texto" }));
      expect(html, st).toContain("<svg");
      expect(html, st).toContain('aria-hidden="true"');
      expect(html, st).toContain("Texto");
      expect(html, st).toContain(`text-st-${st}`);
      expect(html, st).toContain(`bg-st-${st}-bg`);
    }
  });
  it("lista os 7 status do desenho", () => {
    expect([...STATUS_VISUAIS].sort()).toEqual(["a-caminho", "agendada", "atencao", "atrasada", "cancelada", "concluida", "execucao"]);
  });
});

describe("situacaoVisitaStatus", () => {
  const agora = new Date("2026-12-01T15:00:00Z");
  it.each([
    ["nao_agendada", null, "atencao", "Não agendada"],
    ["agendada", null, "agendada", "Agendada"],
    ["em_atendimento", null, "execucao", "Em atendimento"],
    ["finalizada", "concluida", "concluida", "Concluída"],
    ["finalizada", "parcial", "atencao", "Parcialmente concluída"],
    ["finalizada", "nao_realizada", "atrasada", "Não realizada"],
    ["cancelada", null, "cancelada", "Cancelada"],
  ])("%s/%s → %s", (s, r, st, rotulo) => {
    expect(situacaoVisitaStatus(s, r)).toEqual({ st, rotulo });
  });
  it("agendada com início já passado e sem check-in fica atrasada", () => {
    expect(situacaoVisitaStatus("agendada", null, { inicio: new Date("2026-12-01T14:00:00Z"), agora })).toEqual({ st: "atrasada", rotulo: "Atrasada" });
    expect(situacaoVisitaStatus("agendada", null, { inicio: new Date("2026-12-01T16:00:00Z"), agora })).toEqual({ st: "agendada", rotulo: "Agendada" });
  });
  it("SituacaoVisita (usada nas telas) desenha o mesmo selo", () => {
    const html = renderToStaticMarkup(h(SituacaoVisita, { s: "em_atendimento" }));
    expect(html).toContain("text-st-execucao");
    expect(html).toContain("Em atendimento");
    expect(html).toContain("<svg");
  });
});

describe("BotaoCampo e BarraAcao", () => {
  it("CSS do botão de campo: 56px/17px, principal 64px/20px, declarado depois de .btn (que não está em camada)", () => {
    const css = readFileSync(path.resolve(__dirname, "../src/app/globals.css"), "utf8");
    const campo = css.match(/\.btn-campo \{[^}]*\}/)?.[0] ?? "";
    const principal = css.match(/\.btn-campo-principal \{[^}]*\}/)?.[0] ?? "";
    expect(campo).toMatch(/min-height:\s*var\(--spacing-toque-campo\)/);
    expect(campo).toMatch(/font-size:\s*var\(--text-campo-md\)/);
    expect(campo).toMatch(/width:\s*100%/);
    expect(principal).toMatch(/min-height:\s*var\(--spacing-toque-acao\)/);
    expect(principal).toMatch(/font-size:\s*var\(--text-campo-lg\)/);
    expect(css.indexOf(".btn-campo {")).toBeGreaterThan(css.indexOf(".btn-lg {"));
  });
  it("botão de campo tem 56px; ação principal 64px; largura total", () => {
    const normal = renderToStaticMarkup(h(BotaoCampo, { children: "Ligar" }));
    expect(normal).toMatch(/^<button/);
    expect(normal).toContain('type="button"');
    expect(normal).toContain("btn-campo");
    expect(normal).not.toContain("btn-campo-principal");
    const principal = renderToStaticMarkup(h(BotaoCampo, { principal: true, type: "submit", children: "Iniciar deslocamento" }));
    expect(principal).toContain("btn-campo-principal");
    expect(principal).toContain('type="submit"');

  });
  it("com href vira link (mesmo visual)", () => {
    const html = renderToStaticMarkup(h(BotaoCampo, { href: "tel:+5511999999999", children: "Ligar" }));
    expect(html).toMatch(/^<a/);
    expect(html).toContain('href="tel:+5511999999999"');
    expect(html).toContain("btn-campo");
  });
  it("barra de ação fica presa embaixo, respeita a área segura e tem rótulo", () => {
    const html = renderToStaticMarkup(h(BarraAcao, { rotulo: "Ações da visita", children: h(BotaoCampo, { principal: true, children: "Concluir" }) }));
    expect(html).toContain('aria-label="Ações da visita"');
    expect(html).toContain("barra-acao");
  });
});

describe("BarraAcao no celular do técnico", () => {
  it("fica acima do menu rápido fixo (não é coberta por ele)", () => {
    const css = readFileSync(path.resolve(__dirname, "../src/app/globals.css"), "utf8");
    expect(css).toMatch(/:root:has\(\[data-menu-inferior\]\) \.barra-acao \{[^}]*bottom:\s*calc\([^;]*\d+px\)/);
    const shell = readFileSync(path.resolve(__dirname, "../src/components/shell.tsx"), "utf8");
    expect(shell).toMatch(/aria-label="Navegação rápida" data-menu-inferior/);
  });
});
