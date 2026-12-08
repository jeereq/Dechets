-- Capacité des véhicules en tonnes au lieu du nombre de sacs.
ALTER TABLE "VehiculeParc" DROP COLUMN "capaciteSacs",
ADD COLUMN "capaciteTonnes" DOUBLE PRECISION;
