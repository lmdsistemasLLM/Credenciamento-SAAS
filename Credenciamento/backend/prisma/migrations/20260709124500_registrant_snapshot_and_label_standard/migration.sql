ALTER TABLE "credenciados"
ADD COLUMN IF NOT EXISTS "normalized_json" JSONB,
ADD COLUMN IF NOT EXISTS "document" TEXT,
ADD COLUMN IF NOT EXISTS "phone" TEXT,
ADD COLUMN IF NOT EXISTS "email" TEXT,
ADD COLUMN IF NOT EXISTS "name" TEXT,
ADD COLUMN IF NOT EXISTS "company" TEXT,
ADD COLUMN IF NOT EXISTS "city" TEXT;

UPDATE "credenciados"
SET
  "normalized_json" = COALESCE(
    "normalized_json",
    CASE
      WHEN jsonb_typeof("data_json") = 'object' AND ("data_json" ? 'normalized')
        THEN "data_json"->'normalized'
      WHEN jsonb_typeof("data_json") = 'object' AND NOT ("data_json" ? 'fields')
        THEN "data_json"
      ELSE NULL
    END
  ),
  "name" = COALESCE(
    "name",
    NULLIF(
      COALESCE(
        "data_json"->>'nome_completo',
        "data_json"->>'nome',
        "data_json"->>'name'
      ),
      ''
    )
  ),
  "document" = COALESCE(
    "document",
    NULLIF(
      regexp_replace(
        COALESCE(
          "data_json"->>'cpf',
          "data_json"->>'cnpj',
          "data_json"->>'documento',
          "data_json"->>'document',
          "data_json"->>'cpf_cnpj'
        ),
        '[^0-9]',
        '',
        'g'
      ),
      ''
    )
  ),
  "phone" = COALESCE(
    "phone",
    NULLIF(
      regexp_replace(
        COALESCE(
          "data_json"->>'telefone',
          "data_json"->>'celular',
          "data_json"->>'whatsapp',
          "data_json"->>'phone'
        ),
        '[^0-9]',
        '',
        'g'
      ),
      ''
    )
  ),
  "email" = COALESCE(
    "email",
    NULLIF(
      lower(
        COALESCE(
          "data_json"->>'email',
          "data_json"->>'e-mail'
        )
      ),
      ''
    )
  ),
  "company" = COALESCE(
    "company",
    NULLIF(
      COALESCE(
        "data_json"->>'empresa',
        "data_json"->>'company',
        "data_json"->>'organizacao'
      ),
      ''
    )
  ),
  "city" = COALESCE(
    "city",
    NULLIF(
      COALESCE(
        "data_json"->>'cidade',
        "data_json"->>'city',
        "data_json"->>'municipio'
      ),
      ''
    )
  );

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_document_idx"
  ON "credenciados"("tenant_id", "event_id", "document");

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_phone_idx"
  ON "credenciados"("tenant_id", "event_id", "phone");

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_email_idx"
  ON "credenciados"("tenant_id", "event_id", "email");

CREATE INDEX IF NOT EXISTS "credenciados_tenant_id_event_id_name_idx"
  ON "credenciados"("tenant_id", "event_id", "name");
