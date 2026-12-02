ALTER TABLE "eventos"
ADD COLUMN "address_json" JSONB,
ADD COLUMN "contact_json" JSONB;

ALTER TABLE "credenciados"
ADD COLUMN "checkin_token" UUID;

UPDATE "credenciados"
SET "checkin_token" = gen_random_uuid()
WHERE "checkin_token" IS NULL;

ALTER TABLE "credenciados"
ALTER COLUMN "checkin_token" SET DEFAULT gen_random_uuid(),
ALTER COLUMN "checkin_token" SET NOT NULL;

CREATE UNIQUE INDEX "credenciados_checkin_token_key" ON "credenciados"("checkin_token");

ALTER TABLE "checkins"
ADD COLUMN "device" TEXT,
ADD COLUMN "source" TEXT,
ADD COLUMN "printed_label" BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE "totem_settings" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" INTEGER NOT NULL,
    "event_id" INTEGER NOT NULL,
    "layout_json" JSONB NOT NULL,
    "use_label_print" BOOLEAN NOT NULL DEFAULT false,
    "label_config_json" JSONB,
    "printer_config_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "deleted_at" TIMESTAMP(3),
    "created_by" INTEGER,
    "updated_by" INTEGER,
    "deleted_by" INTEGER,

    CONSTRAINT "totem_settings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "totem_settings_public_id_key" ON "totem_settings"("public_id");
CREATE UNIQUE INDEX "totem_settings_event_id_key" ON "totem_settings"("event_id");

ALTER TABLE "totem_settings"
ADD CONSTRAINT "totem_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "totem_settings"
ADD CONSTRAINT "totem_settings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
