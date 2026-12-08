-- Chaque paiement garde sa monnaie de perception : les anciens paiements en francs la reçoivent.
UPDATE "Paiement" SET "montantDevise" = "montant", "deviseCode" = 'CDF' WHERE "deviseCode" IS NULL;
