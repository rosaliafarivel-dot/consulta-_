-- Estructura de aislamiento operativo por sede. Clasificación histórica en 04_sedes_todos_modulos.sql.
ALTER TABLE "consultorios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consultorios"'::regclass AND conname = 'sede_consultorios_fk') THEN
    ALTER TABLE "consultorios" ADD CONSTRAINT "sede_consultorios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consultorios_idx" ON "consultorios"("sede_establecimiento_id");

ALTER TABLE "medicos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"medicos"'::regclass AND conname = 'sede_medicos_fk') THEN
    ALTER TABLE "medicos" ADD CONSTRAINT "sede_medicos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_medicos_idx" ON "medicos"("sede_establecimiento_id");

ALTER TABLE "enfermeras" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeras"'::regclass AND conname = 'sede_enfermeras_fk') THEN
    ALTER TABLE "enfermeras" ADD CONSTRAINT "sede_enfermeras_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeras_idx" ON "enfermeras"("sede_establecimiento_id");

ALTER TABLE "almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"almacenes"'::regclass AND conname = 'sede_almacenes_fk') THEN
    ALTER TABLE "almacenes" ADD CONSTRAINT "sede_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_almacenes_idx" ON "almacenes"("sede_establecimiento_id");

ALTER TABLE "planillas_cotizacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"planillas_cotizacion"'::regclass AND conname = 'sede_planillas_cotizacion_fk') THEN
    ALTER TABLE "planillas_cotizacion" ADD CONSTRAINT "sede_planillas_cotizacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_planillas_cotizacion_idx" ON "planillas_cotizacion"("sede_establecimiento_id");

ALTER TABLE "detalles_planilla_cotizacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"detalles_planilla_cotizacion"'::regclass AND conname = 'sede_detalles_planilla_cotizacion_fk') THEN
    ALTER TABLE "detalles_planilla_cotizacion" ADD CONSTRAINT "sede_detalles_planilla_cotizacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_detalles_planilla_cotizacion_idx" ON "detalles_planilla_cotizacion"("sede_establecimiento_id");

ALTER TABLE "personas_fotos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"personas_fotos"'::regclass AND conname = 'sede_personas_fotos_fk') THEN
    ALTER TABLE "personas_fotos" ADD CONSTRAINT "sede_personas_fotos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_personas_fotos_idx" ON "personas_fotos"("sede_establecimiento_id");

ALTER TABLE "afiliaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"afiliaciones"'::regclass AND conname = 'sede_afiliaciones_fk') THEN
    ALTER TABLE "afiliaciones" ADD CONSTRAINT "sede_afiliaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_afiliaciones_idx" ON "afiliaciones"("sede_establecimiento_id");

ALTER TABLE "relaciones_familiares" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"relaciones_familiares"'::regclass AND conname = 'sede_relaciones_familiares_fk') THEN
    ALTER TABLE "relaciones_familiares" ADD CONSTRAINT "sede_relaciones_familiares_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_relaciones_familiares_idx" ON "relaciones_familiares"("sede_establecimiento_id");

ALTER TABLE "documentos_respaldo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"documentos_respaldo"'::regclass AND conname = 'sede_documentos_respaldo_fk') THEN
    ALTER TABLE "documentos_respaldo" ADD CONSTRAINT "sede_documentos_respaldo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_documentos_respaldo_idx" ON "documentos_respaldo"("sede_establecimiento_id");

ALTER TABLE "bajas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas"'::regclass AND conname = 'sede_bajas_fk') THEN
    ALTER TABLE "bajas" ADD CONSTRAINT "sede_bajas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_idx" ON "bajas"("sede_establecimiento_id");

ALTER TABLE "validaciones_identidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"validaciones_identidad"'::regclass AND conname = 'sede_validaciones_identidad_fk') THEN
    ALTER TABLE "validaciones_identidad" ADD CONSTRAINT "sede_validaciones_identidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_validaciones_identidad_idx" ON "validaciones_identidad"("sede_establecimiento_id");

ALTER TABLE "auditoria_afiliacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"auditoria_afiliacion"'::regclass AND conname = 'sede_auditoria_afiliacion_fk') THEN
    ALTER TABLE "auditoria_afiliacion" ADD CONSTRAINT "sede_auditoria_afiliacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_auditoria_afiliacion_idx" ON "auditoria_afiliacion"("sede_establecimiento_id");

ALTER TABLE "reservas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reservas"'::regclass AND conname = 'sede_reservas_fk') THEN
    ALTER TABLE "reservas" ADD CONSTRAINT "sede_reservas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reservas_idx" ON "reservas"("sede_establecimiento_id");

ALTER TABLE "ausencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ausencias"'::regclass AND conname = 'sede_ausencias_fk') THEN
    ALTER TABLE "ausencias" ADD CONSTRAINT "sede_ausencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ausencias_idx" ON "ausencias"("sede_establecimiento_id");

ALTER TABLE "planificaciones_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"planificaciones_medicas"'::regclass AND conname = 'sede_planificaciones_medicas_fk') THEN
    ALTER TABLE "planificaciones_medicas" ADD CONSTRAINT "sede_planificaciones_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_planificaciones_medicas_idx" ON "planificaciones_medicas"("sede_establecimiento_id");

ALTER TABLE "interconsultas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"interconsultas"'::regclass AND conname = 'sede_interconsultas_fk') THEN
    ALTER TABLE "interconsultas" ADD CONSTRAINT "sede_interconsultas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_interconsultas_idx" ON "interconsultas"("sede_establecimiento_id");

ALTER TABLE "prescripciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"prescripciones"'::regclass AND conname = 'sede_prescripciones_fk') THEN
    ALTER TABLE "prescripciones" ADD CONSTRAINT "sede_prescripciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_prescripciones_idx" ON "prescripciones"("sede_establecimiento_id");

ALTER TABLE "prescripcion_items" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"prescripcion_items"'::regclass AND conname = 'sede_prescripcion_items_fk') THEN
    ALTER TABLE "prescripcion_items" ADD CONSTRAINT "sede_prescripcion_items_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_prescripcion_items_idx" ON "prescripcion_items"("sede_establecimiento_id");

ALTER TABLE "inventarios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios"'::regclass AND conname = 'sede_inventarios_fk') THEN
    ALTER TABLE "inventarios" ADD CONSTRAINT "sede_inventarios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_idx" ON "inventarios"("sede_establecimiento_id");

ALTER TABLE "reacciones_adversas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reacciones_adversas"'::regclass AND conname = 'sede_reacciones_adversas_fk') THEN
    ALTER TABLE "reacciones_adversas" ADD CONSTRAINT "sede_reacciones_adversas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reacciones_adversas_idx" ON "reacciones_adversas"("sede_establecimiento_id");

ALTER TABLE "ingresos_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ingresos_cabecera"'::regclass AND conname = 'sede_ingresos_cabecera_fk') THEN
    ALTER TABLE "ingresos_cabecera" ADD CONSTRAINT "sede_ingresos_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ingresos_cabecera_idx" ON "ingresos_cabecera"("sede_establecimiento_id");

ALTER TABLE "ingresos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ingresos_detalle"'::regclass AND conname = 'sede_ingresos_detalle_fk') THEN
    ALTER TABLE "ingresos_detalle" ADD CONSTRAINT "sede_ingresos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ingresos_detalle_idx" ON "ingresos_detalle"("sede_establecimiento_id");

ALTER TABLE "remisiones_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"remisiones_cabecera"'::regclass AND conname = 'sede_remisiones_cabecera_fk') THEN
    ALTER TABLE "remisiones_cabecera" ADD CONSTRAINT "sede_remisiones_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_remisiones_cabecera_idx" ON "remisiones_cabecera"("sede_establecimiento_id");

