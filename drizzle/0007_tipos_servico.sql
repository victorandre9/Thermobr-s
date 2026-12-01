CREATE TABLE "tipo_servico" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"empresa_id" uuid NOT NULL,
	"nome" text NOT NULL,
	"competencias" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"qtd_profissionais" smallint DEFAULT 1 NOT NULL,
	"duracao_min" integer DEFAULT 120 NOT NULL,
	"ativo" boolean DEFAULT true NOT NULL,
	"versao" integer DEFAULT 0 NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tipo_servico_kit_item" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tipo_servico_id" uuid NOT NULL,
	"material_id" uuid NOT NULL,
	"quantidade" numeric(14, 3) NOT NULL,
	"ordem" smallint DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ordem_servico" ADD COLUMN "tipo_servico_id" uuid;--> statement-breakpoint
ALTER TABLE "tipo_servico" ADD CONSTRAINT "tipo_servico_empresa_id_empresa_id_fk" FOREIGN KEY ("empresa_id") REFERENCES "public"."empresa"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tipo_servico_kit_item" ADD CONSTRAINT "tipo_servico_kit_item_tipo_servico_id_tipo_servico_id_fk" FOREIGN KEY ("tipo_servico_id") REFERENCES "public"."tipo_servico"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tipo_servico_kit_item" ADD CONSTRAINT "tipo_servico_kit_item_material_id_material_id_fk" FOREIGN KEY ("material_id") REFERENCES "public"."material"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "tipo_servico_nome_uq" ON "tipo_servico" USING btree ("empresa_id",lower("nome"));--> statement-breakpoint
CREATE UNIQUE INDEX "tipo_servico_kit_uq" ON "tipo_servico_kit_item" USING btree ("tipo_servico_id","material_id");--> statement-breakpoint
ALTER TABLE "ordem_servico" ADD CONSTRAINT "ordem_servico_tipo_servico_id_tipo_servico_id_fk" FOREIGN KEY ("tipo_servico_id") REFERENCES "public"."tipo_servico"("id") ON DELETE no action ON UPDATE no action;