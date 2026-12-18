-- I2: storage persistente de documentos no banco (driver db).
-- Aditivo: tabela nova; documentos antigos em disco efêmero não são migrados.

-- CreateTable
CREATE TABLE "DocumentBlob" (
    "storageKey" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "sha256" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DocumentBlob_pkey" PRIMARY KEY ("storageKey")
);
