-- CreateTable
CREATE TABLE "license_config" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL,
    "license_api_url" TEXT NOT NULL,
    "license_key" TEXT NOT NULL,
    "license_cnpj" TEXT NOT NULL,
    "license_project_slug" TEXT NOT NULL,
    "license_cache_encryption_key" TEXT NOT NULL,
    "license_offline_max_hours" INTEGER NOT NULL DEFAULT 72,
    "environment" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "license_config_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_data" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL,
    "license_key" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "token" TEXT,
    "expires_at" TIMESTAMP(3),
    "effective_block_at" TIMESTAMP(3),
    "grace_days" INTEGER,
    "last_online_validation" TIMESTAMP(3),
    "last_known_status" TEXT,
    "offline_until" TIMESTAMP(3),
    "last_local_check_at" TIMESTAMP(3),
    "clock_tampered_at" TIMESTAMP(3),
    "raw_response" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "license_data_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "license_logs" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL,
    "event_type" TEXT NOT NULL,
    "status" TEXT,
    "source" TEXT NOT NULL DEFAULT 'system',
    "message" TEXT,
    "details" JSONB,
    "request_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "license_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "license_config_public_id_key" ON "license_config"("public_id");

-- CreateIndex
CREATE UNIQUE INDEX "license_config_license_key_key" ON "license_config"("license_key");

-- CreateIndex
CREATE UNIQUE INDEX "license_data_public_id_key" ON "license_data"("public_id");

-- CreateIndex
CREATE UNIQUE INDEX "license_data_license_key_key" ON "license_data"("license_key");

-- CreateIndex
CREATE UNIQUE INDEX "license_logs_public_id_key" ON "license_logs"("public_id");

-- CreateIndex
CREATE INDEX "license_logs_event_type_idx" ON "license_logs"("event_type");

-- CreateIndex
CREATE INDEX "license_logs_created_at_idx" ON "license_logs"("created_at");
