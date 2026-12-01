-- Design PR 11 (D4/D5): tabelas novas (só acrescenta). Para desfazer: DROP TABLE "avaliacao_atendimento"; DROP TABLE "link_cliente";
CREATE TABLE "avaliacao_atendimento" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"visita_id" uuid NOT NULL,
	"link_id" uuid,
	"nota" smallint NOT NULL,
	"comentario" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "link_cliente" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"visita_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expira_em" timestamp with time zone NOT NULL,
	"revogado_em" timestamp with time zone,
	"usado_em" timestamp with time zone,
	"criado_por" uuid NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "avaliacao_atendimento" ADD CONSTRAINT "avaliacao_atendimento_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao_atendimento" ADD CONSTRAINT "avaliacao_atendimento_visita_id_visita_id_fk" FOREIGN KEY ("visita_id") REFERENCES "public"."visita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "avaliacao_atendimento" ADD CONSTRAINT "avaliacao_atendimento_link_id_link_cliente_id_fk" FOREIGN KEY ("link_id") REFERENCES "public"."link_cliente"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cliente" ADD CONSTRAINT "link_cliente_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cliente" ADD CONSTRAINT "link_cliente_visita_id_visita_id_fk" FOREIGN KEY ("visita_id") REFERENCES "public"."visita"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "link_cliente" ADD CONSTRAINT "link_cliente_criado_por_usuario_id_fk" FOREIGN KEY ("criado_por") REFERENCES "public"."usuario"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "avaliacao_visita_uq" ON "avaliacao_atendimento" USING btree ("visita_id");--> statement-breakpoint
CREATE UNIQUE INDEX "link_cliente_token_uq" ON "link_cliente" USING btree ("token_hash");--> statement-breakpoint
CREATE INDEX "link_cliente_visita_idx" ON "link_cliente" USING btree ("visita_id");