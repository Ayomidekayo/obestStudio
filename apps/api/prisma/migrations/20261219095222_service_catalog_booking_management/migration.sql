-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "categoryNameSnapshot" TEXT,
ADD COLUMN     "couponDiscountKobo" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "packageDiscountKobo" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "serviceLocation" TEXT;

-- CreateIndex
CREATE INDEX "StudioPackage_category_isActive_sortOrder_idx" ON "StudioPackage"("category", "isActive", "sortOrder");
