-- AlterEnum
ALTER TYPE "BookingStatus" ADD VALUE 'RECEIVED';

-- AlterTable
ALTER TABLE "Booking" ALTER COLUMN "status" SET DEFAULT 'RECEIVED';
