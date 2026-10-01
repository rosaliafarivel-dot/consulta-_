-- AddForeignKey
ALTER TABLE "interconsultas" ADD CONSTRAINT "interconsultas_itc_medico_id_fkey" FOREIGN KEY ("itc_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "remisiones_cabecera" ADD CONSTRAINT "remisiones_cabecera_rmc_farmacia_destino_id_fkey" FOREIGN KEY ("rmc_farmacia_destino_id") REFERENCES "almacenes"("alm_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programacion_quirurgica" ADD CONSTRAINT "programacion_quirurgica_crg_cirujano_id_fkey" FOREIGN KEY ("crg_cirujano_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "postoperatorio" ADD CONSTRAINT "postoperatorio_pop_cirujano_id_fkey" FOREIGN KEY ("pop_cirujano_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_lab" ADD CONSTRAINT "solicitudes_lab_sol_medico_id_fkey" FOREIGN KEY ("sol_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resultados_lab" ADD CONSTRAINT "resultados_lab_rsl_medico_id_fkey" FOREIGN KEY ("rsl_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "solicitudes_imagen" ADD CONSTRAINT "solicitudes_imagen_sim_medico_id_fkey" FOREIGN KEY ("sim_medico_id") REFERENCES "medicos"("mdc_id") ON DELETE SET NULL ON UPDATE CASCADE;

