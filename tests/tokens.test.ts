/**
 * Design v2 — passo 1: tokens no tema (docs/design/DESIGN.md §2 e §7).
 * Garante por leitura dos arquivos (sem navegador):
 *  - texto de selo/aviso sobre o próprio fundo com contraste ≥ 4,5:1 (WCAG 1.4.3);
 *  - borda e anel de foco dos campos com contraste ≥ 3:1 contra o branco (WCAG 1.4.11);
 *  - componentes usam cores do tema, sem hex solto em classes (consistência).
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";

const raiz = path.resolve(__dirname, "..");
const css = readFileSync(path.join(raiz, "src/app/globals.css"), "utf8");
const tema: Record<string, string> = { white: "#FFFFFF", ...Object.fromEntries([...css.matchAll(/--color-([\w-]+):\s*(#[0-9A-Fa-f]{6})/g)].map((m) => [m[1], m[2]])) };

function luminancia(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contraste = (a: string, b: string) => { const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const cor = (nome: string) => { const v = tema[nome]; if (!v) throw new Error(`token --color-${nome} não existe no tema`); return v; };

/** Extrai as classes de texto/fundo de cada tom em ui.tsx (TONS) e resolve no tema. */
function tons() {
  const ui = readFileSync(path.join(raiz, "src/components/ui.tsx"), "utf8");
  const bloco = ui.slice(ui.indexOf("const TONS"), ui.indexOf("};", ui.indexOf("const TONS")));
  return [...bloco.matchAll(/(\w+):\s*"([^"]+)"/g)].map(([, tom, cls]) => ({
    tom, texto: cls.match(/\btext-([\w-]+)/)?.[1], fundo: cls.match(/\bbg-([\w-]+)/)?.[1],
  }));
}

describe("Tokens do tema", () => {
  it("texto do selo/aviso de cada tom tem contraste ≥ 4,5:1 sobre o próprio fundo", () => {
    expect(tons().length, "não encontrou os tons em ui.tsx (formato mudou?)").toBeGreaterThanOrEqual(4);
    const falhas = tons().filter((t) => t.texto && t.fundo && !t.texto.startsWith("[") && !t.fundo.startsWith("["))
      .map((t) => ({ ...t, razao: contraste(cor(t.texto!), cor(t.fundo!)) })).filter((t) => t.razao < 4.5)
      .map((t) => `${t.tom}: ${t.texto} sobre ${t.fundo} = ${t.razao.toFixed(2)}`);
    expect(falhas).toEqual([]);
  });

  it("texto secundário (muted) tem contraste ≥ 4,5:1 sobre o fundo da página", () => {
    expect(contraste(cor("muted"), cor("page"))).toBeGreaterThanOrEqual(4.5);
  });

  it("borda dos campos usa o token de controle, com contraste ≥ 3:1 contra o branco", () => {
    const regra = css.match(/\.input, \.select, \.textarea \{[^}]*\}/)?.[0] ?? "";
    expect(regra).toMatch(/border:\s*1px solid var\(--color-line-control\)/);
    expect(contraste(cor("line-control"), "#FFFFFF")).toBeGreaterThanOrEqual(3);
  });

  it("foco dos campos é visível: anel com cor do tema de contraste ≥ 3:1", () => {
    const regra = css.match(/\.input:focus[^{]*\{[^}]*\}/)?.[0] ?? "";
    const anel = regra.match(/box-shadow:[^;]*0 0 0 \d+px var\(--color-([\w-]+)\)/)?.[1];
    expect(anel, "o foco do campo precisa de um anel (box-shadow) com cor do tema").toBeTruthy();
    expect(contraste(cor(anel!), "#FFFFFF")).toBeGreaterThanOrEqual(3);
  });

  it("escala do técnico (campo) e alturas de toque existem no tema", () => {
    for (const t of ["--text-campo-sm", "--text-campo-md", "--text-campo-lg", "--text-campo-xl", "--spacing-toque", "--spacing-toque-campo", "--spacing-toque-acao"]) expect(css).toContain(t);
  });

  it("alvos de toque: 48px no app, 56px no técnico, 64px na ação principal", () => {
    const px = (n: string) => Number(css.match(new RegExp(`--spacing-${n}:\\s*(\\d+)px`))?.[1]);
    expect(px("toque")).toBeGreaterThanOrEqual(48);
    expect(px("toque-campo")).toBeGreaterThanOrEqual(56);
    expect(px("toque-acao")).toBeGreaterThanOrEqual(64);
  });

  it("botões têm altura mínima de toque (48px) em qualquer largura", () => {
    const regra = css.match(/\.btn \{[^}]*\}/)?.[0] ?? "";
    expect(regra).toMatch(/min-height:\s*var\(--spacing-toque\)/);
    expect(css, "nenhuma regra pode baixar o .btn para menos de 48px").not.toMatch(/\.btn \{\s*min-height:\s*(4[0-7]|[1-3]\d)px/);
    const sm = css.match(/\.btn-sm \{[^}]*\}/)?.[0] ?? "";
    expect(sm, "botão pequeno mantém área de toque de 48px (área estendida)").toMatch(/--alvo-extra/);
  });

  it("status do desenho (cor + ícone + texto): texto ≥ 4,5:1 no próprio fundo e no branco", () => {
    const falhas: string[] = [];
    for (const st of ["agendada", "a-caminho", "execucao", "concluida", "atrasada", "atencao", "cancelada"]) {
      const fg = cor(`st-${st}`), bg = cor(`st-${st}-bg`);
      if (contraste(fg, bg) < 4.5) falhas.push(`${st} no fundo: ${contraste(fg, bg).toFixed(2)}`);
      if (contraste(fg, "#FFFFFF") < 4.5) falhas.push(`${st} no branco: ${contraste(fg, "#FFFFFF").toFixed(2)}`);
    }
    expect(falhas).toEqual([]);
  });
});

describe("Componentes usam o tema", () => {
  const arquivos: string[] = [];
  const andar = (d: string) => { for (const f of readdirSync(d)) { const p = path.join(d, f); if (statSync(p).isDirectory()) andar(p); else if (p.endsWith(".tsx")) arquivos.push(p); } };
  andar(path.join(raiz, "src/components")); andar(path.join(raiz, "src/app/(app)"));
  it("nenhuma classe com cor hex solta (ex.: border-[#F2C4C4]) em componentes e telas", () => {
    const soltas = arquivos.flatMap((f) => [...readFileSync(f, "utf8").matchAll(/\b[\w:-]+-\[#[0-9A-Fa-f]{3,8}\]/g)].map((m) => `${path.relative(raiz, f)}: ${m[0]}`));
    expect(soltas).toEqual([]);
  });
});
