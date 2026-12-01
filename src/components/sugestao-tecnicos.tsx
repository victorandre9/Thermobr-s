"use client";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { Aviso, Badge } from "@/components/ui";

import { resumoPorque } from "@/lib/resumo-recomendacao";
export interface Candidato { profissionalId: string; nome: string; vinculo: string; elegivel: boolean; impedimentos: string[]; motivos: string[]; limitacoes: string[]; pontuacao: number }
export interface Recomendacao { candidatos: Candidato[]; qtdNecessaria: number; competenciasExigidas: string[]; conflitosRecurso: string[]; avisos: string[]; observacao: string }

/**
 * Busca a recomendação sempre que a consulta muda (espera 250 ms, cancela a anterior e ignora respostas velhas).
 * `chave` diz a qual consulta os dados pertencem: só pré-marque quando chave === consulta atual.
 */
export function useRecomendacao(consulta: string | null) {
  const [estado, setEstado] = useState<{ dados: Recomendacao | null; chave: string | null; erro: string | null; carregando: boolean }>({ dados: null, chave: null, erro: null, carregando: false });
  const seq = useRef(0);
  useEffect(() => {
    if (!consulta) { setEstado({ dados: null, chave: null, erro: null, carregando: false }); return; }
    const meu = ++seq.current;
    const ctrl = new AbortController();
    setEstado((e) => ({ ...e, carregando: true, erro: null }));
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/os/recomendacao?${consulta}`, { signal: ctrl.signal, cache: "no-store" });
        const j = await r.json();
        if (meu !== seq.current) return;
        if (!r.ok) setEstado({ dados: null, chave: consulta, erro: j.erro ?? "Não foi possível calcular a recomendação.", carregando: false });
        else setEstado({ dados: j as Recomendacao, chave: consulta, erro: null, carregando: false });
      } catch (e) {
        if ((e as Error).name === "AbortError" || meu !== seq.current) return;
        setEstado({ dados: null, chave: consulta, erro: "Sem conexão para calcular a recomendação.", carregando: false });
      }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [consulta]);
  return estado;
}

/** Sugestão inicial: equipe atual, senão os N primeiros elegíveis; responsável = o primeiro. */
export function sugestaoInicial(dados: Recomendacao, atuais: string[] = []): { selecionados: string[]; responsavel: string | null } {
  const sel = atuais.length ? atuais : dados.candidatos.filter((c) => c.elegivel).slice(0, Math.max(1, dados.qtdNecessaria)).map((c) => c.profissionalId);
  return { selecionados: sel, responsavel: sel[0] ?? null };
}

export function ListaCandidatos({ dados, carregando, erro, selecionados, responsavel, onChange, idErro }: {
  dados: Recomendacao | null; carregando: boolean; erro: string | null; selecionados: string[]; responsavel: string | null;
  onChange: (selecionados: string[], responsavel: string | null) => void; idErro?: string;
}) {
  const marcar = (id: string, on: boolean) => {
    const sel = on ? [...new Set([...selecionados, id])] : selecionados.filter((x) => x !== id);
    const resp = responsavel && sel.includes(responsavel) ? responsavel : sel[0] ?? null;
    onChange(sel, resp);
  };
  return (
    <div className="space-y-2" aria-busy={carregando}>
      <div className="flex items-center gap-2 text-[12.5px] text-muted" aria-live="polite">
        {carregando ? <><Loader2 size={14} className="animate-spin" aria-hidden />Recalculando a recomendação…</> : dados ? dados.observacao : null}
      </div>
      {erro && <Aviso tom="atencao">{erro}</Aviso>}
      {dados?.avisos.map((a) => <Aviso key={a} tom="atencao">{a}</Aviso>)}
      {dados?.conflitosRecurso.map((a) => <Aviso key={a} tom="critico">{a}</Aviso>)}
      {dados && (
        <ul className="space-y-2" aria-describedby={idErro}>{dados.candidatos.map((c, i) => {
          const marcado = selecionados.includes(c.profissionalId);
          return (
            <li key={c.profissionalId} className={`rounded-2xl border p-3 ${c.elegivel ? "border-white bg-white/60" : "border-line bg-surface-2/60"}`}>
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 font-semibold text-navy"><input type="checkbox" checked={marcado} onChange={(e) => marcar(c.profissionalId, e.target.checked)} />{c.nome}</label>
                <Badge tom="neutro" icone={false}>{c.vinculo === "autonomo" ? "Autônomo" : "Equipe própria"}</Badge>
                {c.elegivel ? <Badge tom="ok">{i < dados.qtdNecessaria ? "Indicado" : "Elegível"}</Badge> : <Badge tom="critico">Não elegível</Badge>}
                <label className="ml-auto flex items-center gap-1 text-[12.5px]"><input type="radio" name={`resp-${idErro ?? "x"}`} checked={responsavel === c.profissionalId} disabled={!marcado} onChange={() => onChange(selecionados, c.profissionalId)} />responsável</label>
              </div>
              <p className={`mt-1 text-[13px] ${c.elegivel ? "text-text-2" : "text-bad"}`}>{c.elegivel ? "Por quê: " : "Não pode: "}{resumoPorque(c)}</p>
              {(c.impedimentos.length + c.motivos.length + c.limitacoes.length > 1) && (
                <details className="mt-1"><summary className="cursor-pointer text-[12.5px] font-semibold text-ice-strong">Ver todos os critérios</summary>
                  <ul className="mt-1 text-[12.5px]">
                    {c.impedimentos.map((x) => <li key={x} className="text-bad">✕ {x}</li>)}
                    {c.motivos.map((x) => <li key={x} className="text-text-2">✓ {x}</li>)}
                    {c.limitacoes.map((x) => <li key={x} className="text-warn">⚠ Dado faltante: {x}</li>)}
                  </ul>
                </details>
              )}
            </li>
          );
        })}</ul>
      )}
    </div>
  );
}
