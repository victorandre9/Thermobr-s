"use client";
import { useRef } from "react";
import { UserRoundCog, X } from "lucide-react";
import { ActionForm, Enviar } from "@/components/action-form";
import { acaoReatribuir } from "./actions";

/** Reatribuir por diálogo (toque e teclado): novo técnico + motivo obrigatório. */
export function Reatribuir({ visitaId, deId, deNome, cliente, opcoes }: { visitaId: string; deId: string; deNome: string; cliente: string; opcoes: Array<{ id: string; nome: string }> }) {
  const ref = useRef<HTMLDialogElement>(null);
  const tid = `re-${visitaId}-${deId}`;
  return (
    <>
      <button type="button" className="btn btn-ghost" onClick={() => ref.current?.showModal()}><UserRoundCog size={18} aria-hidden="true" />Reatribuir</button>
      <dialog ref={ref} aria-labelledby={tid} className="m-auto w-[min(92vw,440px)] rounded-card bg-surface p-0 shadow-lift backdrop:bg-navy/40">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 id={tid} className="text-[16px] font-bold text-navy">Reatribuir visita</h2>
          <button type="button" className="btn btn-ghost !px-3" aria-label="Fechar" onClick={() => ref.current?.close()}><X size={18} aria-hidden="true" /></button>
        </div>
        <ActionForm action={acaoReatribuir} className="space-y-3 p-4">
          <input type="hidden" name="visitaId" value={visitaId} /><input type="hidden" name="de" value={deId} />
          <p className="text-[14px] text-text-2">{cliente} · hoje com <b>{deNome}</b>. O horário continua o mesmo.</p>
          <div><label htmlFor={`${tid}-para`} className="label">Passar para</label>
            <select id={`${tid}-para`} name="para" className="select min-h-toque" required defaultValue=""><option value="" disabled>Escolha o técnico…</option>{opcoes.filter((o) => o.id !== deId).map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}</select></div>
          <div><label htmlFor={`${tid}-mot`} className="label">Motivo (obrigatório)</label>
            <textarea id={`${tid}-mot`} name="motivo" rows={2} className="textarea" required placeholder="Ex.: técnico preso em outro atendimento" /></div>
          <Enviar className="btn btn-primary w-full" pendente="Reatribuindo…">Reatribuir</Enviar>
          <p className="hint">Se o novo técnico já tiver compromisso no horário, o sistema avisa e não troca.</p>
        </ActionForm>
      </dialog>
    </>
  );
}
