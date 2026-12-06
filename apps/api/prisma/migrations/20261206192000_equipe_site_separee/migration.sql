-- L'equipe affichee sur le site devient une liste a part, distincte du personnel de terrain.

-- CreateTable
CREATE TABLE "MembreSite" (
    "id" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "fonctionFr" TEXT NOT NULL,
    "fonctionEn" TEXT,
    "presentationFr" TEXT,
    "presentationEn" TEXT,
    "photo" TEXT,
    "ordre" INTEGER NOT NULL DEFAULT 0,
    "visible" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MembreSite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MembreSite_visible_ordre_idx" ON "MembreSite"("visible", "ordre");

-- Reprise : les personnes deja publiees depuis la fiche du personnel passent dans la nouvelle liste.
INSERT INTO "MembreSite" ("id", "nom", "fonctionFr", "fonctionEn", "presentationFr", "presentationEn", "photo", "ordre", "visible", "modifieLe")
SELECT "id", "nom", "fonctionFr", "fonctionEn", "presentationFr", "presentationEn", "photo", "ordreSite", true, CURRENT_TIMESTAMP
FROM "Personnel"
WHERE "surLeSite" = true AND "fonctionFr" IS NOT NULL;

-- AlterTable
ALTER TABLE "Personnel" DROP COLUMN "fonctionEn",
DROP COLUMN "fonctionFr",
DROP COLUMN "ordreSite",
DROP COLUMN "photo",
DROP COLUMN "presentationEn",
DROP COLUMN "presentationFr",
DROP COLUMN "surLeSite";
