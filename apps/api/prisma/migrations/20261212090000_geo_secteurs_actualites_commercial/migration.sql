-- CreateEnum
CREATE TYPE "SourcePosition" AS ENUM ('AGENT', 'ABONNE', 'BUREAU');

-- AlterEnum
ALTER TYPE "RoleAffectation" ADD VALUE 'COMMERCIAL';

-- AlterTable
ALTER TABLE "Equipe" ADD COLUMN     "avenues" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "quartiers" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Menage" ADD COLUMN     "inscritParId" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "positionLe" TIMESTAMP(3),
ADD COLUMN     "positionSource" "SourcePosition";

-- CreateTable
CREATE TABLE "Publication" (
    "id" TEXT NOT NULL,
    "titre" TEXT NOT NULL,
    "texte" TEXT NOT NULL,
    "titreEn" TEXT,
    "texteEn" TEXT,
    "photo" TEXT,
    "publiee" BOOLEAN NOT NULL DEFAULT false,
    "publieLe" TIMESTAMP(3),
    "surSite" BOOLEAN NOT NULL DEFAULT true,
    "pourAbonnes" BOOLEAN NOT NULL DEFAULT true,
    "pourEquipes" BOOLEAN NOT NULL DEFAULT false,
    "auteur" TEXT,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Publication_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Publication_publiee_publieLe_idx" ON "Publication"("publiee", "publieLe");

-- AddForeignKey
ALTER TABLE "Menage" ADD CONSTRAINT "Menage_inscritParId_fkey" FOREIGN KEY ("inscritParId") REFERENCES "Personnel"("id") ON DELETE SET NULL ON UPDATE CASCADE;

