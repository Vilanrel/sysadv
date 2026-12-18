-- I1: temperatura/origem no CRM e etiquetas de processos.
-- Aditivo e retrocompatível: colunas com default, tabelas novas.

-- CreateEnum
CREATE TYPE "CrmTemperature" AS ENUM ('HOT', 'WARM', 'COLD');

-- CreateEnum
CREATE TYPE "CrmOrigin" AS ENUM ('REFERRAL', 'WEBSITE', 'WHATSAPP', 'INSTAGRAM', 'GOOGLE', 'EVENT', 'EXISTING_CLIENT', 'OTHER');

-- AlterTable
ALTER TABLE "CrmOpportunity" ADD COLUMN "temperature" "CrmTemperature" NOT NULL DEFAULT 'WARM',
ADD COLUMN "origin" "CrmOrigin" NOT NULL DEFAULT 'OTHER';

-- CreateIndex
CREATE INDEX "CrmOpportunity_organizationId_temperature_updatedAt_idx" ON "CrmOpportunity"("organizationId", "temperature", "updatedAt");

-- CreateIndex
CREATE INDEX "CrmOpportunity_organizationId_origin_updatedAt_idx" ON "CrmOpportunity"("organizationId", "origin", "updatedAt");

-- CreateTable
CREATE TABLE "ProcessTag" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT NOT NULL DEFAULT '#64748b',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProcessTag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LegalProcessTag" (
    "processId" TEXT NOT NULL,
    "tagId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LegalProcessTag_pkey" PRIMARY KEY ("processId","tagId")
);

-- CreateIndex
CREATE INDEX "ProcessTag_organizationId_name_idx" ON "ProcessTag"("organizationId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessTag_organizationId_name_key" ON "ProcessTag"("organizationId", "name");

-- CreateIndex
CREATE INDEX "LegalProcessTag_organizationId_tagId_idx" ON "LegalProcessTag"("organizationId", "tagId");

-- CreateIndex
CREATE INDEX "LegalProcessTag_tagId_idx" ON "LegalProcessTag"("tagId");

-- AddForeignKey
ALTER TABLE "ProcessTag" ADD CONSTRAINT "ProcessTag_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalProcessTag" ADD CONSTRAINT "LegalProcessTag_processId_fkey" FOREIGN KEY ("processId") REFERENCES "LegalProcess"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LegalProcessTag" ADD CONSTRAINT "LegalProcessTag_tagId_fkey" FOREIGN KEY ("tagId") REFERENCES "ProcessTag"("id") ON DELETE CASCADE ON UPDATE CASCADE;
