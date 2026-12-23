-- CreateEnum
CREATE TYPE "ReglementVente" AS ENUM ('ESPECES', 'CREDIT');

-- AlterEnum


ALTER TYPE "CategorieEquipement" ADD VALUE 'TENUE';
ALTER TYPE "CategorieEquipement" ADD VALUE 'FOURNITURE';

-- AlterEnum
ALTER TYPE "ObjetPaiement" ADD VALUE 'FOURNITURE';

-- AlterTable
ALTER TABLE "Personnel" ADD COLUMN     "activitesVuesLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Publication" ADD COLUMN     "video" TEXT;

-- AlterTable
ALTER TABLE "TypeEquipement" ADD COLUMN     "prix" INTEGER;

-- CreateTable
CREATE TABLE "Vente" (
    "id" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "menageId" TEXT NOT NULL,
    "quantite" INTEGER NOT NULL,
    "prixUnitaire" INTEGER NOT NULL,
    "montant" INTEGER NOT NULL,
    "reglement" "ReglementVente" NOT NULL,
    "paiementId" TEXT,
    "agentId" TEXT NOT NULL,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Activite" (
    "id" TEXT NOT NULL,
    "auteurId" TEXT,
    "auteurNom" TEXT NOT NULL,
    "domaine" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "detail" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Activite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Vente_paiementId_key" ON "Vente"("paiementId");

-- CreateIndex
CREATE INDEX "Vente_menageId_idx" ON "Vente"("menageId");

-- CreateIndex
CREATE INDEX "Vente_creeLe_idx" ON "Vente"("creeLe");

-- CreateIndex
CREATE INDEX "Activite_creeLe_idx" ON "Activite"("creeLe");

-- AddForeignKey
ALTER TABLE "Vente" ADD CONSTRAINT "Vente_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "TypeEquipement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vente" ADD CONSTRAINT "Vente_menageId_fkey" FOREIGN KEY ("menageId") REFERENCES "Menage"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vente" ADD CONSTRAINT "Vente_paiementId_fkey" FOREIGN KEY ("paiementId") REFERENCES "Paiement"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Vente" ADD CONSTRAINT "Vente_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Activite" ADD CONSTRAINT "Activite_auteurId_fkey" FOREIGN KEY ("auteurId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;
