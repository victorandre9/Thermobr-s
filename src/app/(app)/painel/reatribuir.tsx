"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { UserRoundCog, X } from "lucide-react";
import { ActionForm, Enviar } from "@/components/action-form";
import { podeSoltar } from "@/lib/painel";
import { acaoReatribuir } from "./actions";

type Opcao = { id: string; nome: string };
type Alvo = { visitaId: string; deId: string; deNome: string; cliente: string; paraInicial?: string };

function Dialogo({ alvo, opcoes, refDlg }: { alvo: Alvo | null; opcoes: Opcao[]; refDlg: React.RefObject<HTMLDialogElement | null> }) {
  const tid = `re-${alvo?.visitaId ?? "x"}`;
  return (
    <dialog ref={refDlg} aria-labelledby={tid} className="m-auto w-[min(92vw,440px)] rounded-card bg-surface p-0 shadow-lift backdrop:bg-navy/40">
      {alvo && <>
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={tid} className="text-[16px] font-bold text-navy">Reatribuir visita</h2>
          <button type="button" className="btn btn-ghost !px-3" aria-label="Fechar" onClick={() => refDlg.current?.close()}><X size={18} aria-hidden="true" /></button>
        </div>
        <ActionForm key={`${alvo.visitaId}-${alvo.paraInicial ?? ""}`} action={acaoReatribuir} className="space-y-3 p-4">
          <input type="hidden" name="visitaId" value={alvo.visitaId} /><input type="hidden" name="de" value={alvo.deId} />
          <p className="text-[14px] text-text-2">{alvo.cliente} · hoje com <b>{alvo.deNome}</b>. O horário continua o mesmo.</p>
          <div><label htmlFor={`${tid}-para`} className="label">Passar para</label>
            <select id={`${tid}-para`} name="para" className="select min-h-toque" required defaultValue={alvo.paraInicial ?? ""}><option value="" disabled>Escolha o técnico…</option>{opcoes.filter((o) => o.id !== alvo.deId).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></div>
          <div><label htmlFor={`${tid}-mot`} className="label">Motivo (obrigatório)</label>
            <textarea id={`${tid}-mot`} name="motivo" rows={2} className="textarea" required placeholder="Ex.: técnico preso em outro atendimento" /></div>
          <Enviar className="btn btn-primary w-full" pendente="Reatribuindo…">Reatribuir</Enviar>
          <p className="hint">Se o novo técnico já tiver compromisso no horário, o sistema avisa e não troca.</p>
        </ActionForm>
      </>}
    </dialog>
  );
}

/** Reatribuir por diálogo (toque e teclado): novo técnico + motivo obrigatório. */
export function Reatribuir({ visitaId, deId, deNome, cliente, opcoes }: { visitaId: string; deId: string; deNome: string; cliente: string; opcoes: Opcao[] }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => ref.current?.showModal()}><UserRoundCog size={18} aria-hidden="true" />Reatribuir</button>
      <Dialogo alvo={{ visitaId, deId, deNome, cliente }} opcoes={opcoes} refDlg={ref} />
    </>
  );
}

/**
 * Arrastar um bloco para a linha de outro técnico abre o mesmo diálogo, já com o técnico escolhido (motivo continua obrigatório).
 * Blocos: data-arrastar + data-visita/data-de/data-de-nome/data-cliente/data-situacao. Linhas: data-linha-prof.
 */
export function ArrasteReatribuir({ opcoes, children }: { opcoes: Opcao[]; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const raiz = useRef<HTMLDivElement>(null);
  const [alvo, setAlvo] = useState<Alvo | null>(null);
  useEffect(() => { if (alvo) ref.current?.showModal(); }, [alvo]);
  useEffect(() => {
    const el = raiz.current; if (!el) return;
    let origem: DOMStringMap | null = null;
    const linha = (t: EventTarget | null) => (t as HTMLElement | null)?.closest<HTMLElement>("[data-linha-prof]") ?? null;
    const ok = (l: HTMLElement | null) => !!(origem && l && podeSoltar({ profissionalId: origem.de!, situacao: origem.situacao ?? null, visitaId: origem.visita ?? null }, l.dataset.linhaProf!));
    const inicio = (e: DragEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>("[data-arrastar]"); if (!b) return; origem = { ...b.dataset }; e.dataTransfer?.setData("text/plain", b.dataset.visita ?? ""); };
    const sobre = (e: DragEvent) => { const l = linha(e.target); if (ok(l)) { e.preventDefault(); l!.dataset.alvo = "1"; } };
    const sai = (e: DragEvent) => { const l = linha(e.target); if (l) delete l.dataset.alvo; };
    const solta = (e: DragEvent) => {
      const l = linha(e.target); if (l) delete l.dataset.alvo;
      if (!ok(l) || !origem) return; e.preventDefault();
      setAlvo({ visitaId: origem.visita!, deId: origem.de!, deNome: origem.deNome ?? "", cliente: origem.cliente ?? "", paraInicial: l!.dataset.linhaProf });
    };
    el.addEventListener("dragstart", inicio); el.addEventListener("dragover", sobre); el.addEventListener("dragleave", sai); el.addEventListener("drop", solta);
    return () => { el.removeEventListener("dragstart", inicio); el.removeEventListener("dragover", sobre); el.removeEventListener("dragleave", sai); el.removeEventListener("drop", solta); };
  }, []);
  return <div ref={raiz}>{children}<Dialogo alvo={alvo} opcoes={opcoes} refDlg={ref} /></div>;
}
