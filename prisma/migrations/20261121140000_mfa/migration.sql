BEGIN;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "mfaChallengeAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mfaChallengeExpiresAt" TIMESTAMP(3),
ADD COLUMN     "mfaChallengeHash" TEXT,
ADD COLUMN     "mfaLastStep" INTEGER,
ADD COLUMN     "mfaPendingSecret" TEXT,
ADD COLUMN     "mfaRecoveryHashes" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Session" ADD COLUMN "authVersion" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "mfaVerifiedAt" TIMESTAMP(3);

COMMIT;
