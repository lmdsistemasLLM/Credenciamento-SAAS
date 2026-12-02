ALTER TABLE "credenciados"
ADD COLUMN IF NOT EXISTS "document_type" TEXT,
ADD COLUMN IF NOT EXISTS "cpf" TEXT,
ADD COLUMN IF NOT EXISTS "cnpj" TEXT,
ADD COLUMN IF NOT EXISTS "state" TEXT;

UPDATE "credenciados"
SET
  "document_type" = COALESCE(
    "document_type",
    NULLIF(COALESCE("normalized_json"->>'document_type', ''), '')
  ),
  "cpf" = COALESCE(
    "cpf",
    NULLIF(COALESCE("normalized_json"->>'cpf', ''), '')
  ),
  "cnpj" = COALESCE(
    "cnpj",
    NULLIF(COALESCE("normalized_json"->>'cnpj', ''), '')
  ),
  "state" = COALESCE(
    "state",
    NULLIF(
      COALESCE(
        "normalized_json"->>'state',
        "normalized_json"->>'uf'
      ),
      ''
    )
  );

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_cpf_idx"
  ON "credenciados"("tenant_id", "event_id", "cpf");

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_cnpj_idx"
  ON "credenciados"("tenant_id", "event_id", "cnpj");
