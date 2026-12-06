-- CreateEnum
CREATE TYPE "StatutVehicule" AS ENUM ('DISPONIBLE', 'EN_PANNE', 'EN_ENTRETIEN', 'HORS_SERVICE');

-- CreateEnum
CREATE TYPE "RoleAffectation" AS ENUM ('SUPERVISEUR', 'CHAUFFEUR', 'EBOUEUR');

-- CreateTable
CREATE TABLE "VehiculeParc" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "plaque" TEXT,
    "type" "Vehicule" NOT NULL DEFAULT 'TRICYCLE',
    "capaciteSacs" INTEGER,
    "statut" "StatutVehicule" NOT NULL DEFAULT 'DISPONIBLE',
    "note" TEXT,
    "assuranceLe" DATE,
    "controleLe" DATE,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VehiculeParc_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Affectation" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "equipeId" TEXT NOT NULL,
    "vehiculeId" TEXT,
    "publieLe" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Affectation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AffectationMembre" (
    "id" TEXT NOT NULL,
    "affectationId" TEXT NOT NULL,
    "personnelId" TEXT NOT NULL,
    "role" "RoleAffectation" NOT NULL,
    "date" DATE NOT NULL,
    "prevenuLe" TIMESTAMP(3),

    CONSTRAINT "AffectationMembre_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VehiculeParc_nom_key" ON "VehiculeParc"("nom");

-- CreateIndex
CREATE UNIQUE INDEX "VehiculeParc_plaque_key" ON "VehiculeParc"("plaque");

-- CreateIndex
CREATE INDEX "Affectation_date_idx" ON "Affectation"("date");

-- CreateIndex
CREATE UNIQUE INDEX "Affectation_date_equipeId_key" ON "Affectation"("date", "equipeId");

-- CreateIndex
CREATE UNIQUE INDEX "Affectation_date_vehiculeId_key" ON "Affectation"("date", "vehiculeId");

-- CreateIndex
CREATE INDEX "AffectationMembre_affectationId_idx" ON "AffectationMembre"("affectationId");

-- CreateIndex
CREATE UNIQUE INDEX "AffectationMembre_date_personnelId_key" ON "AffectationMembre"("date", "personnelId");

-- AddForeignKey
ALTER TABLE "Affectation" ADD CONSTRAINT "Affectation_equipeId_fkey" FOREIGN KEY ("equipeId") REFERENCES "Equipe"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Affectation" ADD CONSTRAINT "Affectation_vehiculeId_fkey" FOREIGN KEY ("vehiculeId") REFERENCES "VehiculeParc"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffectationMembre" ADD CONSTRAINT "AffectationMembre_affectationId_fkey" FOREIGN KEY ("affectationId") REFERENCES "Affectation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AffectationMembre" ADD CONSTRAINT "AffectationMembre_personnelId_fkey" FOREIGN KEY ("personnelId") REFERENCES "Personnel"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

