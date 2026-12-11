-- M25: A vessel's flag (country) and port of registry (port), chosen from the platform-wide
-- countries and ports (M24). Countries and ports that vessels use cannot be deleted (RESTRICT);
-- the super admin deactivates them instead. Whether the port is in the flag country is checked by
-- the API when a vessel is saved.

-- AlterTable
ALTER TABLE "vessels" ADD COLUMN "flag_country_id" UUID,
ADD COLUMN "registry_port_id" UUID;

-- CreateIndex
CREATE INDEX "vessels_flag_country_id_idx" ON "vessels"("flag_country_id");

-- CreateIndex
CREATE INDEX "vessels_registry_port_id_idx" ON "vessels"("registry_port_id");

-- AddForeignKey
ALTER TABLE "vessels" ADD CONSTRAINT "vessels_flag_country_id_fkey" FOREIGN KEY ("flag_country_id") REFERENCES "countries"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vessels" ADD CONSTRAINT "vessels_registry_port_id_fkey" FOREIGN KEY ("registry_port_id") REFERENCES "ports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
