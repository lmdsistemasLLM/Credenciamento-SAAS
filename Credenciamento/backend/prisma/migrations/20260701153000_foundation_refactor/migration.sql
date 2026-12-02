CREATE EXTENSION IF NOT EXISTS "pgcrypto";

ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_tenantId_fkey";
ALTER TABLE "audit_logs" DROP CONSTRAINT IF EXISTS "audit_logs_usuarioId_fkey";
ALTER TABLE "checkins" DROP CONSTRAINT IF EXISTS "checkins_credenciadoId_fkey";
ALTER TABLE "checkins" DROP CONSTRAINT IF EXISTS "checkins_usuarioId_fkey";
ALTER TABLE "credenciados" DROP CONSTRAINT IF EXISTS "credenciados_eventoId_fkey";
ALTER TABLE "credenciados" DROP CONSTRAINT IF EXISTS "credenciados_formularioId_fkey";
ALTER TABLE "credenciados" DROP CONSTRAINT IF EXISTS "credenciados_tenantId_fkey";
ALTER TABLE "evento_layouts" DROP CONSTRAINT IF EXISTS "evento_layouts_eventoId_fkey";
ALTER TABLE "eventos" DROP CONSTRAINT IF EXISTS "eventos_tenantId_fkey";
ALTER TABLE "formularios" DROP CONSTRAINT IF EXISTS "formularios_eventoId_fkey";
ALTER TABLE "formularios" DROP CONSTRAINT IF EXISTS "formularios_tenantId_fkey";
ALTER TABLE "tenant_settings" DROP CONSTRAINT IF EXISTS "tenant_settings_tenantId_fkey";
ALTER TABLE "usuarios" DROP CONSTRAINT IF EXISTS "usuarios_roleId_fkey";
ALTER TABLE "usuarios" DROP CONSTRAINT IF EXISTS "usuarios_tenantId_fkey";

DROP INDEX IF EXISTS "evento_layouts_eventoId_key";
DROP INDEX IF EXISTS "roles_nome_key";
DROP INDEX IF EXISTS "tenant_settings_tenantId_key";
DROP INDEX IF EXISTS "tenants_dominio_key";
DROP INDEX IF EXISTS "tenants_subdominio_key";
DROP INDEX IF EXISTS "usuarios_email_key";

ALTER TABLE "audit_logs" RENAME COLUMN "acao" TO "action";
ALTER TABLE "audit_logs" RENAME COLUMN "entidade" TO "entity_name";
ALTER TABLE "audit_logs" RENAME COLUMN "dadosAnteriores" TO "before_data";
ALTER TABLE "audit_logs" RENAME COLUMN "dadosNovos" TO "after_data";
ALTER TABLE "audit_logs" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "audit_logs" RENAME COLUMN "usuarioId" TO "user_id";
ALTER TABLE "audit_logs" RENAME COLUMN "data" TO "created_at";
ALTER TABLE "audit_logs" ADD COLUMN "public_id" UUID;
ALTER TABLE "audit_logs" ADD COLUMN "session_id" INTEGER;
ALTER TABLE "audit_logs" ADD COLUMN "request_id" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "endpoint" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "http_method" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "status_code" INTEGER;
ALTER TABLE "audit_logs" ADD COLUMN "duration_ms" INTEGER;
ALTER TABLE "audit_logs" ADD COLUMN "user_agent" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "browser" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "operating_system" TEXT;
ALTER TABLE "audit_logs" ADD COLUMN "entity_public_id" TEXT;
UPDATE "audit_logs" SET "public_id" = gen_random_uuid() WHERE "public_id" IS NULL;
ALTER TABLE "audit_logs" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "audit_logs" ALTER COLUMN "public_id" SET NOT NULL;

ALTER TABLE "roles" RENAME COLUMN "nome" TO "name";
ALTER TABLE "roles" ADD COLUMN "public_id" UUID;
ALTER TABLE "roles" ADD COLUMN "slug" TEXT;
ALTER TABLE "roles" ADD COLUMN "description" TEXT;
ALTER TABLE "roles" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "roles" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "roles" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "roles" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "roles" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "roles" ADD COLUMN "deleted_by" INTEGER;
UPDATE "roles"
SET
  "public_id" = gen_random_uuid(),
  "slug" = CASE "name"
    WHEN 'Super Admin' THEN 'super-admin'
    WHEN 'Admin Empresa' THEN 'admin-empresa'
    WHEN 'Operador' THEN 'operador'
    WHEN 'Check-in' THEN 'check-in'
    WHEN 'Financeiro' THEN 'financeiro'
    WHEN 'Relatórios' THEN 'relatorios'
    WHEN 'Relatorios' THEN 'relatorios'
    ELSE lower(replace("name", ' ', '-'))
  END,
  "description" = COALESCE("description", "name"),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "roles" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "roles" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "roles" ALTER COLUMN "slug" SET NOT NULL;
