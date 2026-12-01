"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/server/db";
import { ErroNegocio } from "@/server/erros";
import { avaliarPorLink } from "@/server/services/link-cliente";
import type { EstadoAcao } from "@/components/action-form";

/** Ação pública (sem login): a autorização é o token do link, validado no serviço. */
export async function acaoAvaliar(_: EstadoAcao, fd: FormData): Promise<EstadoAcao> {
  const token = String(fd.get("token") ?? "");
  try {
    await db.transaction((tx) => avaliarPorLink(tx, token, { nota: Number(fd.get("nota")), comentario: String(fd.get("comentario") ?? "") }));
  } catch (e) {
    if (e instanceof ErroNegocio) return { ok: false, erro: e.message, campo: e.campo, nonce: Date.now() };
    console.error("[cliente] erro ao avaliar", (e as Error)?.message);
    return { ok: false, erro: "Não foi possível enviar agora. Tente de novo em instantes.", nonce: Date.now() };
  }
  // fora do try: a avaliação já foi salva; falha ao atualizar a página não pode virar "não enviado"
  try { revalidatePath(`/c/${token}`); } catch (e) { console.error("[cliente] revalidação falhou", (e as Error)?.message); }
  return { ok: true, msg: "Obrigado! Sua avaliação foi registrada.", nonce: Date.now() };
}
