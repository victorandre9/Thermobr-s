import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { entrar } from "./apoio";

for (const largura of [390, 1280]) {
  test(`Painel do dia em ${largura}px: atrasadas, linha do tempo, sem estouro, acessível`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: 900 });
    await entrar(page, "gestor@demo.polaros.local");
    await page.goto("/painel");
    await expect(page.getByRole("heading", { level: 1, name: "Painel do dia" })).toBeVisible();
    await expect(page.getByText(/Atualizado às \d{2}:\d{2}/)).toBeVisible();
    await expect(page.getByRole("heading", { name: /^Atrasadas \(\d+\)$/ })).toBeVisible();
    await expect(page.getByRole("region", { name: /Linha do tempo por técnico/ })).toBeVisible();
    await expect(page.getByText("Sem GPS ao vivo: cada visita aparece no bairro do endereço do cliente.")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    const r = await new AxeBuilder({ page: page as never }).include("main").analyze();
    expect(r.violations.filter((v) => v.impact === "critical" || v.impact === "serious").map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(" | ")}`)).toEqual([]);
  });
}

test("Agenda no celular não estoura a largura (filtros quebram linha)", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/agenda");
  await page.locator("h1").first().waitFor();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
});

test("Reatribuir pelo diálogo exige motivo e troca o técnico", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/painel");
  const bt = page.getByRole("button", { name: "Reatribuir" }).first();
  test.skip(await bt.count() === 0, "nenhuma visita agendada atrasada neste horário da demonstração");
  await bt.click();
  const dlg = page.getByRole("dialog", { name: "Reatribuir visita" });
  await expect(dlg).toBeVisible();
  await dlg.getByLabel("Passar para").selectOption({ index: 1 });
  await dlg.getByRole("button", { name: "Reatribuir" }).click();
  await expect(dlg.getByLabel("Motivo (obrigatório)")).toHaveJSProperty("validity.valueMissing", true);
  await dlg.getByLabel("Motivo (obrigatório)").fill("Teste E2E: técnico preso em outro atendimento");
  await dlg.getByRole("button", { name: "Reatribuir" }).click();
  await expect(dlg.getByText(/Visita reatribuída|já tem|conflito|compromisso/i)).toBeVisible();
});

test("Arrastar uma visita agendada para outro técnico abre o diálogo já com ele escolhido", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/painel");
  const bloco = page.locator("[data-arrastar]").first();
  test.skip(await bloco.count() === 0, "sem visita agendada hoje na demonstração");
  const de = await bloco.getAttribute("data-de");
  const destino = page.locator(`[data-linha-prof]:not([data-linha-prof="${de}"])`).first();
  const para = await destino.getAttribute("data-linha-prof");
  await bloco.dragTo(destino.locator("div.relative"));
  const dlg = page.getByRole("dialog", { name: "Reatribuir visita" });
  await expect(dlg).toBeVisible();
  await expect(dlg.getByLabel("Passar para")).toHaveValue(para!);
  await expect(dlg.getByLabel("Motivo (obrigatório)")).toHaveValue("");
});
