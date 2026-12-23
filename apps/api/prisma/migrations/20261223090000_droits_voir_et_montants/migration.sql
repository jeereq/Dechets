-- Nouveaux droits : « voir » à côté de « gérer » (personnel, vitrine du site) et « voir les montants ».
-- Qui gérait garde la vue.
UPDATE "Role" SET "droits" = array_append("droits", 'personnel.voir')
  WHERE 'personnel.gerer' = ANY("droits") AND NOT ('personnel.voir' = ANY("droits"));
UPDATE "Role" SET "droits" = array_append("droits", 'site.voir')
  WHERE 'site.gerer' = ANY("droits") AND NOT ('site.voir' = ANY("droits"));

-- Superviseur : voit l'équipe terrain et la vitrine du site, sans les modifier (demande de la direction).
UPDATE "Role" SET "droits" = array_remove("droits", 'site.gerer') WHERE "code" = 'SUPERVISEUR';
UPDATE "Role" SET "droits" = array_remove("droits", 'personnel.gerer') WHERE "code" = 'SUPERVISEUR';
UPDATE "Role" SET "droits" = array_append("droits", 'site.voir')
  WHERE "code" = 'SUPERVISEUR' AND NOT ('site.voir' = ANY("droits"));
UPDATE "Role" SET "droits" = array_append("droits", 'personnel.voir')
  WHERE "code" = 'SUPERVISEUR' AND NOT ('personnel.voir' = ANY("droits"));

-- Montants des abonnés : ceux qui gèrent les abonnés ou les paiements, et le recouvrement.
UPDATE "Role" SET "droits" = array_append("droits", 'abonnes.montants')
  WHERE ('abonnes.gerer' = ANY("droits") OR 'paiements.rapprocher' = ANY("droits") OR "code" IN ('ADMIN', 'RECOUVREMENT'))
    AND NOT ('abonnes.montants' = ANY("droits"));

-- L'administrateur a toujours tous les droits.
UPDATE "Role" SET "droits" = array_append("droits", 'personnel.voir') WHERE "code" = 'ADMIN' AND NOT ('personnel.voir' = ANY("droits"));
UPDATE "Role" SET "droits" = array_append("droits", 'site.voir') WHERE "code" = 'ADMIN' AND NOT ('site.voir' = ANY("droits"));
