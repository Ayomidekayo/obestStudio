-- CreateTable
CREATE TABLE "PhotoDeliveryLink" (
    "id" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "clientId" UUID NOT NULL,
    "createdById" UUID NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastAccessedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PhotoDeliveryLink_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PhotoDeliveryItem" (
    "id" UUID NOT NULL,
    "deliveryId" UUID NOT NULL,
    "revisionId" UUID NOT NULL,
    "fileNameSnapshot" TEXT NOT NULL,
    "mimeTypeSnapshot" TEXT NOT NULL,
    "sizeBytesSnapshot" INTEGER NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "downloadRequests" INTEGER NOT NULL DEFAULT 0,
    "lastDownloadRequestedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotoDeliveryItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhotoDeliveryLink_tokenHash_key" ON "PhotoDeliveryLink"("tokenHash");

-- CreateIndex
CREATE INDEX "PhotoDeliveryLink_bookingId_createdAt_idx" ON "PhotoDeliveryLink"("bookingId", "createdAt");

-- CreateIndex
CREATE INDEX "PhotoDeliveryLink_clientId_createdAt_idx" ON "PhotoDeliveryLink"("clientId", "createdAt");

-- CreateIndex
CREATE INDEX "PhotoDeliveryLink_expiresAt_revokedAt_idx" ON "PhotoDeliveryLink"("expiresAt", "revokedAt");

-- CreateIndex
CREATE INDEX "PhotoDeliveryItem_deliveryId_sortOrder_idx" ON "PhotoDeliveryItem"("deliveryId", "sortOrder");

-- CreateIndex
CREATE INDEX "PhotoDeliveryItem_revisionId_idx" ON "PhotoDeliveryItem"("revisionId");

-- CreateIndex
CREATE UNIQUE INDEX "PhotoDeliveryItem_deliveryId_revisionId_key" ON "PhotoDeliveryItem"("deliveryId", "revisionId");

-- AddForeignKey
ALTER TABLE "PhotoDeliveryLink" ADD CONSTRAINT "PhotoDeliveryLink_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoDeliveryLink" ADD CONSTRAINT "PhotoDeliveryLink_clientId_fkey" FOREIGN KEY ("clientId") REFERENCES "Client"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoDeliveryLink" ADD CONSTRAINT "PhotoDeliveryLink_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoDeliveryItem" ADD CONSTRAINT "PhotoDeliveryItem_deliveryId_fkey" FOREIGN KEY ("deliveryId") REFERENCES "PhotoDeliveryLink"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoDeliveryItem" ADD CONSTRAINT "PhotoDeliveryItem_revisionId_fkey" FOREIGN KEY ("revisionId") REFERENCES "EditingRevision"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
