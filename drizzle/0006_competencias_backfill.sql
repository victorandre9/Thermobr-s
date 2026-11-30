-- Competências viram lista fechada (catálogo por empresa).
-- 1) Código sempre em minúsculas, sem espaços nas pontas, não vazio.
ALTER TABLE "competencia" ADD CONSTRAINT "competencia_codigo_normalizado" CHECK ("codigo" = lower(btrim("codigo")) AND "codigo" <> '');
--> statement-breakpoint
-- 2) Normaliza os dados existentes (aprovado: Q7) — minúsculas, sem vazios e sem repetição.
UPDATE "profissional" p SET "competencias" = coalesce((
  SELECT jsonb_agg(DISTINCT lower(btrim(x))) FROM jsonb_array_elements_text(p."competencias") x WHERE btrim(x) <> ''
), '[]'::jsonb)
WHERE jsonb_typeof(p."competencias") = 'array' AND jsonb_array_length(p."competencias") > 0;
--> statement-breakpoint
UPDATE "ordem_servico" o SET "competencias_exigidas" = coalesce((
  SELECT jsonb_agg(DISTINCT lower(btrim(x))) FROM jsonb_array_elements_text(o."competencias_exigidas") x WHERE btrim(x) <> ''
), '[]'::jsonb)
WHERE jsonb_typeof(o."competencias_exigidas") = 'array' AND jsonb_array_length(o."competencias_exigidas") > 0;
--> statement-breakpoint
-- 3) Preenche o catálogo com o que já é usado (só insere; erros de digitação podem ser desativados depois).
INSERT INTO "competencia" ("empresa_id", "codigo", "nome")
SELECT DISTINCT empresa_id, codigo, codigo FROM (
  SELECT p."empresa_id", x AS codigo FROM "profissional" p, jsonb_array_elements_text(p."competencias") x
  UNION
  SELECT o."empresa_id", x AS codigo FROM "ordem_servico" o, jsonb_array_elements_text(o."competencias_exigidas") x
) t WHERE codigo <> ''
ON CONFLICT ("empresa_id", "codigo") DO NOTHING;
