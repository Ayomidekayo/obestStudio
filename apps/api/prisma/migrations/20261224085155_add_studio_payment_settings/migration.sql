/*
  Warnings:

  - A unique constraint covering the columns `[receiptUploadTokenHash]` on the table `Payment` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "PaymentReceiptStatus" AS ENUM ('UPLOADING', 'SUBMITTED', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "Booking" ALTER COLUMN "paymentPlan" SET DEFAULT 'PAY_IN_FULL_NOW';

-- AlterTable
ALTER TABLE "Payment" ADD COLUMN     "receiptUploadTokenExpiresAt" TIMESTAMP(3),
ADD COLUMN     "receiptUploadTokenHash" TEXT;

-- CreateTable
CREATE TABLE "StudioPaymentSettings" (
    "id" TEXT NOT NULL,
    "bankName" TEXT NOT NULL,
    "accountName" TEXT NOT NULL,
    "accountNumber" TEXT NOT NULL,
    "instructions" TEXT,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioPaymentSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentReceipt" (
    "id" UUID NOT NULL,
    "paymentId" UUID NOT NULL,
    "storageKey" TEXT NOT NULL,
    "originalFileName" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "status" "PaymentReceiptStatus" NOT NULL DEFAULT 'UPLOADING',
    "transferReference" TEXT,
    "transferDate" TIMESTAMP(3),
    "transferAmountKobo" INTEGER,
    "customerNote" TEXT,
    "rejectionReason" TEXT,
    "reviewedById" UUID,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PaymentReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StudioPaymentSettings_updatedById_idx" ON "StudioPaymentSettings"("updatedById");

-- CreateIndex
CREATE UNIQUE INDEX "PaymentReceipt_storageKey_key" ON "PaymentReceipt"("storageKey");

-- CreateIndex
CREATE INDEX "PaymentReceipt_paymentId_createdAt_idx" ON "PaymentReceipt"("paymentId", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentReceipt_status_createdAt_idx" ON "PaymentReceipt"("status", "createdAt");

-- CreateIndex
CREATE INDEX "PaymentReceipt_reviewedById_reviewedAt_idx" ON "PaymentReceipt"("reviewedById", "reviewedAt");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_receiptUploadTokenHash_key" ON "Payment"("receiptUploadTokenHash");

-- AddForeignKey
ALTER TABLE "StudioPaymentSettings" ADD CONSTRAINT "StudioPaymentSettings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentReceipt" ADD CONSTRAINT "PaymentReceipt_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
