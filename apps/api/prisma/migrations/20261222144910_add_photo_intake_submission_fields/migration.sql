-- CreateEnum
CREATE TYPE "PhotoIntakeStatus" AS ENUM ('NOT_STARTED', 'UPLOADING', 'SUBMITTED');

-- AlterTable
ALTER TABLE "EditingTask" ADD COLUMN     "actualDurationSeconds" INTEGER,
ADD COLUMN     "expectedDurationMinutes" INTEGER;

-- AlterTable
ALTER TABLE "PhotographySession" ADD COLUMN     "actualDurationSeconds" INTEGER,
ADD COLUMN     "assignedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "expectedDurationMinutes" INTEGER,
ADD COLUMN     "photoIntakeStatus" "PhotoIntakeStatus" NOT NULL DEFAULT 'NOT_STARTED',
ADD COLUMN     "photoUploadSubmittedAt" TIMESTAMP(3),
ADD COLUMN     "shootCompletedAt" TIMESTAMP(3);