ALTER TABLE "roles" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "roles" DROP COLUMN "permissoes";

ALTER TABLE "tenants" RENAME COLUMN "dominio" TO "custom_domain";
ALTER TABLE "tenants" RENAME COLUMN "subdominio" TO "subdomain";
ALTER TABLE "tenants" RENAME COLUMN "nome" TO "name";
ALTER TABLE "tenants" RENAME COLUMN "ativo" TO "is_active";
ALTER TABLE "tenants" RENAME COLUMN "criadoEm" TO "created_at";
ALTER TABLE "tenants" RENAME COLUMN "atualizadoEm" TO "updated_at";
ALTER TABLE "tenants" ADD COLUMN "public_id" UUID;
ALTER TABLE "tenants" ADD COLUMN "plan_code" TEXT;
ALTER TABLE "tenants" ADD COLUMN "plan_status" TEXT;
ALTER TABLE "tenants" ADD COLUMN "plan_expires_at" TIMESTAMP(3);
ALTER TABLE "tenants" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "tenants" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "tenants" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "tenants" ADD COLUMN "deleted_by" INTEGER;
UPDATE "tenants" SET "public_id" = gen_random_uuid() WHERE "public_id" IS NULL;
ALTER TABLE "tenants" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "tenants" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "tenants" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "tenant_settings" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "tenant_settings" RENAME COLUMN "identidadeVisual" TO "branding_settings";
ALTER TABLE "tenant_settings" RENAME COLUMN "logoUrl" TO "logo_url";
ALTER TABLE "tenant_settings" RENAME COLUMN "faviconUrl" TO "favicon_url";
ALTER TABLE "tenant_settings" RENAME COLUMN "textoRodape" TO "footer_text";
ALTER TABLE "tenant_settings" RENAME COLUMN "mostrarWhiteLabel" TO "show_white_label";
ALTER TABLE "tenant_settings" RENAME COLUMN "emailRemetente" TO "sender_email";
ALTER TABLE "tenant_settings" RENAME COLUMN "redesSociais" TO "social_links";
ALTER TABLE "tenant_settings" RENAME COLUMN "configuracoesGerais" TO "custom_settings";
ALTER TABLE "tenant_settings" ADD COLUMN "public_id" UUID;
ALTER TABLE "tenant_settings" ADD COLUMN "timezone" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "locale" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "currency" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "date_format" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "time_format" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "name_format" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "theme" TEXT;
ALTER TABLE "tenant_settings" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "tenant_settings" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "tenant_settings" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "tenant_settings" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "tenant_settings" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "tenant_settings" ADD COLUMN "deleted_by" INTEGER;
UPDATE "tenant_settings"
SET
  "public_id" = gen_random_uuid(),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "tenant_settings" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "tenant_settings" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "tenant_settings" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "tenant_settings" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "usuarios" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "usuarios" RENAME COLUMN "roleId" TO "role_id";
ALTER TABLE "usuarios" RENAME COLUMN "nome" TO "name";
ALTER TABLE "usuarios" RENAME COLUMN "senhaHash" TO "password_hash";
ALTER TABLE "usuarios" RENAME COLUMN "ativo" TO "is_active";
ALTER TABLE "usuarios" RENAME COLUMN "criadoEm" TO "created_at";
ALTER TABLE "usuarios" ADD COLUMN "public_id" UUID;
ALTER TABLE "usuarios" ADD COLUMN "last_login_at" TIMESTAMP(3);
ALTER TABLE "usuarios" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "usuarios" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "usuarios" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "usuarios" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "usuarios" ADD COLUMN "deleted_by" INTEGER;
UPDATE "usuarios"
SET
  "public_id" = gen_random_uuid(),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "usuarios" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "usuarios" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "usuarios" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "usuarios" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "eventos" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "eventos" RENAME COLUMN "nome" TO "name";
