-- AlterEnum
ALTER TYPE "ReglementDemande" ADD VALUE 'EN_LIGNE';

-- AlterTable
ALTER TABLE "Paiement" ADD COLUMN     "demandeId" TEXT;

-- CreateIndex
CREATE INDEX "Paiement_demandeId_idx" ON "Paiement"("demandeId");

-- AddForeignKey
ALTER TABLE "Paiement" ADD CONSTRAINT "Paiement_demandeId_fkey" FOREIGN KEY ("demandeId") REFERENCES "DemandeCollecte"("id") ON DELETE SET NULL ON UPDATE CASCADE;


