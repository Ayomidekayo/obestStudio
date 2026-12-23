-- CreateTable
CREATE TABLE "PhotoUploadIntent" (
    "id" UUID NOT NULL,
    "sessionId" UUID NOT NULL,
    "bookingId" UUID NOT NULL,
    "uploadedById" UUID NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "finalStorageKey" TEXT,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PhotoUploadIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PhotoUploadIntent_storageKey_key" ON "PhotoUploadIntent"("storageKey");

-- CreateIndex
CREATE UNIQUE INDEX "PhotoUploadIntent_finalStorageKey_key" ON "PhotoUploadIntent"("finalStorageKey");

-- CreateIndex
CREATE INDEX "PhotoUploadIntent_sessionId_createdAt_idx" ON "PhotoUploadIntent"("sessionId", "createdAt");

-- CreateIndex
CREATE INDEX "PhotoUploadIntent_uploadedById_expiresAt_idx" ON "PhotoUploadIntent"("uploadedById", "expiresAt");

-- CreateIndex
CREATE INDEX "PhotoUploadIntent_bookingId_createdAt_idx" ON "PhotoUploadIntent"("bookingId", "createdAt");

-- AddForeignKey
ALTER TABLE "PhotoUploadIntent" ADD CONSTRAINT "PhotoUploadIntent_sessionId_fkey" FOREIGN KEY ("sessionId") REFERENCES "PhotographySession"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoUploadIntent" ADD CONSTRAINT "PhotoUploadIntent_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "Booking"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PhotoUploadIntent" ADD CONSTRAINT "PhotoUploadIntent_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
