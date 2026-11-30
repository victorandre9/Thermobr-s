import { execSync } from "node:child_process";
import { Pool } from "pg";
import { E2E_DB } from "../playwright.config";

/** Recria o banco de E2E: schema limpo → migrações → dados demo → perfil "OS sem agenda" (AC-009). */
export default async function setup() {
  if (!/e2e|test/.test(new URL(E2E_DB).pathname)) throw new Error("Banco de E2E deve conter 'e2e' ou 'test' no nome.");
  const pool = new Pool({ connectionString: E2E_DB });
  await pool.query("drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;");
  await pool.end();
  const env = { ...process.env, DATABASE_URL: E2E_DB, APP_ENV: "development" };
  execSync("npm run db:migrate", { env, stdio: "inherit" });
  execSync("npm run db:seed-demo", { env, stdio: "inherit" });
  const p = new Pool({ connectionString: E2E_DB });
  // usuário que gerencia OS mas não gerencia agenda nem movimenta material (seções travadas na tela)
  await p.query(`
    with g as (select empresa_id, senha_hash from usuario where email = 'gestor@demo.polaros.local'),
    pa as (insert into papel (empresa_id, codigo, nome, ativo) select empresa_id, 'os_sem_agenda', 'OS sem agenda (E2E)', true from g returning id, empresa_id),
    pp as (insert into papel_permissao (papel_id, permissao, escopo) select pa.id, x, 'empresa' from pa, unnest(array['os.ver','os.gerenciar','cliente.ver','material.ver']) x returning papel_id),
    u as (insert into usuario (empresa_id, nome, email, senha_hash, demo) select empresa_id, 'OS sem agenda (E2E)', 'os.sem.agenda@demo.polaros.local', senha_hash, true from g returning id)
    insert into usuario_papel (usuario_id, papel_id) select u.id, pa.id from u, pa`);
  await p.end();
}
