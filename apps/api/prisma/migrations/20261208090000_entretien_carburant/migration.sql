-- CreateEnum
CREATE TYPE "TypeEntretien" AS ENUM ('VIDANGE', 'PNEUS', 'FREINS', 'REVISION', 'REPARATION', 'AUTRE');

-- CreateTable
CREATE TABLE "Entretien" (
    "id" TEXT NOT NULL,
    "vehiculeId" TEXT NOT NULL,
    "type" "TypeEntretien" NOT NULL,
    "faitLe" DATE NOT NULL,
    "kilometrage" INTEGER,
    "cout" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "prochainKm" INTEGER,
    "prochaineDate" DATE,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Entretien_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AchatCarburant" (
    "id" TEXT NOT NULL,
    "vehiculeId" TEXT NOT NULL,
    "faitLe" DATE NOT NULL,
    "litres" DOUBLE PRECISION NOT NULL,
    "cout" INTEGER NOT NULL,
    "kilometrage" INTEGER,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AchatCarburant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Entretien_vehiculeId_faitLe_idx" ON "Entretien"("vehiculeId", "faitLe");

-- CreateIndex
CREATE INDEX "AchatCarburant_vehiculeId_faitLe_idx" ON "AchatCarburant"("vehiculeId", "faitLe");

-- AddForeignKey
ALTER TABLE "Entretien" ADD CONSTRAINT "Entretien_vehiculeId_fkey" FOREIGN KEY ("vehiculeId") REFERENCES "VehiculeParc"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AchatCarburant" ADD CONSTRAINT "AchatCarburant_vehiculeId_fkey" FOREIGN KEY ("vehiculeId") REFERENCES "VehiculeParc"("id") ON DELETE CASCADE ON UPDATE CASCADE;

