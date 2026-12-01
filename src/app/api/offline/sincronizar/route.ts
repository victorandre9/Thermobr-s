import { db } from "@/server/db";
import { obterCtx } from "@/server/auth/sessao";
import { traduzirErroBanco } from "@/server/erros";
import { ErroAcesso, ErroNegocio } from "@/server/erros";
import { registrarSemInternet } from "@/server/services/offline";
import { origemPermitida, type TipoOffline } from "@/lib/fila-offline";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Envio da fila do celular (design PR 12, D2). Cada item numa transação; resposta por item. */
export async function POST(req: Request) {
  const h = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (!origemPermitida(req.headers.get("origin"), req.headers.get("host"))) return new Response(JSON.stringify({ erro: "Origem não permitida." }), { status: 403, headers: h });
  const ctx = await obterCtx();
  if (!ctx) return new Response(JSON.stringify({ erro: "Não autenticado." }), { status: 401, headers: h });
  let itens: Array<{ id: string; tipo: TipoOffline; visitaId: string; horaAparelho: string; dono?: string }>;
  try { itens = (await req.json())?.itens; if (!Array.isArray(itens) || itens.length > 20) throw new Error(); } catch { return new Response(JSON.stringify({ erro: "Envio inválido." }), { status: 400, headers: h }); }
  const res = [];
  for (const i of itens) {
    if (!i || !UUID.test(String(i.visitaId)) || !["a_caminho", "checkin"].includes(i.tipo)) { res.push({ id: String(i?.id), ok: false, erro: "Item inválido." }); continue; }
    // registro feito por outro usuário no mesmo celular: nunca registrar em nome de quem está logado agora
    if (i.dono !== ctx.usuarioId) { res.push({ id: i.id, ok: false, erro: "Registro de outro usuário." }); continue; }
    try {
      await db.transaction((tx) => registrarSemInternet(tx, ctx, { tipo: i.tipo, visitaId: i.visitaId, horaAparelho: new Date(i.horaAparelho) }));
      res.push({ id: i.id, ok: true });
    } catch (e) {
      const t = traduzirErroBanco(e);
      if (t instanceof ErroNegocio || t instanceof ErroAcesso) res.push({ id: i.id, ok: false, erro: t.message });
      else { console.error("[offline] falha passageira ao registrar", i.tipo, (e as Error)?.message); res.push({ id: i.id, ok: false, tentarDeNovo: true }); }
    }
  }
  return new Response(JSON.stringify({ itens: res }), { headers: h });
}
