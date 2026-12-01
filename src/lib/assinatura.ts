/** Assinatura desenhada (design PR 10, D3): caminho SVG só com M/L e números, num quadro 300 × 120. */
export const MAX_ASSINATURA = 20000; // caracteres
const PADRAO = /^(?:[ML]-?\d{1,4}(?:\.\d{1,2})? -?\d{1,4}(?:\.\d{1,2})?\s*)+$/;
export function assinaturaValida(d: string | null | undefined): boolean {
  if (!d) return false;
  const t = d.trim();
  return t.length <= MAX_ASSINATURA && PADRAO.test(t) && /L/.test(t);
}
