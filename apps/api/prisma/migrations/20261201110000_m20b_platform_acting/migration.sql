-- M20b: platform admins can work inside a tenant with full access.

-- The tenant's hidden "FLUX platform" user: staff of the tenant (never a client user), one per tenant.
ALTER TABLE "users" ADD COLUMN "is_platform_proxy" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "users" ADD CONSTRAINT "users_platform_proxy_chk"
    CHECK (NOT "is_platform_proxy" OR ("tenant_id" IS NOT NULL AND "client_id" IS NULL));
CREATE UNIQUE INDEX "users_platform_proxy_per_tenant_key" ON "users" ("tenant_id") WHERE "is_platform_proxy";

-- The tenant a platform admin's session is working inside.
ALTER TABLE "sessions" ADD COLUMN "acting_tenant_id" UUID;
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_acting_tenant_id_fkey"
    FOREIGN KEY ("acting_tenant_id") REFERENCES "tenants"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "sessions_acting_tenant_id_idx" ON "sessions" ("acting_tenant_id");
