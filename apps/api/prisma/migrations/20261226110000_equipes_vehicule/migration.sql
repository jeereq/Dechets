-- AlterTable
ALTER TABLE "Equipe" ADD COLUMN     "archiveeLe" TIMESTAMP(3),
ADD COLUMN     "vehiculeParcId" TEXT;

-- AddForeignKey
ALTER TABLE "Equipe" ADD CONSTRAINT "Equipe_vehiculeParcId_fkey" FOREIGN KEY ("vehiculeParcId") REFERENCES "VehiculeParc"("id") ON DELETE SET NULL ON UPDATE CASCADE;
