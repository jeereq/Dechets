-- AlterTable
ALTER TABLE "Passage" ADD COLUMN     "natures" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateTable
CREATE TABLE "NatureDechet" (
    "id" TEXT NOT NULL,
    "nomFr" TEXT NOT NULL,
    "nomEn" TEXT,
    "descriptionFr" TEXT,
    "descriptionEn" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NatureDechet_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "NatureDechet_nomFr_key" ON "NatureDechet"("nomFr");
