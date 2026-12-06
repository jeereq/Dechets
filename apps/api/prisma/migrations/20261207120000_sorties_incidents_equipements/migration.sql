-- CreateEnum
CREATE TYPE "NiveauCarburant" AS ENUM ('VIDE', 'QUART', 'MOITIE', 'TROIS_QUARTS', 'PLEIN');

-- CreateEnum
CREATE TYPE "TypeIncident" AS ENUM ('PANNE', 'ACCIDENT', 'EQUIPEMENT', 'AUTRE');

-- CreateEnum
CREATE TYPE "StatutIncident" AS ENUM ('OUVERT', 'RESOLU');

-- CreateEnum
CREATE TYPE "CategorieEquipement" AS ENUM ('EPI', 'OUTIL');

-- CreateEnum
CREATE TYPE "IssueDotation" AS ENUM ('RENDU', 'PERDU', 'ABIME');

-- AlterTable
ALTER TABLE "VehiculeParc" ADD COLUMN     "kilometrage" INTEGER;

-- CreateTable
CREATE TABLE "Sortie" (
    "id" TEXT NOT NULL,
    "affectationId" TEXT NOT NULL,
    "kmDepart" INTEGER,
    "carburantDepart" "NiveauCarburant",
    "checklist" JSONB,
    "departLe" TIMESTAMP(3),
    "departParId" TEXT,
    "kmRetour" INTEGER,
    "carburantRetour" "NiveauCarburant",
    "litresAjoutes" DOUBLE PRECISION,
    "retourLe" TIMESTAMP(3),
    "retourParId" TEXT,
    "remarque" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Sortie_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Incident" (
    "id" TEXT NOT NULL,
    "type" "TypeIncident" NOT NULL,
    "description" TEXT NOT NULL,
    "vehiculeId" TEXT,
    "equipeId" TEXT,
    "signaleParId" TEXT NOT NULL,
    "vehiculeBloque" BOOLEAN NOT NULL DEFAULT false,
    "statut" "StatutIncident" NOT NULL DEFAULT 'OUVERT',
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resoluLe" TIMESTAMP(3),
    "resoluParId" TEXT,
    "noteResolution" TEXT,

    CONSTRAINT "Incident_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TypeEquipement" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "categorie" "CategorieEquipement" NOT NULL DEFAULT 'EPI',
    "quantiteTotale" INTEGER NOT NULL DEFAULT 0,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TypeEquipement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Dotation" (
    "id" TEXT NOT NULL,
    "typeId" TEXT NOT NULL,
    "personnelId" TEXT NOT NULL,
    "quantite" INTEGER NOT NULL DEFAULT 1,
    "remisLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "confirmeLe" TIMESTAMP(3),
    "renduLe" TIMESTAMP(3),
    "issue" "IssueDotation",
    "note" TEXT,

    CONSTRAINT "Dotation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Sortie_affectationId_key" ON "Sortie"("affectationId");

-- CreateIndex
CREATE INDEX "Incident_statut_idx" ON "Incident"("statut");

-- CreateIndex
CREATE INDEX "Incident_vehiculeId_idx" ON "Incident"("vehiculeId");

-- CreateIndex
CREATE UNIQUE INDEX "TypeEquipement_nom_key" ON "TypeEquipement"("nom");

-- CreateIndex
CREATE INDEX "Dotation_personnelId_idx" ON "Dotation"("personnelId");

-- CreateIndex
CREATE INDEX "Dotation_typeId_idx" ON "Dotation"("typeId");

-- AddForeignKey
ALTER TABLE "Sortie" ADD CONSTRAINT "Sortie_affectationId_fkey" FOREIGN KEY ("affectationId") REFERENCES "Affectation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sortie" ADD CONSTRAINT "Sortie_departParId_fkey" FOREIGN KEY ("departParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sortie" ADD CONSTRAINT "Sortie_retourParId_fkey" FOREIGN KEY ("retourParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_vehiculeId_fkey" FOREIGN KEY ("vehiculeId") REFERENCES "VehiculeParc"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_equipeId_fkey" FOREIGN KEY ("equipeId") REFERENCES "Equipe"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_signaleParId_fkey" FOREIGN KEY ("signaleParId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Incident" ADD CONSTRAINT "Incident_resoluParId_fkey" FOREIGN KEY ("resoluParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dotation" ADD CONSTRAINT "Dotation_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "TypeEquipement"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Dotation" ADD CONSTRAINT "Dotation_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

