-- Abonnes inscrits avant l'ouverture de leur commune : on les previent quand elle ouvre.
ALTER TABLE "Menage" ADD COLUMN "attendOuverture" BOOLEAN NOT NULL DEFAULT false;
