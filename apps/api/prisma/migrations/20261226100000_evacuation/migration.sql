-- CreateEnum
CREATE TYPE "TriDechets" AS ENUM ('TRIES', 'EN_VRAC');

-- AlterTable
ALTER TABLE "Passage" ADD COLUMN     "poidsKg" DOUBLE PRECISION,
ADD COLUMN     "tri" "TriDechets";
