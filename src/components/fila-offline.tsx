"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { CloudOff, RefreshCw } from "lucide-react";
import { criarFila, type ItemFila, type TipoOffline } from "@/lib/fila-offline";

const CHAVE = "polar.fila-offline";
const fila = () => criarFila({ ler: () => { try { return localStorage.getItem(CHAVE); } catch { return null; } }, gravar: (v) => { try { localStorage.setItem(CHAVE, v); } catch { /* sem armazenamento: segue sem fila */ } } });
const avisar = () => window.dispatchEvent(new Event("fila-offline"));

/**
 * Botão de ação que funciona sem internet (D2): online envia o formulário normal;
 * sem internet guarda no celular com a hora do aparelho e envia sozinho quando a conexão voltar.
 */
export function BotaoComFila({ tipo, visitaId, className, children }: { tipo: TipoOffline; visitaId: string; className?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  const [guardado, setGuardado] = useState(false);
  return (
    <>
      <button type="button" className={className} disabled={pending || guardado} aria-busy={pending}
        onClick={(e) => {
          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            fila().adicionar({ tipo, visitaId, horaAparelho: new Date().toISOString() }); setGuardado(true); avisar(); return;
          }
          e.currentTarget.closest("form")?.requestSubmit();
        }}>{pending ? "Registrando…" : children}</button>
      {guardado && <p role="status" className="mt-2 rounded-lg bg-st-atencao-bg px-3 py-2 text-[14px] text-st-atencao">Guardado no celular com a hora de agora. Envia sozinho quando a internet voltar.</p>}
    </>
  );
}

/** Faixa "Sem conexão · n aguardando envio" + envio automático da fila quando a internet volta. */
export function FilaOffline() {
  const [online, setOnline] = useState(true);
  const [itens, setItens] = useState<ItemFila[]>([]);
  const [erro, setErro] = useState("");
  const router = useRouter();
  const enviar = useCallback(async () => {
    const l = fila().listar(); setItens(l);
    if (!l.length || navigator.onLine === false) return;
    try {
      const r = await fetch("/api/offline/sincronizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens: l }) });
      if (!r.ok) return;
      const { itens: res } = (await r.json()) as { itens: Array<{ id: string; ok: boolean; erro?: string }> };
      const f = fila(); const erros: string[] = [];
      for (const x of res) { f.remover(x.id); if (!x.ok && x.erro) erros.push(x.erro); } // erro de regra não se resolve sozinho: mostra e tira da fila
      setErro(erros.join(" ")); setItens(f.listar()); router.refresh();
    } catch { /* sem conexão de verdade: tenta de novo no próximo evento */ }
  }, [router]);
  useEffect(() => {
    setOnline(navigator.onLine); setItens(fila().listar()); enviar();
    const on = () => { setOnline(true); enviar(); }, off = () => setOnline(false), mud = () => setItens(fila().listar());
    window.addEventListener("online", on); window.addEventListener("offline", off); window.addEventListener("fila-offline", mud);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("fila-offline", mud); };
  }, [enviar]);
  if (online && !itens.length && !erro) return null;
  return (
    <div role="status" className="sticky top-0 z-40 flex items-center gap-2 bg-navy px-4 py-2 text-[14px] font-semibold text-white">
      <CloudOff size={18} aria-hidden="true" />
      <span className="flex-1">{!online ? "Sem conexão." : erro ? `Não registrado: ${erro}` : "Enviando…"}{itens.length > 0 && ` ${itens.length} ${itens.length === 1 ? "registro aguardando" : "registros aguardando"} envio.`}</span>
      {online && itens.length > 0 && <button type="button" className="inline-flex min-h-toque items-center gap-1 px-2 underline" onClick={enviar}><RefreshCw size={16} aria-hidden="true" />Enviar agora</button>}
      {erro && <button type="button" className="min-h-toque px-2 underline" onClick={() => setErro("")}>Fechar</button>}
    </div>
  );
}

/** Registra o service worker (app instalável + página "sem conexão"). */
export function RegistrarSW() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {}); }, []);
  return null;
}
