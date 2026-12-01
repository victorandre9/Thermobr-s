/** "Por quê" em uma linha (design PR 4): o impedimento, se houver; senão os 2 primeiros motivos (+N). */
export function resumoPorque(c: { elegivel: boolean; impedimentos: string[]; motivos: string[] }): string {
  if (!c.elegivel && c.impedimentos.length) return c.impedimentos[0] + (c.impedimentos.length > 1 ? ` (+${c.impedimentos.length - 1})` : "");
  if (!c.motivos.length) return "Sem critérios a destacar";
  return c.motivos.slice(0, 2).join(" · ") + (c.motivos.length > 2 ? ` · +${c.motivos.length - 2}` : "");
}
