-- Les abonnes creent eux-memes leur compte (communes desservies ou non) ; l'equipe le valide ensuite.
ALTER TYPE "StatutMenage" ADD VALUE 'A_VALIDER';

-- Date de validation par l'equipe.
ALTER TABLE "Menage" ADD COLUMN "valideLe" TIMESTAMP(3);
