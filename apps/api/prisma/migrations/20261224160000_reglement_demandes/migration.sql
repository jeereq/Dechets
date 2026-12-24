-- CreateEnum
CREATE TYPE "ReglementDemande" AS ENUM ('CREDIT', 'APRES_PASSAGE', 'FIN_DE_MOIS');

-- AlterTable
ALTER TABLE "DemandeCollecte" ADD COLUMN     "regleeLe" TIMESTAMP(3),
ADD COLUMN     "reglement" "ReglementDemande" NOT NULL DEFAULT 'CREDIT';

-- CreateIndex
CREATE INDEX "DemandeCollecte_menageId_regleeLe_idx" ON "DemandeCollecte"("menageId", "regleeLe");

-- Les demandes d'avant étaient toutes payées par le crédit, au moment de la demande.
UPDATE "DemandeCollecte" SET "regleeLe" = "creeLe" WHERE "reglement" = 'CREDIT';
