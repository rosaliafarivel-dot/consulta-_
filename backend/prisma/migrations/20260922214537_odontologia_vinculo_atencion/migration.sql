-- AlterTable
ALTER TABLE "consultas_odontologicas" ADD COLUMN     "cod_nota_consulta_id" INTEGER,
ADD COLUMN     "cod_reserva_id" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "consultas_odontologicas_cod_nota_consulta_id_key" ON "consultas_odontologicas"("cod_nota_consulta_id");

-- AddForeignKey
ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "consultas_odontologicas_cod_reserva_id_fkey" FOREIGN KEY ("cod_reserva_id") REFERENCES "reservas"("rsr_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "consultas_odontologicas_cod_nota_consulta_id_fkey" FOREIGN KEY ("cod_nota_consulta_id") REFERENCES "notas_consulta"("ntc_id") ON DELETE SET NULL ON UPDATE CASCADE;

