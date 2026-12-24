-- AlterTable
ALTER TABLE "DemandeCollecte" ADD COLUMN     "avisLe" TIMESTAMP(3),
ADD COLUMN     "rappelLe" TIMESTAMP(3),
ADD COLUMN     "rappels" INTEGER NOT NULL DEFAULT 0;

-- Les passages déjà faits avant ces messages ne déclenchent pas un premier message en retard.
UPDATE "DemandeCollecte" SET "avisLe" = "modifieLe" WHERE "statut" = 'TERMINEE' AND "regleeLe" IS NULL;
