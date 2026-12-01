import { expect, test, devices } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar } from "./apoio";

const IPHONE = devices["iPhone 13"];
test.use({ viewport: { width: 390, height: 844 }, userAgent: IPHONE.userAgent, isMobile: true, hasTouch: true });

/** Design PR 2: "Hoje" do técnico no celular — Agora no topo, Ligar/Rota, alvos ≥ 48px, sem estouro, acessível. */
test("Hoje: próxima visita no topo, Ligar e Rota, toque ≥ 48px, sem violações graves", async ({ page }) => {
  await entrar(page, "autonomo.b@demo.polaros.local");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/^Hoje, \w{3} \d{1,2} \w{3}$/);
  const agora = page.locator("section[aria-labelledby=sec-agora]");
  await expect(agora.getByRole("link", { name: /Abrir visita|Continuar atendimento/ })).toBeVisible();
  await expect(agora.getByRole("link", { name: "Rota" })).toHaveAttribute("href", /^https:\/\/maps\.apple\.com\/\?q=/);
  await expect(agora.getByRole("link", { name: "Abrir no Waze" })).toHaveAttribute("href", /^https:\/\/waze\.com\/ul\?q=.+&navigate=yes$/);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  const pequenos = await page.locator("main a:visible, main button:visible, main summary:visible").evaluateAll((els) =>
    els.map((e) => ({ t: (e.textContent ?? "").trim().slice(0, 30), h: e.getBoundingClientRect().height })).filter((x) => x.h < 47.5));
  expect(pequenos).toEqual([]);
  const r = await new AxeBuilder({ page: page as never }).include("main").analyze();
  expect(r.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
});

test("Visita: um botão por etapa — deslocamento, cheguei e ficha", async ({ page }) => {
  await entrar(page, "autonomo.b@demo.polaros.local");
  await page.locator("section[aria-labelledby=sec-agora]").getByRole("link", { name: "Abrir visita" }).click();
  await page.waitForURL(/\/visitas\/[0-9a-f-]{36}/);
  const barra = page.getByRole("group", { name: "Próxima etapa da visita" });
  await expect(barra).toBeVisible();
  const deslocar = barra.getByRole("button", { name: "Iniciar deslocamento" });
  await expect(deslocar).toBeVisible();
  await deslocar.click();
  await expect(page.getByText("A caminho", { exact: true }).first()).toBeVisible(); // selo do status
  const iniciar = barra.getByRole("button", { name: "Cheguei — iniciar atendimento" });
  await expect(iniciar).toBeVisible();
  expect((await iniciar.boundingBox())!.height).toBeGreaterThanOrEqual(63.5);
  await iniciar.click();
  await expect(barra.getByRole("link", { name: "Preencher ficha" })).toBeVisible();
  await barra.getByRole("link", { name: "Preencher ficha" }).click();
  await expect(page).toHaveURL(/#ficha$/);
  // a barra não fica escondida atrás do menu rápido
  const b = (await barra.boundingBox())!, menu = (await page.getByRole("navigation", { name: "Navegação rápida" }).boundingBox())!;
  expect(b.y + b.height).toBeLessThanOrEqual(menu.y + 1);
});

test("Material: − / + e um envio só, informado para conferência", async ({ page }) => {
  await entrar(page, "autonomo.b@demo.polaros.local");
  await page.locator("section[aria-labelledby=sec-agora]").getByRole("link", { name: /^(Continuar atendimento|Abrir visita)$/ }).click();
  await page.waitForURL(/\/visitas\/[0-9a-f-]{36}/);
  const card = page.locator("#material");
  await expect(card).toBeVisible();
  const mais = card.getByRole("button", { name: /^Aumentar / }).first();
  expect((await mais.boundingBox())!.height).toBeGreaterThanOrEqual(55.5);
  await mais.click();
  await expect(card.locator("output").first()).not.toHaveText(/^0( |$)/);
  await card.getByRole("button", { name: "Informar material usado" }).click();
  await expect(page.getByText(/material\(is\) informado\(s\)\. Aguarda conferência/)).toBeVisible();
});
