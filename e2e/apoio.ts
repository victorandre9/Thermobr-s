import type { Page } from "@playwright/test";

export const SENHA = process.env.DEMO_SENHA ?? "Demo-thermo-2026";

export async function entrar(page: Page, email: string) {
  await page.goto("/login");
  await page.getByText("Entrar com e-mail e senha").click();
  await page.fill("#email", email);
  await page.fill("#senha", SENHA);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/login"));
}

/** Conta interações do gestor (cliques e seleções) — AC-002. Digitação de descrição não conta. */
export function contador(page: Page, pausaMs = 0) {
  let n = 0;
  const pausa = () => (pausaMs ? page.waitForTimeout(pausaMs) : Promise.resolve());
  return {
    get total() { return n; },
    async selecionar(sel: string, opcao: { label?: string; value?: string; index?: number }) { await pausa(); n++; await page.selectOption(sel, opcao); },
    async clicar(loc: ReturnType<Page["locator"]>) { await pausa(); n++; await loc.click(); },
  };
}

/** Primeiro cliente da lista que tenha local cadastrado. */
export async function primeiroCliente(page: Page) {
  const vals = await page.$$eval("#cliente option", (os) => os.map((o) => (o as HTMLOptionElement).value).filter(Boolean));
  return vals[0];
}
