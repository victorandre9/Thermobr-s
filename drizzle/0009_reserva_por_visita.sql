ALTER TABLE "visita" ADD CONSTRAINT "visita_id_os_uq" UNIQUE("id","os_id");--> statement-breakpoint
ALTER TABLE "material_reserva" ADD COLUMN "visita_id" uuid;--> statement-breakpoint
ALTER TABLE "material_reserva" ADD CONSTRAINT "mat_reserva_visita_os_fk" FOREIGN KEY ("visita_id","os_id") REFERENCES "public"."visita"("id","os_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "mat_reserva_visita_ativa_uq" ON "material_reserva" USING btree ("visita_id","material_id","posicao_id") WHERE situacao = 'ativa' and visita_id is not null;--> statement-breakpoint
CREATE INDEX "mat_reserva_os_idx" ON "material_reserva" USING btree ("os_id","situacao");
