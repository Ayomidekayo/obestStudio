-- AlterTable
ALTER TABLE "EditingReview" ADD COLUMN     "taskItemId" UUID;

-- CreateIndex
CREATE INDEX "EditingReview_taskItemId_createdAt_idx" ON "EditingReview"("taskItemId", "createdAt");

-- AddForeignKey
ALTER TABLE "EditingReview" ADD CONSTRAINT "EditingReview_taskItemId_fkey" FOREIGN KEY ("taskItemId") REFERENCES "EditingTaskItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
