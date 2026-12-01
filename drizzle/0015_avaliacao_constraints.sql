-- Design PR 11: regras no banco para a página do cliente (tabelas novas, sem dados existentes).
ALTER TABLE "avaliacao_atendimento" ADD CONSTRAINT "avaliacao_nota_1a5" CHECK ("nota" BETWEEN 1 AND 5);--> statement-breakpoint
ALTER TABLE "avaliacao_atendimento" ADD CONSTRAINT "avaliacao_comentario_tam" CHECK ("comentario" IS NULL OR char_length("comentario") <= 500);--> statement-breakpoint
-- no máximo um link ativo (não revogado) por visita
CREATE UNIQUE INDEX "link_cliente_ativo_uq" ON "link_cliente" ("visita_id") WHERE "revogado_em" IS NULL;
