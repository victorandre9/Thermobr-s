-- Design PR 10 (decisão D3): assinatura desenhada opcional na ciência. Aditiva: coluna anulável, sem backfill.
-- Para desfazer (nova migração): ALTER TABLE "relatorio_atendimento" DROP COLUMN "ciencia_assinatura";
ALTER TABLE "relatorio_atendimento" ADD COLUMN "ciencia_assinatura" text;