-- Dados das empresas recebidos do License Control (sincronizacao de licencas)
ALTER TABLE "tenants"
  ADD COLUMN "cnpj" TEXT,
  ADD COLUMN "legal_name" TEXT,
  ADD COLUMN "license_control_tenant_id" TEXT,
  ADD COLUMN "license_status" TEXT,
  ADD COLUMN "license_active" BOOLEAN,
  ADD COLUMN "license_valid_until" TIMESTAMP(3),
  ADD COLUMN "license_group_id" TEXT,
  ADD COLUMN "license_group_name" TEXT,
  ADD COLUMN "license_updated_at" TIMESTAMP(3),
  ADD COLUMN "license_synced_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "tenants_license_control_tenant_id_key" ON "tenants"("license_control_tenant_id");
CREATE INDEX "tenants_cnpj_idx" ON "tenants"("cnpj");