ALTER TABLE "remisiones_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"remisiones_detalle"'::regclass AND conname = 'sede_remisiones_detalle_fk') THEN
    ALTER TABLE "remisiones_detalle" ADD CONSTRAINT "sede_remisiones_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_remisiones_detalle_idx" ON "remisiones_detalle"("sede_establecimiento_id");

ALTER TABLE "camas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"camas"'::regclass AND conname = 'sede_camas_fk') THEN
    ALTER TABLE "camas" ADD CONSTRAINT "sede_camas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_camas_idx" ON "camas"("sede_establecimiento_id");

ALTER TABLE "quirofanos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"quirofanos"'::regclass AND conname = 'sede_quirofanos_fk') THEN
    ALTER TABLE "quirofanos" ADD CONSTRAINT "sede_quirofanos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_quirofanos_idx" ON "quirofanos"("sede_establecimiento_id");

ALTER TABLE "equipos_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_imagen"'::regclass AND conname = 'sede_equipos_imagen_fk') THEN
    ALTER TABLE "equipos_imagen" ADD CONSTRAINT "sede_equipos_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_imagen_idx" ON "equipos_imagen"("sede_establecimiento_id");

ALTER TABLE "equipos_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_lab"'::regclass AND conname = 'sede_equipos_lab_fk') THEN
    ALTER TABLE "equipos_lab" ADD CONSTRAINT "sede_equipos_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_lab_idx" ON "equipos_lab"("sede_establecimiento_id");

ALTER TABLE "camas_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"camas_uti"'::regclass AND conname = 'sede_camas_uti_fk') THEN
    ALTER TABLE "camas_uti" ADD CONSTRAINT "sede_camas_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_camas_uti_idx" ON "camas_uti"("sede_establecimiento_id");

ALTER TABLE "equipos_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"equipos_uti"'::regclass AND conname = 'sede_equipos_uti_fk') THEN
    ALTER TABLE "equipos_uti" ADD CONSTRAINT "sede_equipos_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_equipos_uti_idx" ON "equipos_uti"("sede_establecimiento_id");

ALTER TABLE "monitoreo_uti" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"monitoreo_uti"'::regclass AND conname = 'sede_monitoreo_uti_fk') THEN
    ALTER TABLE "monitoreo_uti" ADD CONSTRAINT "sede_monitoreo_uti_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_monitoreo_uti_idx" ON "monitoreo_uti"("sede_establecimiento_id");

ALTER TABLE "programacion_quirurgica" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"programacion_quirurgica"'::regclass AND conname = 'sede_programacion_quirurgica_fk') THEN
    ALTER TABLE "programacion_quirurgica" ADD CONSTRAINT "sede_programacion_quirurgica_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_programacion_quirurgica_idx" ON "programacion_quirurgica"("sede_establecimiento_id");

ALTER TABLE "checklist_preoperatorio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"checklist_preoperatorio"'::regclass AND conname = 'sede_checklist_preoperatorio_fk') THEN
    ALTER TABLE "checklist_preoperatorio" ADD CONSTRAINT "sede_checklist_preoperatorio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_checklist_preoperatorio_idx" ON "checklist_preoperatorio"("sede_establecimiento_id");

ALTER TABLE "postoperatorio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"postoperatorio"'::regclass AND conname = 'sede_postoperatorio_fk') THEN
    ALTER TABLE "postoperatorio" ADD CONSTRAINT "sede_postoperatorio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_postoperatorio_idx" ON "postoperatorio"("sede_establecimiento_id");

ALTER TABLE "pacientes_internados" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pacientes_internados"'::regclass AND conname = 'sede_pacientes_internados_fk') THEN
    ALTER TABLE "pacientes_internados" ADD CONSTRAINT "sede_pacientes_internados_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pacientes_internados_idx" ON "pacientes_internados"("sede_establecimiento_id");

ALTER TABLE "movimientos_censo_enfermeria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_censo_enfermeria"'::regclass AND conname = 'sede_movimientos_censo_enfermeria_fk') THEN
    ALTER TABLE "movimientos_censo_enfermeria" ADD CONSTRAINT "sede_movimientos_censo_enfermeria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_censo_enfermeria_idx" ON "movimientos_censo_enfermeria"("sede_establecimiento_id");

ALTER TABLE "cierres_censo_enfermeria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"cierres_censo_enfermeria"'::regclass AND conname = 'sede_cierres_censo_enfermeria_fk') THEN
    ALTER TABLE "cierres_censo_enfermeria" ADD CONSTRAINT "sede_cierres_censo_enfermeria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_cierres_censo_enfermeria_idx" ON "cierres_censo_enfermeria"("sede_establecimiento_id");

ALTER TABLE "evoluciones_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"evoluciones_medicas"'::regclass AND conname = 'sede_evoluciones_medicas_fk') THEN
    ALTER TABLE "evoluciones_medicas" ADD CONSTRAINT "sede_evoluciones_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_evoluciones_medicas_idx" ON "evoluciones_medicas"("sede_establecimiento_id");

ALTER TABLE "asignaciones_dieta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"asignaciones_dieta"'::regclass AND conname = 'sede_asignaciones_dieta_fk') THEN
    ALTER TABLE "asignaciones_dieta" ADD CONSTRAINT "sede_asignaciones_dieta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_asignaciones_dieta_idx" ON "asignaciones_dieta"("sede_establecimiento_id");

ALTER TABLE "kardex_pacientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"kardex_pacientes"'::regclass AND conname = 'sede_kardex_pacientes_fk') THEN
    ALTER TABLE "kardex_pacientes" ADD CONSTRAINT "sede_kardex_pacientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_kardex_pacientes_idx" ON "kardex_pacientes"("sede_establecimiento_id");

ALTER TABLE "solicitudes_alta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_alta"'::regclass AND conname = 'sede_solicitudes_alta_fk') THEN
    ALTER TABLE "solicitudes_alta" ADD CONSTRAINT "sede_solicitudes_alta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_alta_idx" ON "solicitudes_alta"("sede_establecimiento_id");

ALTER TABLE "triaje" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"triaje"'::regclass AND conname = 'sede_triaje_fk') THEN
    ALTER TABLE "triaje" ADD CONSTRAINT "sede_triaje_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_triaje_idx" ON "triaje"("sede_establecimiento_id");

ALTER TABLE "pacientes_observacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pacientes_observacion"'::regclass AND conname = 'sede_pacientes_observacion_fk') THEN
    ALTER TABLE "pacientes_observacion" ADD CONSTRAINT "sede_pacientes_observacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pacientes_observacion_idx" ON "pacientes_observacion"("sede_establecimiento_id");

ALTER TABLE "recursos_emergencia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"recursos_emergencia"'::regclass AND conname = 'sede_recursos_emergencia_fk') THEN
    ALTER TABLE "recursos_emergencia" ADD CONSTRAINT "sede_recursos_emergencia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_recursos_emergencia_idx" ON "recursos_emergencia"("sede_establecimiento_id");

ALTER TABLE "solicitudes_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_lab"'::regclass AND conname = 'sede_solicitudes_lab_fk') THEN
    ALTER TABLE "solicitudes_lab" ADD CONSTRAINT "sede_solicitudes_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_lab_idx" ON "solicitudes_lab"("sede_establecimiento_id");

ALTER TABLE "muestras_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"muestras_lab"'::regclass AND conname = 'sede_muestras_lab_fk') THEN
    ALTER TABLE "muestras_lab" ADD CONSTRAINT "sede_muestras_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_muestras_lab_idx" ON "muestras_lab"("sede_establecimiento_id");

ALTER TABLE "resultados_lab" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"resultados_lab"'::regclass AND conname = 'sede_resultados_lab_fk') THEN
    ALTER TABLE "resultados_lab" ADD CONSTRAINT "sede_resultados_lab_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_resultados_lab_idx" ON "resultados_lab"("sede_establecimiento_id");

