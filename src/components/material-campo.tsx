"use client";
import { useState } from "react";
import { Minus, Plus } from "lucide-react";
import { formatQtd, fromMilli } from "@/lib/quantidade";

/** Linha de material com − / + (56px). Quantidade em milésimos; envia `q:<materialId>` com o valor decimal. */
export function LinhaQtd({ materialId, nome, unidade, sugerido, comigo, passo, noKit }: { materialId: string; nome: string; unidade: string; sugerido: number; comigo: number; passo: number; noKit: boolean }) {
  const [q, setQ] = useState(sugerido);
  const max = comigo;
  const id = `q-${materialId}`;
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={id} className="text-campo-md font-semibold text-navy">{nome}</label>
        <span className="text-campo-sm text-text-2">{noKit ? "do kit · " : ""}comigo {formatQtd(fromMilli(BigInt(comigo)), unidade)}</span>
      </div>
      <div className="mt-2 grid grid-cols-[56px_1fr_56px] items-center gap-2">
        <button type="button" className="btn btn-ghost btn-campo !px-0" aria-label={`Diminuir ${nome}`} disabled={q <= 0} onClick={() => setQ((x) => Math.max(0, x - passo))}><Minus size={22} aria-hidden="true" /></button>
        <output id={id} aria-live="polite" className="text-center text-campo-lg font-bold tabular-nums text-navy">{formatQtd(fromMilli(BigInt(q)), unidade)}</output>
        <button type="button" className="btn btn-ghost btn-campo !px-0" aria-label={`Aumentar ${nome}`} disabled={q >= max} onClick={() => setQ((x) => Math.min(max, x + passo))}><Plus size={22} aria-hidden="true" /></button>
      </div>
      <input type="hidden" name={`q:${materialId}`} value={fromMilli(BigInt(q))} />
    </li>
  );
}
