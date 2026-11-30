ALTER TABLE "mora_congelamientos" ADD COLUMN "informeCoactivoId" INTEGER;

CREATE INDEX "mora_congelamientos_informeCoactivoId_idx"
  ON "mora_congelamientos"("informeCoactivoId");

ALTER TABLE "mora_congelamientos"
  ADD CONSTRAINT "mora_congelamientos_informeCoactivoId_fkey"
  FOREIGN KEY ("informeCoactivoId") REFERENCES "informes_coactivos"("ipc_id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