ALTER TABLE "solicitudes_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_imagen"'::regclass AND conname = 'sede_solicitudes_imagen_fk') THEN
    ALTER TABLE "solicitudes_imagen" ADD CONSTRAINT "sede_solicitudes_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_imagen_idx" ON "solicitudes_imagen"("sede_establecimiento_id");

ALTER TABLE "estudios_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"estudios_dicom"'::regclass AND conname = 'sede_estudios_dicom_fk') THEN
    ALTER TABLE "estudios_dicom" ADD CONSTRAINT "sede_estudios_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_estudios_dicom_idx" ON "estudios_dicom"("sede_establecimiento_id");

ALTER TABLE "instancias_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"instancias_dicom"'::regclass AND conname = 'sede_instancias_dicom_fk') THEN
    ALTER TABLE "instancias_dicom" ADD CONSTRAINT "sede_instancias_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_instancias_dicom_idx" ON "instancias_dicom"("sede_establecimiento_id");

ALTER TABLE "eventos_dicom" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_dicom"'::regclass AND conname = 'sede_eventos_dicom_fk') THEN
    ALTER TABLE "eventos_dicom" ADD CONSTRAINT "sede_eventos_dicom_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_dicom_idx" ON "eventos_dicom"("sede_establecimiento_id");

ALTER TABLE "programacion_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"programacion_imagen"'::regclass AND conname = 'sede_programacion_imagen_fk') THEN
    ALTER TABLE "programacion_imagen" ADD CONSTRAINT "sede_programacion_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_programacion_imagen_idx" ON "programacion_imagen"("sede_establecimiento_id");

ALTER TABLE "informes_imagen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"informes_imagen"'::regclass AND conname = 'sede_informes_imagen_fk') THEN
    ALTER TABLE "informes_imagen" ADD CONSTRAINT "sede_informes_imagen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_informes_imagen_idx" ON "informes_imagen"("sede_establecimiento_id");

ALTER TABLE "eventos_trazabilidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_trazabilidad"'::regclass AND conname = 'sede_eventos_trazabilidad_fk') THEN
    ALTER TABLE "eventos_trazabilidad" ADD CONSTRAINT "sede_eventos_trazabilidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_trazabilidad_idx" ON "eventos_trazabilidad"("sede_establecimiento_id");

ALTER TABLE "indicadores_asuss" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"indicadores_asuss"'::regclass AND conname = 'sede_indicadores_asuss_fk') THEN
    ALTER TABLE "indicadores_asuss" ADD CONSTRAINT "sede_indicadores_asuss_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_indicadores_asuss_idx" ON "indicadores_asuss"("sede_establecimiento_id");

ALTER TABLE "eventos_auditoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"eventos_auditoria"'::regclass AND conname = 'sede_eventos_auditoria_fk') THEN
    ALTER TABLE "eventos_auditoria" ADD CONSTRAINT "sede_eventos_auditoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_eventos_auditoria_idx" ON "eventos_auditoria"("sede_establecimiento_id");

ALTER TABLE "reportes_asuss" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"reportes_asuss"'::regclass AND conname = 'sede_reportes_asuss_fk') THEN
    ALTER TABLE "reportes_asuss" ADD CONSTRAINT "sede_reportes_asuss_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_reportes_asuss_idx" ON "reportes_asuss"("sede_establecimiento_id");

ALTER TABLE "archivos_adjuntos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"archivos_adjuntos"'::regclass AND conname = 'sede_archivos_adjuntos_fk') THEN
    ALTER TABLE "archivos_adjuntos" ADD CONSTRAINT "sede_archivos_adjuntos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_archivos_adjuntos_idx" ON "archivos_adjuntos"("sede_establecimiento_id");

ALTER TABLE "ambulancias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ambulancias"'::regclass AND conname = 'sede_ambulancias_fk') THEN
    ALTER TABLE "ambulancias" ADD CONSTRAINT "sede_ambulancias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ambulancias_idx" ON "ambulancias"("sede_establecimiento_id");

ALTER TABLE "servicios_ambulancia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"servicios_ambulancia"'::regclass AND conname = 'sede_servicios_ambulancia_fk') THEN
    ALTER TABLE "servicios_ambulancia" ADD CONSTRAINT "sede_servicios_ambulancia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_servicios_ambulancia_idx" ON "servicios_ambulancia"("sede_establecimiento_id");

ALTER TABLE "personal_ambulancia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"personal_ambulancia"'::regclass AND conname = 'sede_personal_ambulancia_fk') THEN
    ALTER TABLE "personal_ambulancia" ADD CONSTRAINT "sede_personal_ambulancia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_personal_ambulancia_idx" ON "personal_ambulancia"("sede_establecimiento_id");

ALTER TABLE "ambulancia_programacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ambulancia_programacion"'::regclass AND conname = 'sede_ambulancia_programacion_fk') THEN
    ALTER TABLE "ambulancia_programacion" ADD CONSTRAINT "sede_ambulancia_programacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ambulancia_programacion_idx" ON "ambulancia_programacion"("sede_establecimiento_id");

ALTER TABLE "vehiculos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"vehiculos"'::regclass AND conname = 'sede_vehiculos_fk') THEN
    ALTER TABLE "vehiculos" ADD CONSTRAINT "sede_vehiculos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_vehiculos_idx" ON "vehiculos"("sede_establecimiento_id");

ALTER TABLE "conductores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"conductores"'::regclass AND conname = 'sede_conductores_fk') THEN
    ALTER TABLE "conductores" ADD CONSTRAINT "sede_conductores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_conductores_idx" ON "conductores"("sede_establecimiento_id");

ALTER TABLE "asignaciones_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"asignaciones_vehiculo"'::regclass AND conname = 'sede_asignaciones_vehiculo_fk') THEN
    ALTER TABLE "asignaciones_vehiculo" ADD CONSTRAINT "sede_asignaciones_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_asignaciones_vehiculo_idx" ON "asignaciones_vehiculo"("sede_establecimiento_id");

ALTER TABLE "salidas_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"salidas_vehiculo"'::regclass AND conname = 'sede_salidas_vehiculo_fk') THEN
    ALTER TABLE "salidas_vehiculo" ADD CONSTRAINT "sede_salidas_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_salidas_vehiculo_idx" ON "salidas_vehiculo"("sede_establecimiento_id");

ALTER TABLE "entradas_vehiculo" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"entradas_vehiculo"'::regclass AND conname = 'sede_entradas_vehiculo_fk') THEN
    ALTER TABLE "entradas_vehiculo" ADD CONSTRAINT "sede_entradas_vehiculo_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_entradas_vehiculo_idx" ON "entradas_vehiculo"("sede_establecimiento_id");

ALTER TABLE "talleres" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"talleres"'::regclass AND conname = 'sede_talleres_fk') THEN
    ALTER TABLE "talleres" ADD CONSTRAINT "sede_talleres_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_talleres_idx" ON "talleres"("sede_establecimiento_id");

ALTER TABLE "repuestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"repuestos"'::regclass AND conname = 'sede_repuestos_fk') THEN
    ALTER TABLE "repuestos" ADD CONSTRAINT "sede_repuestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_repuestos_idx" ON "repuestos"("sede_establecimiento_id");

ALTER TABLE "mantenimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"mantenimientos"'::regclass AND conname = 'sede_mantenimientos_fk') THEN
    ALTER TABLE "mantenimientos" ADD CONSTRAINT "sede_mantenimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_mantenimientos_idx" ON "mantenimientos"("sede_establecimiento_id");

ALTER TABLE "mantenimiento_repuestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"mantenimiento_repuestos"'::regclass AND conname = 'sede_mantenimiento_repuestos_fk') THEN
    ALTER TABLE "mantenimiento_repuestos" ADD CONSTRAINT "sede_mantenimiento_repuestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_mantenimiento_repuestos_idx" ON "mantenimiento_repuestos"("sede_establecimiento_id");

