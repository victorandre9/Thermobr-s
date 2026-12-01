"use client";
import { useActionState, useEffect, useState } from "react";
import { Copy, Link2 } from "lucide-react";
import type { EstadoAcao } from "./action-form";

/** Gera e mostra o link da página do cliente para copiar e mandar (WhatsApp/SMS manual — D4). */
export function LinkCliente({ visitaId, acao }: { visitaId: string; acao: (e: EstadoAcao, fd: FormData) => Promise<EstadoAcao> }) {
  const [estado, enviar, pendente] = useActionState(acao, null);
  const [url, setUrl] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [falhaCopia, setFalhaCopia] = useState(false);
  useEffect(() => { if (estado?.ok && estado.msg?.startsWith("/c/")) { setUrl(window.location.origin + estado.msg); setCopiado(false); setFalhaCopia(false); } }, [estado]);
  return (
    <div className="space-y-2">
      <form action={enviar}><input type="hidden" name="visitaId" value={visitaId} />
        <button className="btn btn-ghost btn-sm" disabled={pendente}><Link2 size={16} aria-hidden="true" />{url ? "Gerar novo link" : "Link para o cliente"}</button></form>
      {estado && !estado.ok && <p role="alert" className="text-[13px] text-bad">{estado.erro}</p>}
      {url && (
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`lc-${visitaId}`}>Link da página do cliente</label>
          <input id={`lc-${visitaId}`} readOnly value={url} className="input min-w-0 flex-1 text-[12.5px]" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" className="btn btn-ghost btn-sm" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopiado(true); setFalhaCopia(false); } catch { setCopiado(false); setFalhaCopia(true); (document.getElementById(`lc-${visitaId}`) as HTMLInputElement | null)?.select(); } }}><Copy size={16} aria-hidden="true" />{copiado ? "Copiado" : "Copiar"}</button>
          <p className="hint w-full" role="status">{copiado ? "Link copiado. Cole no WhatsApp ou SMS do cliente." : falhaCopia ? "Não foi possível copiar sozinho: o link está selecionado, copie manualmente." : "Vale até 7 dias depois da visita. Gerar outro cancela este."}</p>
        </div>
      )}
    </div>
  );
}
