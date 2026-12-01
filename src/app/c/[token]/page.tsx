import type { Metadata } from "next";
import { db } from "@/server/db";
import { lerLinkCliente } from "@/server/services/link-cliente";
import { SeloStatus } from "@/components/campo";
import { ActionForm, Enviar } from "@/components/action-form";
import { fmtDataHora, fmtHora } from "@/lib/datas";
import { acaoAvaliar } from "./actions";

export const dynamic = "force-dynamic";
// página com token na URL: não indexar e não vazar o endereço para outros sites
export const metadata: Metadata = { title: "Seu atendimento", robots: { index: false, follow: false }, referrer: "no-referrer" };

/** Página do cliente (D4/D5): confirmação, status e avaliação 1–5. Sem login; só dados deste atendimento. */
export default async function PaginaCliente({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await lerLinkCliente(db, token);
  return (
    <main className="mx-auto grid max-w-md gap-4 px-4 py-6 text-campo-sm" id="main">
      {!d ? (
        <div role="alert" className="rounded-card bg-surface p-5 shadow-card"><h1 className="text-campo-lg font-bold text-navy">Link expirado</h1><p className="mt-1 text-text-2">Este link não é mais válido. Peça um novo ao escritório.</p></div>
      ) : (<>
        <h1 className="text-campo-xl font-bold text-navy">{d.empresa}</h1>
        <section aria-labelledby="c-vis" className="rounded-card bg-surface p-4 shadow-card">
          <h2 id="c-vis" className="text-campo-md font-semibold text-navy">Seu atendimento</h2>
          <div className="mt-2"><SeloStatus st={d.status.st} campo>{d.status.rotulo}</SeloStatus></div>
          <p className="mt-2">{d.inicio ? `${fmtDataHora(d.inicio)}${d.fim ? ` – ${fmtHora(d.fim)}` : ""}` : "Data a combinar"}</p>
          <p>Serviço: <b>{d.servico}</b></p>
          {d.tecnico && <p>Técnico: <b>{d.tecnico}</b></p>}
          {d.concluidoEm && <p className="mt-1 text-text-2">Concluído em {fmtDataHora(d.concluidoEm)}.</p>}
          <p className="mt-2 text-[14px] text-muted">Precisa remarcar? Fale com o escritório.</p>
        </section>
        {d.avaliacao !== null ? (
          <section className="rounded-card bg-surface p-4 shadow-card"><h2 className="text-campo-md font-semibold text-navy">Avaliação enviada</h2><p className="text-text-2">Obrigado! Você deu nota {d.avaliacao}.</p></section>
        ) : d.podeAvaliar ? (
          <section aria-labelledby="c-av" className="rounded-card bg-surface p-4 shadow-card">
            <h2 id="c-av" className="text-campo-md font-semibold text-navy">Como foi o atendimento?</h2>
            <ActionForm action={acaoAvaliar} className="mt-2 space-y-3">
              <input type="hidden" name="token" value={token} />
              <fieldset><legend className="text-[14px] text-text-2">Nota de 1 (muito ruim) a 5 (ótimo)</legend>
                <div className="mt-2 flex gap-2">{[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="relative grid h-14 w-14 cursor-pointer place-items-center rounded-card border-2 border-line-control text-campo-lg font-bold text-navy has-[:checked]:border-4 has-[:checked]:border-navy has-[:checked]:bg-ice-soft has-[:focus-visible]:outline has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-navy">
                    <input type="radio" name="nota" value={n} required className="absolute inset-0 cursor-pointer opacity-0" aria-label={`${n} de 5${n === 1 ? ", muito ruim" : n === 5 ? ", ótimo" : ""}`} />{n}
                  </label>
                ))}</div>
              </fieldset>
              <div><label htmlFor="comentario" className="label">Comentário (opcional)</label><textarea id="comentario" name="comentario" maxLength={500} rows={3} className="textarea" /></div>
              <Enviar className="btn btn-primary btn-campo" pendente="Enviando…">Enviar avaliação</Enviar>
            </ActionForm>
          </section>
        ) : null}
      </>)}
    </main>
  );
}