ALTER TABLE "hl7_mensajes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"hl7_mensajes"'::regclass AND conname = 'sede_hl7_mensajes_fk') THEN
    ALTER TABLE "hl7_mensajes" ADD CONSTRAINT "sede_hl7_mensajes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_hl7_mensajes_idx" ON "hl7_mensajes"("sede_establecimiento_id");

ALTER TABLE "casos_sociales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"casos_sociales"'::regclass AND conname = 'sede_casos_sociales_fk') THEN
    ALTER TABLE "casos_sociales" ADD CONSTRAINT "sede_casos_sociales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_casos_sociales_idx" ON "casos_sociales"("sede_establecimiento_id");

ALTER TABLE "caso_social_seguimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caso_social_seguimientos"'::regclass AND conname = 'sede_caso_social_seguimientos_fk') THEN
    ALTER TABLE "caso_social_seguimientos" ADD CONSTRAINT "sede_caso_social_seguimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caso_social_seguimientos_idx" ON "caso_social_seguimientos"("sede_establecimiento_id");

ALTER TABLE "caso_social_derivaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caso_social_derivaciones"'::regclass AND conname = 'sede_caso_social_derivaciones_fk') THEN
    ALTER TABLE "caso_social_derivaciones" ADD CONSTRAINT "sede_caso_social_derivaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caso_social_derivaciones_idx" ON "caso_social_derivaciones"("sede_establecimiento_id");

ALTER TABLE "consentimientos_acceso" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consentimientos_acceso"'::regclass AND conname = 'sede_consentimientos_acceso_fk') THEN
    ALTER TABLE "consentimientos_acceso" ADD CONSTRAINT "sede_consentimientos_acceso_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consentimientos_acceso_idx" ON "consentimientos_acceso"("sede_establecimiento_id");

ALTER TABLE "notas_consulta" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"notas_consulta"'::regclass AND conname = 'sede_notas_consulta_fk') THEN
    ALTER TABLE "notas_consulta" ADD CONSTRAINT "sede_notas_consulta_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_notas_consulta_idx" ON "notas_consulta"("sede_establecimiento_id");

ALTER TABLE "aplicaciones_vacuna" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"aplicaciones_vacuna"'::regclass AND conname = 'sede_aplicaciones_vacuna_fk') THEN
    ALTER TABLE "aplicaciones_vacuna" ADD CONSTRAINT "sede_aplicaciones_vacuna_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_aplicaciones_vacuna_idx" ON "aplicaciones_vacuna"("sede_establecimiento_id");

ALTER TABLE "consultas_odontologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consultas_odontologicas"'::regclass AND conname = 'sede_consultas_odontologicas_fk') THEN
    ALTER TABLE "consultas_odontologicas" ADD CONSTRAINT "sede_consultas_odontologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consultas_odontologicas_idx" ON "consultas_odontologicas"("sede_establecimiento_id");

ALTER TABLE "donantes_sangre" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"donantes_sangre"'::regclass AND conname = 'sede_donantes_sangre_fk') THEN
    ALTER TABLE "donantes_sangre" ADD CONSTRAINT "sede_donantes_sangre_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_donantes_sangre_idx" ON "donantes_sangre"("sede_establecimiento_id");

ALTER TABLE "unidades_sangre" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"unidades_sangre"'::regclass AND conname = 'sede_unidades_sangre_fk') THEN
    ALTER TABLE "unidades_sangre" ADD CONSTRAINT "sede_unidades_sangre_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_unidades_sangre_idx" ON "unidades_sangre"("sede_establecimiento_id");

ALTER TABLE "solicitudes_transfusion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_transfusion"'::regclass AND conname = 'sede_solicitudes_transfusion_fk') THEN
    ALTER TABLE "solicitudes_transfusion" ADD CONSTRAINT "sede_solicitudes_transfusion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_transfusion_idx" ON "solicitudes_transfusion"("sede_establecimiento_id");

ALTER TABLE "notificaciones_epidemiologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"notificaciones_epidemiologicas"'::regclass AND conname = 'sede_notificaciones_epidemiologicas_fk') THEN
    ALTER TABLE "notificaciones_epidemiologicas" ADD CONSTRAINT "sede_notificaciones_epidemiologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_notificaciones_epidemiologicas_idx" ON "notificaciones_epidemiologicas"("sede_establecimiento_id");

ALTER TABLE "consentimientos_procedimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"consentimientos_procedimiento"'::regclass AND conname = 'sede_consentimientos_procedimiento_fk') THEN
    ALTER TABLE "consentimientos_procedimiento" ADD CONSTRAINT "sede_consentimientos_procedimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_consentimientos_procedimiento_idx" ON "consentimientos_procedimiento"("sede_establecimiento_id");

ALTER TABLE "fichas_ginecologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_ginecologicas"'::regclass AND conname = 'sede_fichas_ginecologicas_fk') THEN
    ALTER TABLE "fichas_ginecologicas" ADD CONSTRAINT "sede_fichas_ginecologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_ginecologicas_idx" ON "fichas_ginecologicas"("sede_establecimiento_id");

ALTER TABLE "fichas_obstetricas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_obstetricas"'::regclass AND conname = 'sede_fichas_obstetricas_fk') THEN
    ALTER TABLE "fichas_obstetricas" ADD CONSTRAINT "sede_fichas_obstetricas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_obstetricas_idx" ON "fichas_obstetricas"("sede_establecimiento_id");

ALTER TABLE "fichas_pediatricas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_pediatricas"'::regclass AND conname = 'sede_fichas_pediatricas_fk') THEN
    ALTER TABLE "fichas_pediatricas" ADD CONSTRAINT "sede_fichas_pediatricas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_pediatricas_idx" ON "fichas_pediatricas"("sede_establecimiento_id");

ALTER TABLE "fichas_oftalmologicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"fichas_oftalmologicas"'::regclass AND conname = 'sede_fichas_oftalmologicas_fk') THEN
    ALTER TABLE "fichas_oftalmologicas" ADD CONSTRAINT "sede_fichas_oftalmologicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_fichas_oftalmologicas_idx" ON "fichas_oftalmologicas"("sede_establecimiento_id");

ALTER TABLE "lotes_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"lotes_almacen"'::regclass AND conname = 'sede_lotes_almacen_fk') THEN
    ALTER TABLE "lotes_almacen" ADD CONSTRAINT "sede_lotes_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_lotes_almacen_idx" ON "lotes_almacen"("sede_establecimiento_id");

ALTER TABLE "movimientos_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_almacen"'::regclass AND conname = 'sede_movimientos_almacen_fk') THEN
    ALTER TABLE "movimientos_almacen" ADD CONSTRAINT "sede_movimientos_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_almacen_idx" ON "movimientos_almacen"("sede_establecimiento_id");

ALTER TABLE "transferencias_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transferencias_cabecera"'::regclass AND conname = 'sede_transferencias_cabecera_fk') THEN
    ALTER TABLE "transferencias_cabecera" ADD CONSTRAINT "sede_transferencias_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transferencias_cabecera_idx" ON "transferencias_cabecera"("sede_establecimiento_id");

ALTER TABLE "transferencias_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transferencias_detalle"'::regclass AND conname = 'sede_transferencias_detalle_fk') THEN
    ALTER TABLE "transferencias_detalle" ADD CONSTRAINT "sede_transferencias_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transferencias_detalle_idx" ON "transferencias_detalle"("sede_establecimiento_id");

ALTER TABLE "bajas_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas_cabecera"'::regclass AND conname = 'sede_bajas_cabecera_fk') THEN
    ALTER TABLE "bajas_cabecera" ADD CONSTRAINT "sede_bajas_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_cabecera_idx" ON "bajas_cabecera"("sede_establecimiento_id");

ALTER TABLE "bajas_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bajas_detalle"'::regclass AND conname = 'sede_bajas_detalle_fk') THEN
    ALTER TABLE "bajas_detalle" ADD CONSTRAINT "sede_bajas_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bajas_detalle_idx" ON "bajas_detalle"("sede_establecimiento_id");

