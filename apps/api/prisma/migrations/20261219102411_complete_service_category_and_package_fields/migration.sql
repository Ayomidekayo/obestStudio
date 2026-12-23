-- AlterTable
ALTER TABLE "StudioPackage" ADD COLUMN     "discountEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "discountEndsAt" TIMESTAMP(3),
ADD COLUMN     "discountStartsAt" TIMESTAMP(3),
ADD COLUMN     "discountType" "DiscountType",
ADD COLUMN     "discountValue" INTEGER,
ADD COLUMN     "serviceCategoryId" UUID;

-- CreateTable
CREATE TABLE "StudioServiceCategory" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "description" TEXT,
    "imageUrl" TEXT,
    "startingPriceKobo" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudioServiceCategory_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StudioServiceCategory_slug_key" ON "StudioServiceCategory"("slug");

-- CreateIndex
CREATE INDEX "StudioServiceCategory_isActive_sortOrder_idx" ON "StudioServiceCategory"("isActive", "sortOrder");

-- AddForeignKey
ALTER TABLE "StudioPackage" ADD CONSTRAINT "StudioPackage_serviceCategoryId_fkey" FOREIGN KEY ("serviceCategoryId") REFERENCES "StudioServiceCategory"("id") ON DELETE SET NULL ON UPDATE CASCADE;
