import "server-only";
import { obterCtx } from "@/server/auth/sessao";
import type { Ctx } from "@/server/auth/contexto";
import { ErroAcesso, ErroNaoEncontrado, ErroNegocio } from "@/server/erros";

/** Leitura JSON autenticada para telas que recalculam sem recarregar (GET, sem cache). */
export async function leituraJSON(fn: (ctx: Ctx) => Promise<unknown>): Promise<Response> {
  const ctx = await obterCtx();
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (!ctx) return new Response(JSON.stringify({ erro: "Não autenticado." }), { status: 401, headers: h });
  try {
    return new Response(JSON.stringify(await fn(ctx)), { headers: h });
  } catch (e) {
    if (e instanceof ErroAcesso || e instanceof ErroNaoEncontrado) return new Response(JSON.stringify({ erro: "Sem acesso." }), { status: 403, headers: h });
    if (e instanceof ErroNegocio) return new Response(JSON.stringify({ erro: e.message, campo: e.campo }), { status: 422, headers: h });
    console.error("[leitura] erro inesperado", (e as Error)?.message);
    return new Response(JSON.stringify({ erro: "Não foi possível carregar." }), { status: 500, headers: h });
  }
}

export const lista = (v: string | null) => (v ?? "").split(",").map((x) => x.trim()).filter(Boolean);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const uuids = (v: string | null) => { const l = lista(v); if (l.some((x) => !UUID.test(x))) throw new ErroAcesso(); return l; };
export const uuid = (v: string | null) => { if (!v) return null; if (!UUID.test(v)) throw new ErroAcesso(); return v; };