ALTER TABLE "stock_minimo_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"stock_minimo_almacen"'::regclass AND conname = 'sede_stock_minimo_almacen_fk') THEN
    ALTER TABLE "stock_minimo_almacen" ADD CONSTRAINT "sede_stock_minimo_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_stock_minimo_almacen_idx" ON "stock_minimo_almacen"("sede_establecimiento_id");

ALTER TABLE "farmadoc_sucursales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_sucursales"'::regclass AND conname = 'sede_farmadoc_sucursales_fk') THEN
    ALTER TABLE "farmadoc_sucursales" ADD CONSTRAINT "sede_farmadoc_sucursales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_sucursales_idx" ON "farmadoc_sucursales"("sede_establecimiento_id");

ALTER TABLE "farmadoc_movimientos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_movimientos"'::regclass AND conname = 'sede_farmadoc_movimientos_fk') THEN
    ALTER TABLE "farmadoc_movimientos" ADD CONSTRAINT "sede_farmadoc_movimientos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_movimientos_idx" ON "farmadoc_movimientos"("sede_establecimiento_id");

ALTER TABLE "farmadoc_movimiento_lineas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_movimiento_lineas"'::regclass AND conname = 'sede_farmadoc_movimiento_lineas_fk') THEN
    ALTER TABLE "farmadoc_movimiento_lineas" ADD CONSTRAINT "sede_farmadoc_movimiento_lineas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_movimiento_lineas_idx" ON "farmadoc_movimiento_lineas"("sede_establecimiento_id");

ALTER TABLE "farmadoc_notificaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"farmadoc_notificaciones"'::regclass AND conname = 'sede_farmadoc_notificaciones_fk') THEN
    ALTER TABLE "farmadoc_notificaciones" ADD CONSTRAINT "sede_farmadoc_notificaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_farmadoc_notificaciones_idx" ON "farmadoc_notificaciones"("sede_establecimiento_id");

ALTER TABLE "caf_articulos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_articulos"'::regclass AND conname = 'sede_caf_articulos_fk') THEN
    ALTER TABLE "caf_articulos" ADD CONSTRAINT "sede_caf_articulos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_articulos_idx" ON "caf_articulos"("sede_establecimiento_id");

ALTER TABLE "caf_clientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_clientes"'::regclass AND conname = 'sede_caf_clientes_fk') THEN
    ALTER TABLE "caf_clientes" ADD CONSTRAINT "sede_caf_clientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_clientes_idx" ON "caf_clientes"("sede_establecimiento_id");

ALTER TABLE "caf_cajas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_cajas"'::regclass AND conname = 'sede_caf_cajas_fk') THEN
    ALTER TABLE "caf_cajas" ADD CONSTRAINT "sede_caf_cajas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_cajas_idx" ON "caf_cajas"("sede_establecimiento_id");

ALTER TABLE "caf_promociones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_promociones"'::regclass AND conname = 'sede_caf_promociones_fk') THEN
    ALTER TABLE "caf_promociones" ADD CONSTRAINT "sede_caf_promociones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_promociones_idx" ON "caf_promociones"("sede_establecimiento_id");

ALTER TABLE "caf_ventas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_ventas"'::regclass AND conname = 'sede_caf_ventas_fk') THEN
    ALTER TABLE "caf_ventas" ADD CONSTRAINT "sede_caf_ventas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_ventas_idx" ON "caf_ventas"("sede_establecimiento_id");

ALTER TABLE "caf_detalle_ventas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_detalle_ventas"'::regclass AND conname = 'sede_caf_detalle_ventas_fk') THEN
    ALTER TABLE "caf_detalle_ventas" ADD CONSTRAINT "sede_caf_detalle_ventas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_detalle_ventas_idx" ON "caf_detalle_ventas"("sede_establecimiento_id");

ALTER TABLE "caf_movimientos_inventario" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_movimientos_inventario"'::regclass AND conname = 'sede_caf_movimientos_inventario_fk') THEN
    ALTER TABLE "caf_movimientos_inventario" ADD CONSTRAINT "sede_caf_movimientos_inventario_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_movimientos_inventario_idx" ON "caf_movimientos_inventario"("sede_establecimiento_id");

ALTER TABLE "caf_notificaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"caf_notificaciones"'::regclass AND conname = 'sede_caf_notificaciones_fk') THEN
    ALTER TABLE "caf_notificaciones" ADD CONSTRAINT "sede_caf_notificaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_caf_notificaciones_idx" ON "caf_notificaciones"("sede_establecimiento_id");

ALTER TABLE "activos_zonas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_zonas"'::regclass AND conname = 'sede_activos_zonas_fk') THEN
    ALTER TABLE "activos_zonas" ADD CONSTRAINT "sede_activos_zonas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_zonas_idx" ON "activos_zonas"("sede_establecimiento_id");

ALTER TABLE "activos_areas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_areas"'::regclass AND conname = 'sede_activos_areas_fk') THEN
    ALTER TABLE "activos_areas" ADD CONSTRAINT "sede_activos_areas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_areas_idx" ON "activos_areas"("sede_establecimiento_id");

ALTER TABLE "activos_custodios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_custodios"'::regclass AND conname = 'sede_activos_custodios_fk') THEN
    ALTER TABLE "activos_custodios" ADD CONSTRAINT "sede_activos_custodios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_custodios_idx" ON "activos_custodios"("sede_establecimiento_id");

ALTER TABLE "activos_fijos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_fijos"'::regclass AND conname = 'sede_activos_fijos_fk') THEN
    ALTER TABLE "activos_fijos" ADD CONSTRAINT "sede_activos_fijos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_fijos_idx" ON "activos_fijos"("sede_establecimiento_id");

ALTER TABLE "activos_asignaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_asignaciones"'::regclass AND conname = 'sede_activos_asignaciones_fk') THEN
    ALTER TABLE "activos_asignaciones" ADD CONSTRAINT "sede_activos_asignaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_asignaciones_idx" ON "activos_asignaciones"("sede_establecimiento_id");

ALTER TABLE "activos_salidas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"activos_salidas"'::regclass AND conname = 'sede_activos_salidas_fk') THEN
    ALTER TABLE "activos_salidas" ADD CONSTRAINT "sede_activos_salidas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_activos_salidas_idx" ON "activos_salidas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_notas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_notas"'::regclass AND conname = 'sede_enfermeria_notas_fk') THEN
    ALTER TABLE "enfermeria_notas" ADD CONSTRAINT "sede_enfermeria_notas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_notas_idx" ON "enfermeria_notas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_planes_cuidado" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_planes_cuidado"'::regclass AND conname = 'sede_enfermeria_planes_cuidado_fk') THEN
    ALTER TABLE "enfermeria_planes_cuidado" ADD CONSTRAINT "sede_enfermeria_planes_cuidado_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_planes_cuidado_idx" ON "enfermeria_planes_cuidado"("sede_establecimiento_id");

ALTER TABLE "enfermeria_balance_hidrico" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_balance_hidrico"'::regclass AND conname = 'sede_enfermeria_balance_hidrico_fk') THEN
    ALTER TABLE "enfermeria_balance_hidrico" ADD CONSTRAINT "sede_enfermeria_balance_hidrico_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_balance_hidrico_idx" ON "enfermeria_balance_hidrico"("sede_establecimiento_id");

