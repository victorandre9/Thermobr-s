"use server";
import { executar, req } from "@/server/acao";
import { reatribuirVisita } from "@/server/services/painel";
import type { EstadoAcao } from "@/components/action-form";

export async function acaoReatribuir(_: EstadoAcao, fd: FormData) {
  return executar(async (tx, ctx) => {
    await reatribuirVisita(tx, ctx, { visitaId: req(fd, "visitaId"), deProfissionalId: req(fd, "de"), paraProfissionalId: req(fd, "para", "para"), motivo: String(fd.get("motivo") ?? "") });
    return "Visita reatribuída. O motivo ficou registrado.";
  }, ["/painel", "/agenda"]);
}
