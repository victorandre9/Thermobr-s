"use client";
import { useEffect, useId, useState } from "react";
import { Search } from "lucide-react";

type Achado = { id: string; nome: string; detalhe: string };

/** Busca de cliente por nome, telefone, documento ou endereço. Escolher preenche o cliente da OS. */
export function BuscaCliente({ onEscolher }: { onEscolher: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Achado[] | null>(null);
  const [erro, setErro] = useState("");
  const id = useId();
  useEffect(() => {
    const t = q.trim();
    if (t.length < 2) { setRes(null); setErro(""); return; }
    setErro("");
    const ctrl = new AbortController();
    const h = setTimeout(() => {
      fetch(`/api/clientes/busca?q=${encodeURIComponent(t)}`, { signal: ctrl.signal, cache: "no-store" })
        .then((r) => (r.ok ? r.json() : Promise.reject())).then((r: Achado[]) => { setRes(r); setErro(""); })
        .catch((e) => { if ((e as Error)?.name !== "AbortError") { setRes(null); setErro("Não foi possível buscar agora. Tente de novo."); } });
    }, 250);
    return () => { clearTimeout(h); ctrl.abort(); };
  }, [q]);
  return (
    <div className="sm:col-span-2">
      <label htmlFor={`${id}-q`} className="label">Buscar cliente</label>
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input id={`${id}-q`} type="search" value={q} onChange={(e) => setQ(e.target.value)} className="input min-h-toque !pl-10" placeholder="Nome, telefone, CPF/CNPJ ou endereço" autoComplete="off" aria-describedby={`${id}-st`} />
      </div>
      <p id={`${id}-st`} role="status" className="hint">{erro || (res === null ? "" : res.length === 0 ? "Nenhum cliente encontrado." : `${res.length} cliente(s) encontrado(s).`)}</p>
      {res && res.length > 0 && (
        <ul className="mt-1 divide-y divide-line overflow-hidden rounded-card border border-line-control bg-surface" aria-label="Clientes encontrados">
          {res.map((c) => (
            <li key={c.id}><button type="button" className="flex min-h-toque w-full flex-col items-start px-3 py-2 text-left hover:bg-ice-faint" onClick={() => { onEscolher(c.id); setQ(""); setRes(null); }}>
              <span className="font-semibold text-navy">{c.nome}</span>{c.detalhe && <span className="text-[13px] text-text-2">{c.detalhe}</span>}
            </button></li>
          ))}
        </ul>
      )}
    </div>
  );
}
