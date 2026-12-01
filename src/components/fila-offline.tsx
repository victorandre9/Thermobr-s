"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import { CloudOff, RefreshCw } from "lucide-react";
import { criarFila, ROTULO_TIPO, type ItemFila, type TipoOffline } from "@/lib/fila-offline";

const CHAVE = "polar.fila-offline";
const fila = () => criarFila({
  ler: () => { try { return localStorage.getItem(CHAVE); } catch { return null; } },
  gravar: (v) => { try { localStorage.setItem(CHAVE, v); return true; } catch { return false; } },
});
const avisar = () => window.dispatchEvent(new Event("fila-offline"));
/** usuário logado, definido pela faixa (montada no app do técnico); sem ele o botão não guarda offline */
let donoAtual = "";

/**
 * Botão de ação que funciona sem internet (D2): online envia o formulário normal;
 * sem internet guarda no celular com a hora do aparelho e envia sozinho quando a conexão voltar.
 */
export function BotaoComFila({ tipo, visitaId, className, children }: { tipo: TipoOffline; visitaId: string; className?: string; children: ReactNode }) {
  const { pending } = useFormStatus();
  const [guardado, setGuardado] = useState(false);
  const [falhou, setFalhou] = useState(false);
  // volta a funcionar quando o item sai da fila (enviado ou descartado)
  useEffect(() => {
    const at = () => setGuardado(!!donoAtual && fila().tem(donoAtual, tipo, visitaId));
    at(); window.addEventListener("fila-offline", at); return () => window.removeEventListener("fila-offline", at);
  }, [tipo, visitaId]);
  return (
    <>
      <button type="button" className={className} disabled={pending || guardado} aria-busy={pending}
        onClick={(e) => {
          if (typeof navigator !== "undefined" && navigator.onLine === false) {
            const ok = !!donoAtual && fila().adicionar({ tipo, visitaId, horaAparelho: new Date().toISOString(), dono: donoAtual });
            setFalhou(!ok); setGuardado(ok); avisar(); return;
          }
          setFalhou(false);
          e.currentTarget.closest("form")?.requestSubmit();
        }}>{pending ? "Registrando…" : children}</button>
      {guardado && <p role="status" className="mt-2 rounded-lg bg-st-atencao-bg px-3 py-2 text-[14px] text-st-atencao">Guardado no celular com a hora de agora. Envia sozinho quando a internet voltar.</p>}
      {falhou && <p role="alert" className="mt-2 rounded-lg bg-st-atrasada-bg px-3 py-2 text-[14px] text-st-atrasada">Não foi possível guardar sem internet neste celular. Anote a hora e registre quando tiver sinal.</p>}
    </>
  );
}

type Resp = { id: string; ok: boolean; erro?: string; tentarDeNovo?: boolean };

/** Faixa "Sem conexão · n aguardando envio" + envio automático; recusas ficam visíveis com motivo até descartar. */
export function FilaOffline({ dono }: { dono: string }) {
  donoAtual = dono;
  const [online, setOnline] = useState(true);
  const [itens, setItens] = useState<ItemFila[]>([]);
  const [falhaEnvio, setFalhaEnvio] = useState("");
  const router = useRouter();
  const atualizar = useCallback(() => setItens(fila().doDono(dono)), [dono]);
  const enviar = useCallback(async (incluirRecusados = false) => {
    const f = fila();
    if (incluirRecusados) for (const i of f.doDono(dono)) if (i.erro) f.limparErro(i.id);
    const pendentes = f.doDono(dono).filter((i) => !i.erro);
    atualizar();
    if (!pendentes.length || navigator.onLine === false) return;
    let algum = false;
    for (let k = 0; k < pendentes.length; k += 20) {
      let r: Response;
      try { r = await fetch("/api/offline/sincronizar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itens: pendentes.slice(k, k + 20) }) }); }
      catch { setFalhaEnvio("Sem conexão com o servidor. Tentaremos de novo quando a internet voltar."); atualizar(); return; }
      if (!r.ok) { setFalhaEnvio(r.status === 401 ? "Sessão expirada: entre de novo para enviar os registros guardados." : `Falha ao enviar (código ${r.status}). Os registros continuam guardados; tente de novo.`); atualizar(); return; }
      let res: Resp[];
      try { res = ((await r.json()) as { itens: Resp[] }).itens; } catch { setFalhaEnvio("Resposta inválida do servidor. Os registros continuam guardados."); atualizar(); return; }
      for (const x of res) {
        if (x.ok) { f.remover(x.id); algum = true; }
        else if (!x.tentarDeNovo) f.marcarErro(x.id, x.erro ?? "Não foi possível registrar.");
        // tentarDeNovo: falha passageira do servidor — fica na fila para a próxima tentativa
      }
    }
    setFalhaEnvio(""); atualizar(); avisar();
    if (algum) router.refresh();
  }, [router, dono, atualizar]);
  useEffect(() => {
    setOnline(navigator.onLine); atualizar(); enviar();
    const on = () => { setOnline(true); enviar(); }, off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off); window.addEventListener("fila-offline", atualizar);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); window.removeEventListener("fila-offline", atualizar); };
  }, [enviar, atualizar]);
  const recusados = itens.filter((i) => i.erro);
  const aguardando = itens.length - recusados.length;
  if (online && !itens.length && !falhaEnvio) return null;
  return (
    <div role="status" className="sticky top-0 z-40 space-y-1 bg-navy px-4 py-2 text-[14px] font-semibold text-white">
      <div className="flex flex-wrap items-center gap-2">
        <CloudOff size={18} aria-hidden="true" />
        <span className="flex-1">{!online ? "Sem conexão." : falhaEnvio || (aguardando ? "Enviando…" : "")}{aguardando > 0 && ` ${aguardando} ${aguardando === 1 ? "registro aguardando" : "registros aguardando"} envio.`}</span>
        {online && itens.length > 0 && <button type="button" className="inline-flex min-h-toque items-center gap-1 px-2 underline" onClick={() => enviar(true)}><RefreshCw size={16} aria-hidden="true" />Tentar de novo</button>}
      </div>
      {recusados.map((i) => (
        <div key={i.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/10 px-2 py-1 font-normal">
          <span className="flex-1">Não registrado — {ROTULO_TIPO[i.tipo]} às {new Date(i.horaAparelho).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}: {i.erro}</span>
          <button type="button" className="min-h-toque px-2 underline" onClick={() => { fila().remover(i.id); atualizar(); avisar(); }}>Descartar</button>
        </div>
      ))}
    </div>
  );
}

/** Registra o service worker (app instalável + página "sem conexão"). Falha só desliga a página offline. */
export function RegistrarSW() {
  useEffect(() => { if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch((e) => console.warn("[sw] não registrado", e)); }, []);
  return null;
}
