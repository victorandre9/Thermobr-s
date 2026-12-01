-- Design PR 8 (decisão D1): "a caminho" é um campo novo; a situação da visita não muda.
-- Aditiva: coluna anulável, sem default nem backfill (sem reescrita da tabela).
-- Para desfazer (nova migração): ALTER TABLE "visita" DROP COLUMN "a_caminho_em";
ALTER TABLE "visita" ADD COLUMN "a_caminho_em" timestamp with time zone;