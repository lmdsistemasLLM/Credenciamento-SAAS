ALTER TABLE "eventos"
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'active',
ADD COLUMN "event_mode" TEXT NOT NULL DEFAULT 'in_person',
ADD COLUMN "postal_code" TEXT,
ADD COLUMN "address_line" TEXT,
ADD COLUMN "address_number" TEXT,
ADD COLUMN "district" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "state" TEXT,
ADD COLUMN "online_url" TEXT,
ADD COLUMN "registrations_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "registration_starts_at" TIMESTAMP(3),
ADD COLUMN "registration_ends_at" TIMESTAMP(3),
ADD COLUMN "participant_limit" INTEGER,
ADD COLUMN "auto_approve_registrations" BOOLEAN NOT NULL DEFAULT false;

UPDATE "eventos"
SET "status" = CASE
  WHEN "is_active" = false THEN 'draft'
  WHEN "ends_at" IS NOT NULL AND "ends_at" < CURRENT_TIMESTAMP THEN 'closed'
  ELSE 'active'
END;

