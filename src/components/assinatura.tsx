"use client";
import { useRef, useState } from "react";
import { Eraser } from "lucide-react";

/**
 * Assinatura desenhada OPCIONAL (D3): dedo ou caneta num quadro 300 × 120. Envia só o caminho (M/L) em `name`.
 * Nome + "cliente confirma" já valem sem ela; ciência não é aprovação.
 */
export function QuadroAssinatura({ name = "assinatura" }: { name?: string }) {
  const [d, setD] = useState("");
  const desenhando = useRef(false);
  const ref = useRef<SVGSVGElement>(null);
  const ponto = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return `${Math.round(((e.clientX - r.left) / r.width) * 300)} ${Math.round(((e.clientY - r.top) / r.height) * 120)}`;
  };
  return (
    <div>
      <div className="flex items-center justify-between"><span className="label" id="ass-rot">Assinatura (opcional)</span>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setD("")} disabled={!d}><Eraser size={16} aria-hidden="true" />Limpar</button></div>
      <svg ref={ref} viewBox="0 0 300 120" role="img" aria-labelledby="ass-rot" aria-describedby="ass-dica"
        className="h-32 w-full touch-none rounded-card border border-line-control bg-surface"
        onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); desenhando.current = true; setD((x) => `${x} M${ponto(e)}`.trim()); }}
        onPointerMove={(e) => { if (desenhando.current) setD((x) => `${x} L${ponto(e)}`); }}
        onPointerUp={() => { desenhando.current = false; }} onPointerLeave={() => { desenhando.current = false; }}>
        <line x1="20" y1="95" x2="280" y2="95" stroke="currentColor" className="text-line" strokeWidth="1" />
        {d && <path d={d} fill="none" stroke="currentColor" className="text-navy" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />}
      </svg>
      <p id="ass-dica" className="hint">Opcional: o nome de quem acompanhou já registra a ciência. Ciência não é aprovação de valores.</p>
      <input type="hidden" name={name} value={d} />
    </div>
  );
}
