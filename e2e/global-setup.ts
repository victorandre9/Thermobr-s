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
  // visita agendada daqui a 5 min para o Autônomo C (responsável) — cenário "sem internet" (design PR 12)
  await p.query(`
    with g as (select u.id as uid, u.empresa_id from usuario u where u.email = 'gestor@demo.polaros.local'),
    t as (select pr.id as pid from profissional pr join usuario u on u.id = pr.usuario_id where u.email = 'autonomo.c@demo.polaros.local'),
    cl as (select c.id as cid from cliente c, g where c.empresa_id = g.empresa_id order by c.nome limit 1),
    os as (insert into ordem_servico (empresa_id, numero, origem, cliente_id, descricao, aberta_por)
      select g.empresa_id, (select coalesce(max(numero), 0) + 1 from ordem_servico), 'avulso', cl.cid, 'Visita E2E sem internet', g.uid from g, cl returning id, empresa_id),
    v as (insert into visita (empresa_id, os_id, sequencia, situacao, inicio_previsto, fim_previsto)
      select os.empresa_id, os.id, 1, 'agendada', now() + interval '5 minutes', now() + interval '65 minutes' from os returning id, empresa_id, inicio_previsto, fim_previsto)
    insert into agenda_reserva (empresa_id, profissional_id, visita_id, tipo, papel_na_visita, periodo, criado_por)
      select v.empresa_id, t.pid, v.id, 'visita', 'responsavel', tstzrange(v.inicio_previsto, v.fim_previsto), g.uid from v, t, g`);
  await p.end();
}
