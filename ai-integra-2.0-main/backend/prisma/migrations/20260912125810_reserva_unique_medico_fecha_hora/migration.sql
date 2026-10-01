-- CreateIndex
CREATE UNIQUE INDEX "reservas_rsr_medico_id_rsr_fecha_rsr_hora_key" ON "reservas"("rsr_medico_id", "rsr_fecha", "rsr_hora");
