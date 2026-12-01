import { db } from "@/server/db";
import { buscarClientes } from "@/server/services/busca-cliente";
import { leituraJSON } from "@/server/http/leitura";

/** Busca de cliente na Nova OS: nome, telefone, documento ou endereço (GET, sem cache). */
export async function GET(req: Request) {
  return leituraJSON(async (ctx) => buscarClientes(db, ctx, (new URL(req.url).searchParams.get("q") ?? "").slice(0, 80)));
}
