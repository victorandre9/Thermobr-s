import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { BotaoComFila } from "@/components/fila-offline";
import { acaoACaminho } from "../visitas/actions";
import { CalendarDays, ChevronDown, MapPin, Navigation, Package, Phone } from "lucide-react";
import { SeloStatus, BotaoCampo, situacaoVisitaStatus } from "@/components/campo";
import { fmtHora } from "@/lib/datas";
import { enderecoLinha, linkTelefone, linksRota, type Plataforma } from "@/lib/tecnico";

export type VisitaHoje = {
  id: string; situacao: string; resultado: string | null; inicio: Date | null; fim: Date | null; osNumero: number; descricao: string | null;
  clienteNome: string; localNome: string | null; logradouro: string | null; numero: string | null; bairro: string | null; cidade: string | null; telefone: string | null;
  aCaminhoEm?: Date | null; souResponsavel?: boolean;
};

const enderecoDe = (v: VisitaHoje) => enderecoLinha(v) || v.localNome || "";
const janela = (v: VisitaHoje) => (v.inicio ? `${fmtHora(v.inicio)}–${fmtHora(v.fim)}` : "Sem horário");

function Selo({ v, agora }: { v: VisitaHoje; agora: Date }) {
  const { st, rotulo } = situacaoVisitaStatus(v.situacao, v.resultado, { inicio: v.inicio, agora, aCaminho: !!v.aCaminhoEm });
  return <SeloStatus st={st} campo>{rotulo}</SeloStatus>;
}

