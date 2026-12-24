-- AlterTable
ALTER TABLE "StudioPackage" ADD COLUMN     "durationMinutes" INTEGER NOT NULL DEFAULT 60;

-- AlterTable
ALTER TABLE "StudioPaymentSettings" ADD COLUMN     "isLocked" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "lockedAt" TIMESTAMP(3),
ADD COLUMN     "lockedById" UUID;

-- CreateIndex
CREATE INDEX "StudioPaymentSettings_lockedById_idx" ON "StudioPaymentSettings"("lockedById");

-- AddForeignKey
ALTER TABLE "StudioPaymentSettings" ADD CONSTRAINT "StudioPaymentSettings_lockedById_fkey" FOREIGN KEY ("lockedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
