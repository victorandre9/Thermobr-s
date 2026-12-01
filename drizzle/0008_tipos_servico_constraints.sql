-- Tipo de serviço: limites de bom senso e kit com quantidade positiva.
ALTER TABLE "tipo_servico" ADD CONSTRAINT "tipo_servico_qtd_prof_ck" CHECK ("qtd_profissionais" BETWEEN 1 AND 10);
--> statement-breakpoint
ALTER TABLE "tipo_servico" ADD CONSTRAINT "tipo_servico_duracao_ck" CHECK ("duracao_min" BETWEEN 15 AND 1440);
--> statement-breakpoint
ALTER TABLE "tipo_servico" ADD CONSTRAINT "tipo_servico_nome_ck" CHECK (btrim("nome") <> '');
--> statement-breakpoint
ALTER TABLE "tipo_servico_kit_item" ADD CONSTRAINT "tipo_servico_kit_qtd_ck" CHECK ("quantidade" > 0);