/** Ligar e Rota (48px) — ações do momento sem abrir a visita. Também usado no topo da visita. */
export function LigarRota({ telefone, endereco, plataforma }: { telefone: string | null; endereco: string; plataforma: Plataforma }) {
  const tel = linkTelefone(telefone);
  const rota = linksRota(endereco, plataforma);
  if (!tel && !rota) return null;
  return (
    <div className="space-y-1">
      <div className="grid grid-cols-2 gap-2">
        {tel ? <a href={tel} className="btn btn-ghost min-h-toque text-campo-sm"><Phone size={18} aria-hidden="true" />Ligar</a> : <span className="flex items-center justify-center text-campo-sm text-muted">Sem telefone</span>}
        {rota ? <a href={rota.principal} target="_blank" rel="noopener noreferrer" className="btn btn-ghost min-h-toque text-campo-sm"><Navigation size={18} aria-hidden="true" />Rota</a> : <span className="flex items-center justify-center text-campo-sm text-muted">Sem endereço</span>}
      </div>
      {rota?.waze && <div className="text-right"><a href={rota.waze} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-toque items-center px-2 text-campo-sm font-semibold text-ice-strong underline">Abrir no Waze</a></div>}
    </div>
  );
}

/** Cartão "Agora": a próxima visita (ou a em atendimento), com o nome do cliente em destaque. */
export function CartaoAgora({ v, plataforma, agora, podeDeslocar = true }: { v: VisitaHoje; plataforma: Plataforma; agora: Date; podeDeslocar?: boolean }) {
  const end = enderecoDe(v);
  return (
    <article aria-labelledby={`agora-${v.id}`} className="space-y-3 rounded-card bg-ice-faint p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="num text-[18px] font-semibold text-text">{janela(v)}</div>
        <Selo v={v} agora={agora} />
      </div>
      <div>
        <h3 id={`agora-${v.id}`} className="text-campo-lg font-bold leading-tight text-navy">{v.clienteNome}</h3>
        <p className="mt-1 text-campo-sm text-text-2">OS {v.osNumero} · {v.descricao}</p>
        {end && <p className="mt-1 flex items-start gap-1.5 text-campo-sm text-text-2"><MapPin size={18} className="mt-0.5 shrink-0" aria-hidden="true" />{end}</p>}
      </div>
      {v.situacao === "agendada" && v.souResponsavel && !v.aCaminhoEm && podeDeslocar ? (
        <>
          <ActionForm action={acaoACaminho}><input type="hidden" name="visitaId" value={v.id} /><BotaoComFila tipo="a_caminho" visitaId={v.id} className="btn btn-primary btn-campo btn-campo-principal"><Navigation size={22} aria-hidden="true" />Iniciar deslocamento</BotaoComFila></ActionForm>
          <BotaoCampo href={`/visitas/${v.id}`}>Abrir visita</BotaoCampo>
        </>
      ) : <BotaoCampo principal href={`/visitas/${v.id}`}>{v.situacao === "em_atendimento" ? "Continuar atendimento" : "Abrir visita"}</BotaoCampo>}
      <LigarRota telefone={v.telefone} endereco={end} plataforma={plataforma} />
    </article>
  );
}

/** Cartão "Depois": todos iguais (horário, cliente, serviço, endereço, selo). */
export function CartaoDepois({ v, agora, esmaecido = false }: { v: VisitaHoje; agora: Date; esmaecido?: boolean }) {
  const end = enderecoDe(v);
  return (
    <Link href={`/visitas/${v.id}`} className={`block min-h-toque rounded-card bg-surface p-4 text-text no-underline shadow-card ${esmaecido ? "opacity-70" : ""}`}>
      <div className="flex items-start justify-between gap-2">
        <span className="num text-campo-sm font-semibold">{janela(v)}</span>
        <Selo v={v} agora={agora} />
      </div>
      <div className="mt-1 text-campo-md font-semibold text-navy">{v.clienteNome}</div>
      <div className="truncate text-campo-sm text-text-2">OS {v.osNumero} · {v.descricao}</div>
      {end && <div className="mt-0.5 flex items-center gap-1 truncate text-campo-sm text-text-2"><MapPin size={16} className="shrink-0" aria-hidden="true" />{end}</div>}
    </Link>
  );
}

/** Bloco "Hoje": cabeçalho com progresso, Agora, Depois, Concluídas (recolhida). */
export function BlocoHoje({ titulo, d, plataforma, agora, podeDeslocar = true }: {
  titulo: string; plataforma: Plataforma; agora: Date; podeDeslocar?: boolean;
  d: { agora: VisitaHoje | null; depois: VisitaHoje[]; concluidas: VisitaHoje[]; total: number; feitas: number };
}) {
  const pct = d.total ? Math.round((d.feitas / d.total) * 100) : 0;
  return (
    <div className="space-y-4">
      <header>
        <h1 className="text-campo-xl font-bold text-navy">{titulo}</h1>
        <p className="text-campo-sm text-text-2">{d.total === 0 ? "Nenhuma visita hoje" : `${d.total} ${d.total === 1 ? "visita" : "visitas"} · ${d.feitas} ${d.feitas === 1 ? "concluída" : "concluídas"}`}</p>
        {d.total > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line" aria-hidden="true"><div className="h-full rounded-full bg-st-concluida" style={{ width: `${pct}%` }} /></div>}
      </header>

      {d.total === 0 && (
        <div className="rounded-card bg-surface p-5 text-center shadow-card">
          <CalendarDays size={32} className="mx-auto text-muted" aria-hidden="true" />
          <p className="mt-2 text-campo-md font-semibold text-navy">Sem visitas para hoje</p>
          <p className="text-campo-sm text-text-2">Quando o escritório agendar, ela aparece aqui.</p>
          <div className="mt-4 grid gap-2">
            <BotaoCampo href="#proximos">Ver próximos atendimentos</BotaoCampo>
            <BotaoCampo href="/materiais/minha-custodia"><Package size={18} aria-hidden="true" />Material comigo</BotaoCampo>
          </div>
        </div>
      )}

      {d.agora && (
        <section aria-labelledby="sec-agora" className="space-y-2">
          <h2 id="sec-agora" className="text-campo-sm font-semibold uppercase tracking-wide text-text-2">Agora</h2>
          <CartaoAgora v={d.agora} plataforma={plataforma} agora={agora} podeDeslocar={podeDeslocar} />
        </section>
      )}

      {d.depois.length > 0 && (
        <section aria-labelledby="sec-depois" className="space-y-2">
          <h2 id="sec-depois" className="text-campo-sm font-semibold uppercase tracking-wide text-text-2">Depois</h2>
          <ul className="space-y-3">{d.depois.map((v) => <li key={v.id}><CartaoDepois v={v} agora={agora} /></li>)}</ul>
        </section>
      )}

      {d.concluidas.length > 0 && (
        <details className="group">
          <summary className="flex min-h-toque cursor-pointer list-none items-center justify-between rounded-card px-1 text-campo-sm font-semibold uppercase tracking-wide text-text-2">
            Concluídas ({d.concluidas.length})<ChevronDown size={20} className="transition-transform group-open:rotate-180" aria-hidden="true" />
          </summary>
          <ul className="mt-2 space-y-3">{d.concluidas.map((v) => <li key={v.id}><CartaoDepois v={v} agora={agora} esmaecido /></li>)}</ul>
        </details>
      )}
    </div>
  );
}
