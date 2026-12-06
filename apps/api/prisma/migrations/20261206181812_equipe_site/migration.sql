-- AlterTable
ALTER TABLE "Personnel" ADD COLUMN     "fonctionEn" TEXT,
ADD COLUMN     "fonctionFr" TEXT,
ADD COLUMN     "ordreSite" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "photo" TEXT,
ADD COLUMN     "presentationEn" TEXT,
ADD COLUMN     "presentationFr" TEXT,
ADD COLUMN     "surLeSite" BOOLEAN NOT NULL DEFAULT false;
