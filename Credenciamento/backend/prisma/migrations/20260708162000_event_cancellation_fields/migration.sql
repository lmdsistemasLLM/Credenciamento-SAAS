ALTER TABLE "eventos"
ADD COLUMN "cancel_reason" TEXT,
ADD COLUMN "cancel_internal_note" TEXT,
ADD COLUMN "cancelled_at" TIMESTAMP(3),
ADD COLUMN "cancelled_by" INTEGER;

