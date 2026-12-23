-- AlterTable
ALTER TABLE "Publication" ADD COLUMN     "rubrique" TEXT NOT NULL DEFAULT 'ANNONCE';

-- CreateIndex
CREATE INDEX "Publication_rubrique_idx" ON "Publication"("rubrique");

-- Les publications existantes : rubrique devinée d'après le titre (modifiable ensuite).
UPDATE "Publication" SET "rubrique" = 'ENERGIE' WHERE "titre" ~* '(énergie|energie|solaire|électri|electri|photovolta)';
UPDATE "Publication" SET "rubrique" = 'COLLECTE' WHERE "rubrique" = 'ANNONCE' AND "titre" ~* '(passage|collecte|évacuation|evacuation|commune|arrive à)';
