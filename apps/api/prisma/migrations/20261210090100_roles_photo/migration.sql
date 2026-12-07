-- Rôles modifiables : les rôles de départ sont créés au démarrage de l'API (amorçage).
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "code" TEXT,
    "nom" TEXT NOT NULL,
    "description" TEXT,
    "base" "Poste" NOT NULL,
    "droits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Role_code_key" ON "Role"("code");
CREATE UNIQUE INDEX "Role_nom_key" ON "Role"("nom");

ALTER TABLE "Personnel" ADD COLUMN "photo" TEXT,
ADD COLUMN "roleId" TEXT;

ALTER TABLE "Personnel" ADD CONSTRAINT "Personnel_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE SET NULL ON UPDATE CASCADE;
