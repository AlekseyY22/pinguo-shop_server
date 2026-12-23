/*
  Warnings:

  - You are about to drop the column `isEnabled` on the `delivery_method` table. All the data in the column will be lost.
  - You are about to drop the column `isEnabled` on the `payment_method` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "delivery_method" DROP COLUMN "isEnabled",
ADD COLUMN     "is_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "payment_method" DROP COLUMN "isEnabled",
ADD COLUMN     "is_enabled" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "user" ALTER COLUMN "picture" DROP NOT NULL,
ALTER COLUMN "picture" DROP DEFAULT;
