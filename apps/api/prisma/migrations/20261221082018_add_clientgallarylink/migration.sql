/*
  Warnings:

  - A unique constraint covering the columns `[previewStorageKey]` on the table `PhotoAsset` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PhotoPreviewStatus" AS ENUM ('PENDING', 'READY', 'UNSUPPORTED', 'FAILED');

-- AlterTable
ALTER TABLE "PhotoAsset" ADD COLUMN     "previewError" TEXT,
ADD COLUMN     "previewGeneratedAt" TIMESTAMP(3),
ADD COLUMN     "previewStatus" "PhotoPreviewStatus" NOT NULL DEFAULT 'PENDING',
ADD COLUMN     "previewStorageKey" TEXT;

-- AlterTable
ALTER TABLE "PhotographySession" ADD COLUMN     "durationMinutes" INTEGER NOT NULL DEFAULT 60;

-- CreateTable
CREATE TABLE "ClientGalleryLink" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "selectionLimit" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ClientGalleryLink_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ClientGalleryLink_tokenHash_key" ON "ClientGalleryLink"("tokenHash");

-- CreateIndex
CREATE INDEX "ClientGalleryLink_bookingId_createdAt_idx" ON "ClientGalleryLink"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "ClientGalleryLink_clientId_expiresAt_idx" ON "ClientGalleryLink"("clientId", "expiresAt");

-- CreateIndex
CREATE INDEX "ClientGalleryLink_expiresAt_revokedAt_idx" ON "ClientGalleryLink"("expiresAt", "revokedAt");

-- CreateIndex
CREATE UNIQUE INDEX "PhotoAsset_previewStorageKey_key" ON "PhotoAsset"("previewStorageKey");

-- AddForeignKey
ALTER TABLE "ClientGalleryLink" ADD CONSTRAINT "ClientGalleryLink_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientGalleryLink" ADD CONSTRAINT "ClientGalleryLink_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ClientGalleryLink" ADD CONSTRAINT "ClientGalleryLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
