-- CreateEnum
CREATE TYPE "CategorieFonds" AS ENUM ('CARBURANT', 'REPARATION', 'MATERIEL', 'AVANCE_SALAIRE', 'PRIME', 'TRANSPORT', 'AUTRE');

-- CreateEnum
CREATE TYPE "OrigineFonds" AS ENUM ('TERRAIN', 'GESTION');

-- CreateEnum
CREATE TYPE "StatutDemandeFonds" AS ENUM ('DEMANDEE', 'ACCORDEE', 'PAYEE', 'REFUSEE', 'ANNULEE');

-- CreateEnum
CREATE TYPE "ModeFonds" AS ENUM ('ESPECES', 'MOBILE_MONEY');

-- AlterTable
ALTER TABLE "Versement" ADD COLUMN     "demandeFondsId" TEXT;

-- CreateTable
CREATE TABLE "DemandeFonds" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "personnelId" TEXT NOT NULL,
    "categorie" "CategorieFonds" NOT NULL,
    "montant" DOUBLE PRECISION NOT NULL,
    "devise" TEXT NOT NULL,
    "motif" TEXT NOT NULL,
    "origine" "OrigineFonds" NOT NULL DEFAULT 'TERRAIN',
    "statut" "StatutDemandeFonds" NOT NULL DEFAULT 'DEMANDEE',
    "modePaiement" "ModeFonds",
    "reponse" TEXT,
    "decideParId" TEXT,
    "decideLe" TIMESTAMP(3),
    "payeeLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DemandeFonds_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "DemandeFonds_reference_key" ON "DemandeFonds"("reference");

-- CreateIndex
CREATE INDEX "DemandeFonds_statut_idx" ON "DemandeFonds"("statut");

-- CreateIndex
CREATE INDEX "DemandeFonds_personnelId_creeLe_idx" ON "DemandeFonds"("personnelId", "creeLe");

-- CreateIndex
CREATE INDEX "Versement_demandeFondsId_idx" ON "Versement"("demandeFondsId");

-- AddForeignKey
ALTER TABLE "Versement" ADD CONSTRAINT "Versement_demandeFondsId_fkey" FOREIGN KEY ("demandeFondsId") REFERENCES "DemandeFonds"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeFonds" ADD CONSTRAINT "DemandeFonds_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DemandeFonds" ADD CONSTRAINT "DemandeFonds_decideParId_fkey" FOREIGN KEY ("decideParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;


