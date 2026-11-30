import { expect, test } from "@playwright/test";
import { entrar, primeiroCliente } from "./apoio";

/** AC-003: tipo preenche competências, técnicos, fim e kit; trocar de tipo não apaga edições sem confirmar. */
test("trocar de tipo depois de editar pede confirmação e mantém as edições", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  await page.selectOption("#cliente", { value: await primeiroCliente(page) });
  await page.selectOption("#tipo", { label: "Instalação split até 12.000 BTU" });
  await expect(page.locator("#qtd")).toHaveValue("2");
  await expect(page.locator("#hf")).toHaveValue(/12:00/);
  await expect(page.getByLabel("Quantidade 1")).toHaveValue("3");
  await page.getByLabel("Quantidade 1").fill("7");
  page.once("dialog", (d) => d.dismiss()); // não substituir
  await page.selectOption("#tipo", { label: "Preventiva split" });
  await expect(page.getByLabel("Quantidade 1")).toHaveValue("7"); // kit editado mantido
  await expect(page.locator("#qtd")).toHaveValue("1"); // campo não editado acompanha o tipo
  page.once("dialog", (d) => d.accept()); // agora substituir
  await page.selectOption("#tipo", { label: "Instalação split até 12.000 BTU" });
  await expect(page.getByLabel("Quantidade 1")).toHaveValue("3");
});