ALTER TABLE "enfermeria_valoraciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_valoraciones"'::regclass AND conname = 'sede_enfermeria_valoraciones_fk') THEN
    ALTER TABLE "enfermeria_valoraciones" ADD CONSTRAINT "sede_enfermeria_valoraciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_valoraciones_idx" ON "enfermeria_valoraciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_administraciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_administraciones"'::regclass AND conname = 'sede_enfermeria_administraciones_fk') THEN
    ALTER TABLE "enfermeria_administraciones" ADD CONSTRAINT "sede_enfermeria_administraciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_administraciones_idx" ON "enfermeria_administraciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_asignaciones_turno" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_asignaciones_turno"'::regclass AND conname = 'sede_enfermeria_asignaciones_turno_fk') THEN
    ALTER TABLE "enfermeria_asignaciones_turno" ADD CONSTRAINT "sede_enfermeria_asignaciones_turno_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_asignaciones_turno_idx" ON "enfermeria_asignaciones_turno"("sede_establecimiento_id");

ALTER TABLE "enfermeria_produccion_diaria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_produccion_diaria"'::regclass AND conname = 'sede_enfermeria_produccion_diaria_fk') THEN
    ALTER TABLE "enfermeria_produccion_diaria" ADD CONSTRAINT "sede_enfermeria_produccion_diaria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_produccion_diaria_idx" ON "enfermeria_produccion_diaria"("sede_establecimiento_id");

ALTER TABLE "enfermeria_pedidos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_pedidos"'::regclass AND conname = 'sede_enfermeria_pedidos_fk') THEN
    ALTER TABLE "enfermeria_pedidos" ADD CONSTRAINT "sede_enfermeria_pedidos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_pedidos_idx" ON "enfermeria_pedidos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_pedidos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_pedidos_detalle"'::regclass AND conname = 'sede_enfermeria_pedidos_detalle_fk') THEN
    ALTER TABLE "enfermeria_pedidos_detalle" ADD CONSTRAINT "sede_enfermeria_pedidos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_pedidos_detalle_idx" ON "enfermeria_pedidos_detalle"("sede_establecimiento_id");

ALTER TABLE "inventarios_fisicos_cabecera" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios_fisicos_cabecera"'::regclass AND conname = 'sede_inventarios_fisicos_cabecera_fk') THEN
    ALTER TABLE "inventarios_fisicos_cabecera" ADD CONSTRAINT "sede_inventarios_fisicos_cabecera_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_fisicos_cabecera_idx" ON "inventarios_fisicos_cabecera"("sede_establecimiento_id");

ALTER TABLE "inventarios_fisicos_detalle" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"inventarios_fisicos_detalle"'::regclass AND conname = 'sede_inventarios_fisicos_detalle_fk') THEN
    ALTER TABLE "inventarios_fisicos_detalle" ADD CONSTRAINT "sede_inventarios_fisicos_detalle_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_inventarios_fisicos_detalle_idx" ON "inventarios_fisicos_detalle"("sede_establecimiento_id");

ALTER TABLE "bitacora_almacen" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"bitacora_almacen"'::regclass AND conname = 'sede_bitacora_almacen_fk') THEN
    ALTER TABLE "bitacora_almacen" ADD CONSTRAINT "sede_bitacora_almacen_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_bitacora_almacen_idx" ON "bitacora_almacen"("sede_establecimiento_id");

ALTER TABLE "iin_almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_almacenes"'::regclass AND conname = 'sede_iin_almacenes_fk') THEN
    ALTER TABLE "iin_almacenes" ADD CONSTRAINT "sede_iin_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_almacenes_idx" ON "iin_almacenes"("sede_establecimiento_id");

ALTER TABLE "iin_ingresos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_ingresos"'::regclass AND conname = 'sede_iin_ingresos_fk') THEN
    ALTER TABLE "iin_ingresos" ADD CONSTRAINT "sede_iin_ingresos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_ingresos_idx" ON "iin_ingresos"("sede_establecimiento_id");

ALTER TABLE "iin_lotes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_lotes"'::regclass AND conname = 'sede_iin_lotes_fk') THEN
    ALTER TABLE "iin_lotes" ADD CONSTRAINT "sede_iin_lotes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_lotes_idx" ON "iin_lotes"("sede_establecimiento_id");

ALTER TABLE "iin_salidas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_salidas"'::regclass AND conname = 'sede_iin_salidas_fk') THEN
    ALTER TABLE "iin_salidas" ADD CONSTRAINT "sede_iin_salidas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_salidas_idx" ON "iin_salidas"("sede_establecimiento_id");

ALTER TABLE "iin_salida_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_salida_detalles"'::regclass AND conname = 'sede_iin_salida_detalles_fk') THEN
    ALTER TABLE "iin_salida_detalles" ADD CONSTRAINT "sede_iin_salida_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_salida_detalles_idx" ON "iin_salida_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_cierres" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_cierres"'::regclass AND conname = 'sede_iin_cierres_fk') THEN
    ALTER TABLE "iin_cierres" ADD CONSTRAINT "sede_iin_cierres_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_cierres_idx" ON "iin_cierres"("sede_establecimiento_id");

ALTER TABLE "iin_cierre_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_cierre_detalles"'::regclass AND conname = 'sede_iin_cierre_detalles_fk') THEN
    ALTER TABLE "iin_cierre_detalles" ADD CONSTRAINT "sede_iin_cierre_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_cierre_detalles_idx" ON "iin_cierre_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_ajustes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_ajustes"'::regclass AND conname = 'sede_iin_ajustes_fk') THEN
    ALTER TABLE "iin_ajustes" ADD CONSTRAINT "sede_iin_ajustes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_ajustes_idx" ON "iin_ajustes"("sede_establecimiento_id");

ALTER TABLE "iin_stock_minimos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_stock_minimos"'::regclass AND conname = 'sede_iin_stock_minimos_fk') THEN
    ALTER TABLE "iin_stock_minimos" ADD CONSTRAINT "sede_iin_stock_minimos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_stock_minimos_idx" ON "iin_stock_minimos"("sede_establecimiento_id");

ALTER TABLE "iin_usuario_almacenes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_usuario_almacenes"'::regclass AND conname = 'sede_iin_usuario_almacenes_fk') THEN
    ALTER TABLE "iin_usuario_almacenes" ADD CONSTRAINT "sede_iin_usuario_almacenes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_usuario_almacenes_idx" ON "iin_usuario_almacenes"("sede_establecimiento_id");

ALTER TABLE "iin_transferencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_transferencias"'::regclass AND conname = 'sede_iin_transferencias_fk') THEN
    ALTER TABLE "iin_transferencias" ADD CONSTRAINT "sede_iin_transferencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_transferencias_idx" ON "iin_transferencias"("sede_establecimiento_id");

ALTER TABLE "iin_transferencia_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_transferencia_detalles"'::regclass AND conname = 'sede_iin_transferencia_detalles_fk') THEN
    ALTER TABLE "iin_transferencia_detalles" ADD CONSTRAINT "sede_iin_transferencia_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_transferencia_detalles_idx" ON "iin_transferencia_detalles"("sede_establecimiento_id");

ALTER TABLE "iin_reembolsos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_reembolsos"'::regclass AND conname = 'sede_iin_reembolsos_fk') THEN
    ALTER TABLE "iin_reembolsos" ADD CONSTRAINT "sede_iin_reembolsos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_reembolsos_idx" ON "iin_reembolsos"("sede_establecimiento_id");

ALTER TABLE "iin_reembolso_detalles" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"iin_reembolso_detalles"'::regclass AND conname = 'sede_iin_reembolso_detalles_fk') THEN
    ALTER TABLE "iin_reembolso_detalles" ADD CONSTRAINT "sede_iin_reembolso_detalles_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_iin_reembolso_detalles_idx" ON "iin_reembolso_detalles"("sede_establecimiento_id");

ALTER TABLE "alergias_paciente" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"alergias_paciente"'::regclass AND conname = 'sede_alergias_paciente_fk') THEN
    ALTER TABLE "alergias_paciente" ADD CONSTRAINT "sede_alergias_paciente_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_alergias_paciente_idx" ON "alergias_paciente"("sede_establecimiento_id");

