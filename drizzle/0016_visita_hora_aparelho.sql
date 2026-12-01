-- Design PR 12 (decisão D2): hora do celular nos registros feitos sem internet. Aditiva: colunas anuláveis, sem backfill.
-- Para desfazer (nova migração): ALTER TABLE "visita" DROP COLUMN "a_caminho_aparelho_em"; ALTER TABLE "visita" DROP COLUMN "checkin_aparelho_em";
ALTER TABLE "visita" ADD COLUMN "a_caminho_aparelho_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "visita" ADD COLUMN "checkin_aparelho_em" timestamp with time zone;