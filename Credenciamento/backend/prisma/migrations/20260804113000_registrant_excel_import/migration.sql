ALTER TABLE "credenciados"
ADD COLUMN "source" TEXT NOT NULL DEFAULT 'public_form';

CREATE TABLE "import_jobs" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL,
    "tenant_id" INTEGER NOT NULL,
    "event_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "file_name" TEXT NOT NULL,
    "file_size" INTEGER NOT NULL,
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "valid_rows" INTEGER NOT NULL DEFAULT 0,
    "invalid_rows" INTEGER NOT NULL DEFAULT 0,
    "duplicate_rows" INTEGER NOT NULL DEFAULT 0,
    "imported_rows" INTEGER NOT NULL DEFAULT 0,
    "updated_rows" INTEGER NOT NULL DEFAULT 0,
    "skipped_rows" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'uploaded',
    "duplicate_policy" TEXT,
    "error_report_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "started_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    CONSTRAINT "import_jobs_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "import_job_rows" (
    "id" SERIAL NOT NULL,
    "import_job_id" INTEGER NOT NULL,
    "row_number" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "normalized_json" JSONB NOT NULL,
    "errors_json" JSONB,
    "duplicate_of_id" INTEGER,
    "registrant_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "import_job_rows_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "import_jobs_public_id_key" ON "import_jobs"("public_id");
CREATE INDEX "import_jobs_tenant_id_created_at_idx" ON "import_jobs"("tenant_id", "created_at");
CREATE INDEX "import_jobs_tenant_id_event_id_idx" ON "import_jobs"("tenant_id", "event_id");
CREATE UNIQUE INDEX "import_job_rows_import_job_id_row_number_key" ON "import_job_rows"("import_job_id", "row_number");
CREATE INDEX "import_job_rows_import_job_id_status_idx" ON "import_job_rows"("import_job_id", "status");

ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "import_jobs" ADD CONSTRAINT "import_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "import_job_rows" ADD CONSTRAINT "import_job_rows_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