ALTER TABLE "eventos" RENAME COLUMN "descricao" TO "description";
ALTER TABLE "eventos" RENAME COLUMN "dataInicio" TO "starts_at";
ALTER TABLE "eventos" RENAME COLUMN "dataFim" TO "ends_at";
ALTER TABLE "eventos" RENAME COLUMN "ativo" TO "is_active";
ALTER TABLE "eventos" ADD COLUMN "public_id" UUID;
ALTER TABLE "eventos" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "eventos" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "eventos" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "eventos" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "eventos" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "eventos" ADD COLUMN "deleted_by" INTEGER;
UPDATE "eventos"
SET
  "public_id" = gen_random_uuid(),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "eventos" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "eventos" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "eventos" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "eventos" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "formularios" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "formularios" RENAME COLUMN "eventoId" TO "event_id";
ALTER TABLE "formularios" RENAME COLUMN "nome" TO "name";
ALTER TABLE "formularios" RENAME COLUMN "estruturaJson" TO "structure_json";
ALTER TABLE "formularios" RENAME COLUMN "ativo" TO "is_active";
ALTER TABLE "formularios" ADD COLUMN "public_id" UUID;
ALTER TABLE "formularios" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "formularios" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "formularios" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "formularios" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "formularios" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "formularios" ADD COLUMN "deleted_by" INTEGER;
UPDATE "formularios"
SET
  "public_id" = gen_random_uuid(),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "formularios" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "formularios" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "formularios" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "formularios" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "credenciados" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "credenciados" RENAME COLUMN "eventoId" TO "event_id";
ALTER TABLE "credenciados" RENAME COLUMN "formularioId" TO "form_id";
ALTER TABLE "credenciados" RENAME COLUMN "dadosJson" TO "data_json";
ALTER TABLE "credenciados" RENAME COLUMN "dataCadastro" TO "registered_at";
ALTER TABLE "credenciados" ADD COLUMN "public_id" UUID;
ALTER TABLE "credenciados" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "credenciados" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "credenciados" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "credenciados" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "credenciados" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "credenciados" ADD COLUMN "deleted_by" INTEGER;
UPDATE "credenciados"
SET
  "public_id" = gen_random_uuid(),
  "created_at" = COALESCE("registered_at", CURRENT_TIMESTAMP),
  "updated_at" = COALESCE("registered_at", CURRENT_TIMESTAMP)
WHERE "public_id" IS NULL;
ALTER TABLE "credenciados" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "credenciados" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "credenciados" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "credenciados" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "credenciados" ALTER COLUMN "status" SET DEFAULT 'pending';

ALTER TABLE "evento_layouts" RENAME COLUMN "eventoId" TO "event_id";
ALTER TABLE "evento_layouts" RENAME COLUMN "tenantId" TO "tenant_id";
ALTER TABLE "evento_layouts" RENAME COLUMN "configuracaoCMS" TO "configuration";
ALTER TABLE "evento_layouts" ADD COLUMN "public_id" UUID;
ALTER TABLE "evento_layouts" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "evento_layouts" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "evento_layouts" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "evento_layouts" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "evento_layouts" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "evento_layouts" ADD COLUMN "deleted_by" INTEGER;
UPDATE "evento_layouts"
SET
  "public_id" = gen_random_uuid(),
  "updated_at" = CURRENT_TIMESTAMP
WHERE "public_id" IS NULL;
ALTER TABLE "evento_layouts" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "evento_layouts" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "evento_layouts" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "evento_layouts" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "checkins" RENAME COLUMN "credenciadoId" TO "registrant_id";
ALTER TABLE "checkins" RENAME COLUMN "usuarioId" TO "user_id";
ALTER TABLE "checkins" RENAME COLUMN "dataHora" TO "checked_in_at";
ALTER TABLE "checkins" ADD COLUMN "public_id" UUID;
ALTER TABLE "checkins" ADD COLUMN "tenant_id" INTEGER;
ALTER TABLE "checkins" ADD COLUMN "event_id" INTEGER;
ALTER TABLE "checkins" ADD COLUMN "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "checkins" ADD COLUMN "updated_at" TIMESTAMP(3);
ALTER TABLE "checkins" ADD COLUMN "deleted_at" TIMESTAMP(3);
ALTER TABLE "checkins" ADD COLUMN "created_by" INTEGER;
ALTER TABLE "checkins" ADD COLUMN "updated_by" INTEGER;
ALTER TABLE "checkins" ADD COLUMN "deleted_by" INTEGER;
UPDATE "checkins" c
SET
  "tenant_id" = r."tenant_id",
  "event_id" = r."event_id",
  "public_id" = gen_random_uuid(),
  "created_at" = COALESCE(c."checked_in_at", CURRENT_TIMESTAMP),
  "updated_at" = COALESCE(c."checked_in_at", CURRENT_TIMESTAMP)
