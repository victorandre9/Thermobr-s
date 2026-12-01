import { NextResponse, type NextRequest } from "next/server";

/** Redirecionamento otimista para /login sem cookie. A verificação real da sessão ocorre no servidor (exigirCtx). */
export function proxy(req: NextRequest) {
  const p = req.nextUrl.pathname;
  const publico = p === "/sw.js" || p === "/offline.html" || p.startsWith("/c/") || p.startsWith("/login") || p.startsWith("/redefinir-senha") || p.startsWith("/api/integracoes/") || p.startsWith("/api/saude") || p.startsWith("/brand/") || p.startsWith("/_next") || p === "/favicon.ico" || /^\/(icon|apple-icon|opengraph-image|twitter-image)(\.\w+|-\w+)?/.test(p) || p === "/manifest.webmanifest";
  if (!publico && !req.cookies.get("tb_sessao")) return NextResponse.redirect(new URL("/login", req.url));
  const r = NextResponse.next();
  // página do cliente: token na URL — não guardar em cache
  if (p.startsWith("/c/")) r.headers.set("Cache-Control", "no-store");
  return r;
}
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
