-- CreateEnum
CREATE TYPE "TypeBeneficiaire" AS ENUM ('ABONNE', 'PERSONNEL', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutVersement" AS ENUM ('EN_ATTENTE', 'VERSE', 'ECHEC', 'INCERTAIN');

-- AlterEnum
ALTER TYPE "StatutPaiement" ADD VALUE 'A_VERIFIER';

-- AlterTable
ALTER TABLE "Menage" ADD COLUMN     "telephoneModifieLe" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Paiement" ADD COLUMN     "flexpayMessage" TEXT;

-- AlterTable
ALTER TABLE "Personnel" ADD COLUMN     "telephoneModifieLe" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "Versement" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "beneficiaire" "TypeBeneficiaire" NOT NULL,
    "menageId" TEXT,
    "personnelId" TEXT,
    "nom" TEXT NOT NULL,
    "telephone" TEXT NOT NULL,
    "montant" DOUBLE PRECISION NOT NULL,
    "devise" TEXT NOT NULL,
    "francs" INTEGER NOT NULL,
    "motif" TEXT NOT NULL,
    "rembourseCredit" BOOLEAN NOT NULL DEFAULT false,
    "statut" "StatutVersement" NOT NULL DEFAULT 'EN_ATTENTE',
    "flexpayOrderNumber" TEXT,
    "message" TEXT,
    "demandeParId" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Versement_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Versement_reference_key" ON "Versement"("reference");

-- CreateIndex
CREATE UNIQUE INDEX "Versement_flexpayOrderNumber_key" ON "Versement"("flexpayOrderNumber");

-- CreateIndex
CREATE INDEX "Versement_statut_idx" ON "Versement"("statut");

-- AddForeignKey
ALTER TABLE "Versement" ADD CONSTRAINT "Versement_menageId_fkey" FOREIGN KEY ("menageId") REFERENCES "Menage"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Versement" ADD CONSTRAINT "Versement_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Versement" ADD CONSTRAINT "Versement_demandeParId_fkey" FOREIGN KEY ("demandeParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- La base interdit elle-même de payer deux fois la même chose : une seule tentative en attente, incertaine ou versée par source.
CREATE UNIQUE INDEX "Versement_source_une_fois" ON "Versement" ("source") WHERE "statut" IN ('EN_ATTENTE', 'INCERTAIN', 'VERSE');
