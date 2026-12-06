-- Role de direction au-dessus du superviseur.
ALTER TYPE "Poste" ADD VALUE 'ADMIN';

-- Un code SMS sert a une seule chose : se connecter ou reinitialiser un mot de passe.
ALTER TABLE "CodeConnexion" ADD COLUMN "objet" TEXT NOT NULL DEFAULT 'CONNEXION';

-- Mots de passe (empreintes scrypt), un par numero de telephone.
CREATE TABLE "Identifiant" (
    "telephone" TEXT NOT NULL,
    "motDePasse" TEXT NOT NULL,
    "essais" INTEGER NOT NULL DEFAULT 0,
    "verrouJusqua" TIMESTAMP(3),
    "creeLe" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "modifieLe" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Identifiant_pkey" PRIMARY KEY ("telephone")
);