ALTER TABLE "antecedentes_paciente" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"antecedentes_paciente"'::regclass AND conname = 'sede_antecedentes_paciente_fk') THEN
    ALTER TABLE "antecedentes_paciente" ADD CONSTRAINT "sede_antecedentes_paciente_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_antecedentes_paciente_idx" ON "antecedentes_paciente"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleados" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleados"'::regclass AND conname = 'sede_rrhh_empleados_fk') THEN
    ALTER TABLE "rrhh_empleados" ADD CONSTRAINT "sede_rrhh_empleados_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleados_idx" ON "rrhh_empleados"("sede_establecimiento_id");

ALTER TABLE "rrhh_contratos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_contratos"'::regclass AND conname = 'sede_rrhh_contratos_fk') THEN
    ALTER TABLE "rrhh_contratos" ADD CONSTRAINT "sede_rrhh_contratos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_contratos_idx" ON "rrhh_contratos"("sede_establecimiento_id");

ALTER TABLE "rrhh_asistencias" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_asistencias"'::regclass AND conname = 'sede_rrhh_asistencias_fk') THEN
    ALTER TABLE "rrhh_asistencias" ADD CONSTRAINT "sede_rrhh_asistencias_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_asistencias_idx" ON "rrhh_asistencias"("sede_establecimiento_id");

ALTER TABLE "rrhh_saldos_vacacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_saldos_vacacion"'::regclass AND conname = 'sede_rrhh_saldos_vacacion_fk') THEN
    ALTER TABLE "rrhh_saldos_vacacion" ADD CONSTRAINT "sede_rrhh_saldos_vacacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_saldos_vacacion_idx" ON "rrhh_saldos_vacacion"("sede_establecimiento_id");

ALTER TABLE "rrhh_solicitudes_vacacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_solicitudes_vacacion"'::regclass AND conname = 'sede_rrhh_solicitudes_vacacion_fk') THEN
    ALTER TABLE "rrhh_solicitudes_vacacion" ADD CONSTRAINT "sede_rrhh_solicitudes_vacacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_solicitudes_vacacion_idx" ON "rrhh_solicitudes_vacacion"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleado_supervisores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleado_supervisores"'::regclass AND conname = 'sede_rrhh_empleado_supervisores_fk') THEN
    ALTER TABLE "rrhh_empleado_supervisores" ADD CONSTRAINT "sede_rrhh_empleado_supervisores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleado_supervisores_idx" ON "rrhh_empleado_supervisores"("sede_establecimiento_id");

ALTER TABLE "rrhh_empleado_documentos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_empleado_documentos"'::regclass AND conname = 'sede_rrhh_empleado_documentos_fk') THEN
    ALTER TABLE "rrhh_empleado_documentos" ADD CONSTRAINT "sede_rrhh_empleado_documentos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_empleado_documentos_idx" ON "rrhh_empleado_documentos"("sede_establecimiento_id");

ALTER TABLE "rrhh_auditoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_auditoria"'::regclass AND conname = 'sede_rrhh_auditoria_fk') THEN
    ALTER TABLE "rrhh_auditoria" ADD CONSTRAINT "sede_rrhh_auditoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_auditoria_idx" ON "rrhh_auditoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_expedientes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_expedientes"'::regclass AND conname = 'sede_rrhh_expedientes_fk') THEN
    ALTER TABLE "rrhh_expedientes" ADD CONSTRAINT "sede_rrhh_expedientes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_expedientes_idx" ON "rrhh_expedientes"("sede_establecimiento_id");

ALTER TABLE "rrhh_permisos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_permisos"'::regclass AND conname = 'sede_rrhh_permisos_fk') THEN
    ALTER TABLE "rrhh_permisos" ADD CONSTRAINT "sede_rrhh_permisos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_permisos_idx" ON "rrhh_permisos"("sede_establecimiento_id");

ALTER TABLE "rrhh_certificados_cit" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_certificados_cit"'::regclass AND conname = 'sede_rrhh_certificados_cit_fk') THEN
    ALTER TABLE "rrhh_certificados_cit" ADD CONSTRAINT "sede_rrhh_certificados_cit_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_certificados_cit_idx" ON "rrhh_certificados_cit"("sede_establecimiento_id");

ALTER TABLE "rrhh_adendas_consultoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_adendas_consultoria"'::regclass AND conname = 'sede_rrhh_adendas_consultoria_fk') THEN
    ALTER TABLE "rrhh_adendas_consultoria" ADD CONSTRAINT "sede_rrhh_adendas_consultoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_adendas_consultoria_idx" ON "rrhh_adendas_consultoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_informes_consultoria" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_informes_consultoria"'::regclass AND conname = 'sede_rrhh_informes_consultoria_fk') THEN
    ALTER TABLE "rrhh_informes_consultoria" ADD CONSTRAINT "sede_rrhh_informes_consultoria_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_informes_consultoria_idx" ON "rrhh_informes_consultoria"("sede_establecimiento_id");

ALTER TABLE "rrhh_declaraciones_juradas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"rrhh_declaraciones_juradas"'::regclass AND conname = 'sede_rrhh_declaraciones_juradas_fk') THEN
    ALTER TABLE "rrhh_declaraciones_juradas" ADD CONSTRAINT "sede_rrhh_declaraciones_juradas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_rrhh_declaraciones_juradas_idx" ON "rrhh_declaraciones_juradas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_grupos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_grupos"'::regclass AND conname = 'sede_enfermeria_grupos_fk') THEN
    ALTER TABLE "enfermeria_grupos" ADD CONSTRAINT "sede_enfermeria_grupos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_grupos_idx" ON "enfermeria_grupos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_puestos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_puestos"'::regclass AND conname = 'sede_enfermeria_puestos_fk') THEN
    ALTER TABLE "enfermeria_puestos" ADD CONSTRAINT "sede_enfermeria_puestos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_puestos_idx" ON "enfermeria_puestos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_roles_mensuales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_roles_mensuales"'::regclass AND conname = 'sede_enfermeria_roles_mensuales_fk') THEN
    ALTER TABLE "enfermeria_roles_mensuales" ADD CONSTRAINT "sede_enfermeria_roles_mensuales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_roles_mensuales_idx" ON "enfermeria_roles_mensuales"("sede_establecimiento_id");

ALTER TABLE "enfermeria_rol_turnos" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_rol_turnos"'::regclass AND conname = 'sede_enfermeria_rol_turnos_fk') THEN
    ALTER TABLE "enfermeria_rol_turnos" ADD CONSTRAINT "sede_enfermeria_rol_turnos_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_rol_turnos_idx" ON "enfermeria_rol_turnos"("sede_establecimiento_id");

ALTER TABLE "enfermeria_novedades" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_novedades"'::regclass AND conname = 'sede_enfermeria_novedades_fk') THEN
    ALTER TABLE "enfermeria_novedades" ADD CONSTRAINT "sede_enfermeria_novedades_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_novedades_idx" ON "enfermeria_novedades"("sede_establecimiento_id");

ALTER TABLE "enfermeria_rotaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_rotaciones"'::regclass AND conname = 'sede_enfermeria_rotaciones_fk') THEN
    ALTER TABLE "enfermeria_rotaciones" ADD CONSTRAINT "sede_enfermeria_rotaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_rotaciones_idx" ON "enfermeria_rotaciones"("sede_establecimiento_id");

ALTER TABLE "enfermeria_permutas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_permutas"'::regclass AND conname = 'sede_enfermeria_permutas_fk') THEN
    ALTER TABLE "enfermeria_permutas" ADD CONSTRAINT "sede_enfermeria_permutas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_permutas_idx" ON "enfermeria_permutas"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informes_diarios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informes_diarios"'::regclass AND conname = 'sede_enfermeria_informes_diarios_fk') THEN
    ALTER TABLE "enfermeria_informes_diarios" ADD CONSTRAINT "sede_enfermeria_informes_diarios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informes_diarios_idx" ON "enfermeria_informes_diarios"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informe_reportes" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informe_reportes"'::regclass AND conname = 'sede_enfermeria_informe_reportes_fk') THEN
    ALTER TABLE "enfermeria_informe_reportes" ADD CONSTRAINT "sede_enfermeria_informe_reportes_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informe_reportes_idx" ON "enfermeria_informe_reportes"("sede_establecimiento_id");

