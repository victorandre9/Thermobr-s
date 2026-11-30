import { db } from "@/server/db";
import { pode } from "@/server/auth/contexto";
import { disponivelParaKit } from "@/server/services/reservas-visita";
import { leituraJSON, uuids } from "@/server/http/leitura";

/** Saldo disponível para reserva do kit (aviso de falta antes de salvar). Sem material.ver: "não verificado". */
export async function GET(req: Request) {
  return leituraJSON(async (ctx) => {
    const ids = uuids(new URL(req.url).searchParams.get("m")).slice(0, 50);
    if (!pode(ctx, "material.ver")) return { verificado: false, disponivel: {} };
    return { verificado: true, disponivel: await disponivelParaKit(db, ctx, ids) };
  });
}
