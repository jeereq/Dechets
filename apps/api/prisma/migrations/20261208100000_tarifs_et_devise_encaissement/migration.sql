-- AlterTable
ALTER TABLE "Paiement" ADD COLUMN     "deviseCode" TEXT,
ADD COLUMN     "montantDevise" DOUBLE PRECISION;

-- CreateTable
CREATE TABLE "Tarif" (
    "id" TEXT NOT NULL,
    "formule" "Formule" NOT NULL,
    "nomFr" TEXT NOT NULL,
    "nomEn" TEXT,
    "montant" DOUBLE PRECISION NOT NULL,
    "deviseCode" TEXT NOT NULL,
    "reference" BOOLEAN NOT NULL DEFAULT false,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "actif" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tarif_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Tarif_formule_ordre_idx" ON "Tarif"("formule", "ordre");

-- AddForeignKey
ALTER TABLE "Tarif" ADD CONSTRAINT "Tarif_deviseCode_fkey" FOREIGN KEY ("deviseCode") REFERENCES "Devise"("code") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Une seule ligne de reference par formule.
CREATE UNIQUE INDEX "Tarif_reference_par_formule" ON "Tarif"("formule") WHERE "reference" = true;
