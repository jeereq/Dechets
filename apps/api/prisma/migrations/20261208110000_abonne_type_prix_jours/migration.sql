-- AlterTable
ALTER TABLE "Menage" ADD COLUMN     "evacuationsParSemaine" INTEGER,
ADD COLUMN     "joursPassage" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
ADD COLUMN     "prix" DOUBLE PRECISION,
ADD COLUMN     "prixDevise" TEXT,
ADD COLUMN     "quartier" TEXT,
ADD COLUMN     "tarifId" TEXT,
ADD COLUMN     "typeAbonne" TEXT;

-- AddForeignKey
ALTER TABLE "Menage" ADD CONSTRAINT "Menage_tarifId_fkey" FOREIGN KEY ("tarifId") REFERENCES "Tarif"("id") ON DELETE SET NULL ON UPDATE CASCADE;

