import { expect, test } from "@playwright/test";
import { contador, entrar, primeiroCliente } from "./apoio";

/** AC-001, AC-002, AC-004: OS completa em uma tela, ≤ 8 interações, < 60 s, horário salvo = horário da tela. */
test("gestor cria OS completa em uma tela", async ({ page }) => {
  await entrar(page, "gestor@demo.polaros.local");
  await page.goto("/os/nova");
  const inicio = Date.now();
  const c = contador(page, 3000); // tempo humano simulado: 3 s por campo
  await c.selecionar("#cliente", { value: await primeiroCliente(page) });
  await expect(page.locator("#local")).toBeVisible();
  await c.selecionar("#tipo", { label: "Preventiva split" });
  await expect(page.locator("#descricao")).toHaveValue("Preventiva split"); // descrição sugerida pelo tipo
  // muda o horário: a recomendação recalcula sozinha (sem "Verificar")
  await c.clicar(page.getByRole("button", { name: /Tarde 13:00/ }));
  await expect(page.locator("#hi")).toHaveValue("13:00");
  await expect(page.locator("#hf")).toHaveValue("15:00"); // fim = início + duração do tipo
  await expect(page.getByText("Recalculando a recomendação…")).toBeHidden();
  await expect(page.locator("#sec-salvar")).toContainText("13:00–15:00 · responsável:");
  const resumo = (await page.locator("#sec-salvar").textContent()) ?? "";
  const responsavel = resumo.split("responsável: ")[1]?.trim();
  expect(responsavel).toBeTruthy();

  const resposta = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/os/nova"));
  await c.clicar(page.getByRole("button", { name: "Criar OS e agendar" }));
  const resp = await resposta;
  const tm = resp.request().timing();
  const servidorMs = Math.round(tm.responseStart - tm.requestStart); // do envio até a 1ª resposta do servidor
  await page.waitForURL(/\/os\/[0-9a-f-]{36}/);
  const total = Date.now() - inicio;

  expect(c.total).toBeLessThanOrEqual(8);
  expect(total).toBeLessThan(60_000);
  expect(servidorMs).toBeLessThan(5_000); // em modo dev a 1ª compilação pesa; no build de produção e no Vitest fica < 1 s
  // AC-001/AC-004: visita agendada no horário que estava na tela, com o responsável mostrado
  const visitas = page.locator("#visitas");
  await expect(visitas).toContainText("13:00");
  await expect(visitas).toContainText(`${responsavel!.replace(/ \(.*$/, "")}`);
  console.log(`[AC-002] interações=${c.total} tempo_total_ms=${total} servidor_ms=${servidorMs}`);
  test.info().annotations.push({ type: "interações", description: String(c.total) }, { type: "tempo total (ms)", description: String(total) }, { type: "resposta do servidor (ms)", description: String(servidorMs) });
});
