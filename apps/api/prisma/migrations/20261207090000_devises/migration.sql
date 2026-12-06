-- Devises : le franc congolais reste la monnaie de stockage ; les autres ont un taux en francs.
CREATE TABLE "Devise" (
    "code" TEXT NOT NULL,
    "nom" TEXT NOT NULL,
    "symbole" TEXT NOT NULL,
    "taux" DOUBLE PRECISION NOT NULL,
    "decimales" INTEGER NOT NULL DEFAULT 2,
    "parDefaut" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Devise_pkey" PRIMARY KEY ("code")
);

-- Une seule devise par defaut a la fois.
CREATE UNIQUE INDEX "Devise_parDefaut_unique" ON "Devise" ("parDefaut") WHERE "parDefaut" = true;

INSERT INTO "Devise" ("code", "nom", "symbole", "taux", "decimales", "parDefaut", "active", "modifieLe") VALUES
  ('CDF', 'Franc congolais', 'FC', 1, 0, true, true, CURRENT_TIMESTAMP),
  ('USD', 'Dollar américain', '$', 2800, 2, false, true, CURRENT_TIMESTAMP);
