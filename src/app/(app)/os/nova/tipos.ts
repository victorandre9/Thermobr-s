/** Formato do envio da Nova OS (tela única) para acaoCriarOSCompleta. */
export interface PayloadOSCompleta {
  os: { origem: string; clienteId: string; localId?: string | null; contatoId?: string | null; descricao?: string; prioridade?: string; observacoes?: string | null; contratoId?: string | null; osOrigemId?: string | null; equipamentos?: string[]; aprovada?: boolean; tipoServicoId?: string | null; competencias?: string[]; qtdProfissionais?: number };
  kit?: Array<{ materialId: string; quantidade: string }>;
  instrucoes?: string | null;
  agenda?: { dia: string; horaInicio: string; horaFim: string; profissionais: string[]; responsavelId?: string | null; veiculoId?: string | null; ferramentas?: string[] } | null;
}
