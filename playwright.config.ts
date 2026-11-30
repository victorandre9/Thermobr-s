import { defineConfig } from "@playwright/test";

/**
 * E2E da Nova OS (PR-8). Usa o Chromium já instalado na máquina e um banco próprio (thermobras_e2e),
 * recriado com migrações + dados demo no globalSetup. Nunca aponte para banco real.
 */
const PORT = Number(process.env.E2E_PORT ?? 3100);
export const E2E_DB = process.env.E2E_DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/thermobras_e2e";

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [["list"]],
  use: { baseURL: `http://localhost:${PORT}`, trace: "off", viewport: { width: 1280, height: 900 } },
  webServer: {
    command: `npx next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/login`,
    reuseExistingServer: true,
    timeout: 180_000,
    env: { DATABASE_URL: E2E_DB, APP_ENV: "development" },
  },
});