ALTER TABLE "enfermeria_informe_valores" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_informe_valores"'::regclass AND conname = 'sede_enfermeria_informe_valores_fk') THEN
    ALTER TABLE "enfermeria_informe_valores" ADD CONSTRAINT "sede_enfermeria_informe_valores_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_informe_valores_idx" ON "enfermeria_informe_valores"("sede_establecimiento_id");

ALTER TABLE "enfermeria_cuaderno_internacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_cuaderno_internacion"'::regclass AND conname = 'sede_enfermeria_cuaderno_internacion_fk') THEN
    ALTER TABLE "enfermeria_cuaderno_internacion" ADD CONSTRAINT "sede_enfermeria_cuaderno_internacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_cuaderno_internacion_idx" ON "enfermeria_cuaderno_internacion"("sede_establecimiento_id");

ALTER TABLE "enfermeria_cuaderno_emergencia" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"enfermeria_cuaderno_emergencia"'::regclass AND conname = 'sede_enfermeria_cuaderno_emergencia_fk') THEN
    ALTER TABLE "enfermeria_cuaderno_emergencia" ADD CONSTRAINT "sede_enfermeria_cuaderno_emergencia_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_enfermeria_cuaderno_emergencia_idx" ON "enfermeria_cuaderno_emergencia"("sede_establecimiento_id");

ALTER TABLE "certificados_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"certificados_incapacidad"'::regclass AND conname = 'sede_certificados_incapacidad_fk') THEN
    ALTER TABLE "certificados_incapacidad" ADD CONSTRAINT "sede_certificados_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_certificados_incapacidad_idx" ON "certificados_incapacidad"("sede_establecimiento_id");

ALTER TABLE "transiciones_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"transiciones_incapacidad"'::regclass AND conname = 'sede_transiciones_incapacidad_fk') THEN
    ALTER TABLE "transiciones_incapacidad" ADD CONSTRAINT "sede_transiciones_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_transiciones_incapacidad_idx" ON "transiciones_incapacidad"("sede_establecimiento_id");

ALTER TABLE "observaciones_incapacidad" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"observaciones_incapacidad"'::regclass AND conname = 'sede_observaciones_incapacidad_fk') THEN
    ALTER TABLE "observaciones_incapacidad" ADD CONSTRAINT "sede_observaciones_incapacidad_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_observaciones_incapacidad_idx" ON "observaciones_incapacidad"("sede_establecimiento_id");

ALTER TABLE "altas_medicas" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"altas_medicas"'::regclass AND conname = 'sede_altas_medicas_fk') THEN
    ALTER TABLE "altas_medicas" ADD CONSTRAINT "sede_altas_medicas_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_altas_medicas_idx" ON "altas_medicas"("sede_establecimiento_id");

ALTER TABLE "calculos_subsidio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"calculos_subsidio"'::regclass AND conname = 'sede_calculos_subsidio_fk') THEN
    ALTER TABLE "calculos_subsidio" ADD CONSTRAINT "sede_calculos_subsidio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_calculos_subsidio_idx" ON "calculos_subsidio"("sede_establecimiento_id");

ALTER TABLE "ausencias_laborales" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"ausencias_laborales"'::regclass AND conname = 'sede_ausencias_laborales_fk') THEN
    ALTER TABLE "ausencias_laborales" ADD CONSTRAINT "sede_ausencias_laborales_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_ausencias_laborales_idx" ON "ausencias_laborales"("sede_establecimiento_id");

ALTER TABLE "pagos_subsidio" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"pagos_subsidio"'::regclass AND conname = 'sede_pagos_subsidio_fk') THEN
    ALTER TABLE "pagos_subsidio" ADD CONSTRAINT "sede_pagos_subsidio_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_pagos_subsidio_idx" ON "pagos_subsidio"("sede_establecimiento_id");

ALTER TABLE "solicitudes_reconocimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"solicitudes_reconocimiento"'::regclass AND conname = 'sede_solicitudes_reconocimiento_fk') THEN
    ALTER TABLE "solicitudes_reconocimiento" ADD CONSTRAINT "sede_solicitudes_reconocimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_solicitudes_reconocimiento_idx" ON "solicitudes_reconocimiento"("sede_establecimiento_id");

ALTER TABLE "observaciones_reconocimiento" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"observaciones_reconocimiento"'::regclass AND conname = 'sede_observaciones_reconocimiento_fk') THEN
    ALTER TABLE "observaciones_reconocimiento" ADD CONSTRAINT "sede_observaciones_reconocimiento_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_observaciones_reconocimiento_idx" ON "observaciones_reconocimiento"("sede_establecimiento_id");

ALTER TABLE "compensaciones" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"compensaciones"'::regclass AND conname = 'sede_compensaciones_fk') THEN
    ALTER TABLE "compensaciones" ADD CONSTRAINT "sede_compensaciones_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_compensaciones_idx" ON "compensaciones"("sede_establecimiento_id");

ALTER TABLE "formularios" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"formularios"'::regclass AND conname = 'sede_formularios_fk') THEN
    ALTER TABLE "formularios" ADD CONSTRAINT "sede_formularios_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_formularios_idx" ON "formularios"("sede_establecimiento_id");

ALTER TABLE "movimientos_formulario" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"movimientos_formulario"'::regclass AND conname = 'sede_movimientos_formulario_fk') THEN
    ALTER TABLE "movimientos_formulario" ADD CONSTRAINT "sede_movimientos_formulario_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_movimientos_formulario_idx" ON "movimientos_formulario"("sede_establecimiento_id");

ALTER TABLE "lotes_desvinculacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"lotes_desvinculacion"'::regclass AND conname = 'sede_lotes_desvinculacion_fk') THEN
    ALTER TABLE "lotes_desvinculacion" ADD CONSTRAINT "sede_lotes_desvinculacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_lotes_desvinculacion_idx" ON "lotes_desvinculacion"("sede_establecimiento_id");

ALTER TABLE "detalles_lote_desvinculacion" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"detalles_lote_desvinculacion"'::regclass AND conname = 'sede_detalles_lote_desvinculacion_fk') THEN
    ALTER TABLE "detalles_lote_desvinculacion" ADD CONSTRAINT "sede_detalles_lote_desvinculacion_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_detalles_lote_desvinculacion_idx" ON "detalles_lote_desvinculacion"("sede_establecimiento_id");

ALTER TABLE "api_tokens" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"api_tokens"'::regclass AND conname = 'sede_api_tokens_fk') THEN
    ALTER TABLE "api_tokens" ADD CONSTRAINT "sede_api_tokens_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_api_tokens_idx" ON "api_tokens"("sede_establecimiento_id");

ALTER TABLE "accesos_api" ADD COLUMN IF NOT EXISTS "sede_establecimiento_id" INTEGER;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid = '"accesos_api"'::regclass AND conname = 'sede_accesos_api_fk') THEN
    ALTER TABLE "accesos_api" ADD CONSTRAINT "sede_accesos_api_fk" FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "sede_accesos_api_idx" ON "accesos_api"("sede_establecimiento_id");

ALTER TABLE farmadoc_notificaciones DROP CONSTRAINT IF EXISTS farmadoc_notif_dedupe_key;
DROP INDEX IF EXISTS farmadoc_notif_dedupe_key;
CREATE UNIQUE INDEX IF NOT EXISTS farmadoc_notif_sede_dedupe_key ON farmadoc_notificaciones
  (fdn_usuario_id, fdn_tipo, fdn_periodo_mes, fdn_periodo_anio, sede_establecimiento_id);