FROM "credenciados" r
WHERE c."registrant_id" = r."id";
ALTER TABLE "checkins" ALTER COLUMN "public_id" SET DEFAULT gen_random_uuid();
ALTER TABLE "checkins" ALTER COLUMN "public_id" SET NOT NULL;
ALTER TABLE "checkins" ALTER COLUMN "tenant_id" SET NOT NULL;
ALTER TABLE "checkins" ALTER COLUMN "event_id" SET NOT NULL;
ALTER TABLE "checkins" ALTER COLUMN "updated_at" SET NOT NULL;
ALTER TABLE "checkins" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

CREATE TABLE "permissions" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "created_by" INTEGER,
    "updated_by" INTEGER,
    "deleted_by" INTEGER,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "role_permissions" (
    "id" SERIAL NOT NULL,
    "role_id" INTEGER NOT NULL,
    "permission_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "user_sessions" (
    "id" SERIAL NOT NULL,
    "public_id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "tenant_id" INTEGER,
    "user_id" INTEGER NOT NULL,
    "refresh_token_hash" TEXT NOT NULL,
    "device" TEXT,
    "browser" TEXT,
    "operating_system" TEXT,
    "ip" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deleted_at" TIMESTAMP(3),
    "created_by" INTEGER,
    "updated_by" INTEGER,
    "deleted_by" INTEGER,
    "last_activity" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "permissions_public_id_key" ON "permissions"("public_id");
CREATE UNIQUE INDEX "permissions_code_key" ON "permissions"("code");
CREATE UNIQUE INDEX "role_permissions_role_id_permission_id_key" ON "role_permissions"("role_id", "permission_id");
CREATE UNIQUE INDEX "user_sessions_public_id_key" ON "user_sessions"("public_id");
CREATE UNIQUE INDEX "user_sessions_refresh_token_hash_key" ON "user_sessions"("refresh_token_hash");
CREATE INDEX "user_sessions_tenant_id_idx" ON "user_sessions"("tenant_id");
CREATE INDEX "user_sessions_user_id_idx" ON "user_sessions"("user_id");

CREATE UNIQUE INDEX "audit_logs_public_id_key" ON "audit_logs"("public_id");
CREATE INDEX "audit_logs_request_id_idx" ON "audit_logs"("request_id");
CREATE UNIQUE INDEX "checkins_public_id_key" ON "checkins"("public_id");
CREATE UNIQUE INDEX "credenciados_public_id_key" ON "credenciados"("public_id");
CREATE UNIQUE INDEX "evento_layouts_public_id_key" ON "evento_layouts"("public_id");
CREATE UNIQUE INDEX "evento_layouts_event_id_key" ON "evento_layouts"("event_id");
CREATE UNIQUE INDEX "eventos_public_id_key" ON "eventos"("public_id");
CREATE UNIQUE INDEX "formularios_public_id_key" ON "formularios"("public_id");
CREATE UNIQUE INDEX "roles_public_id_key" ON "roles"("public_id");
CREATE UNIQUE INDEX "roles_slug_key" ON "roles"("slug");
CREATE UNIQUE INDEX "tenant_settings_public_id_key" ON "tenant_settings"("public_id");
CREATE UNIQUE INDEX "tenant_settings_tenant_id_key" ON "tenant_settings"("tenant_id");
CREATE UNIQUE INDEX "tenants_public_id_key" ON "tenants"("public_id");
CREATE UNIQUE INDEX "tenants_custom_domain_key" ON "tenants"("custom_domain");
CREATE UNIQUE INDEX "tenants_subdomain_key" ON "tenants"("subdomain");
CREATE UNIQUE INDEX "usuarios_public_id_key" ON "usuarios"("public_id");
CREATE INDEX "usuarios_email_idx" ON "usuarios"("email");
CREATE UNIQUE INDEX "usuarios_tenant_id_email_key" ON "usuarios"("tenant_id", "email");

ALTER TABLE "tenant_settings" ADD CONSTRAINT "tenant_settings_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "usuarios" ADD CONSTRAINT "usuarios_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "eventos" ADD CONSTRAINT "eventos_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "evento_layouts" ADD CONSTRAINT "evento_layouts_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "evento_layouts" ADD CONSTRAINT "evento_layouts_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "formularios" ADD CONSTRAINT "formularios_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "formularios" ADD CONSTRAINT "formularios_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credenciados" ADD CONSTRAINT "credenciados_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credenciados" ADD CONSTRAINT "credenciados_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "credenciados" ADD CONSTRAINT "credenciados_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "formularios"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "eventos"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_registrant_id_fkey" FOREIGN KEY ("registrant_id") REFERENCES "credenciados"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "usuarios"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "user_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
