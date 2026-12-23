-- CreateEnum
CREATE TYPE "SitePageSectionType" AS ENUM ('HERO', 'INTRO', 'TEXT', 'IMAGE_TEXT', 'CTA', 'SERVICE_GRID', 'PACKAGE_GRID', 'GALLERY', 'TESTIMONIALS', 'FAQ', 'CONTACT');

-- CreateTable
CREATE TABLE "SitePage" (
    "id" UUID NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "metaTitle" TEXT,
    "metaDescription" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SitePage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SitePageSection" (
    "id" UUID NOT NULL,
    "pageId" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "type" "SitePageSectionType" NOT NULL,
    "eyebrow" TEXT,
    "heading" TEXT,
    "subheading" TEXT,
    "body" TEXT,
    "imageUrl" TEXT,
    "buttonLabel" TEXT,
    "buttonUrl" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "isVisible" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SitePageSection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SitePage_slug_key" ON "SitePage"("slug");

-- CreateIndex
CREATE INDEX "SitePage_isPublished_updatedAt_idx" ON "SitePage"("isPublished", "updatedAt");

-- CreateIndex
CREATE INDEX "SitePageSection_pageId_isVisible_sortOrder_idx" ON "SitePageSection"("pageId", "isVisible", "sortOrder");

-- CreateIndex
CREATE UNIQUE INDEX "SitePageSection_pageId_key_key" ON "SitePageSection"("pageId", "key");

-- AddForeignKey
ALTER TABLE "SitePageSection" ADD CONSTRAINT "SitePageSection_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "SitePage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
