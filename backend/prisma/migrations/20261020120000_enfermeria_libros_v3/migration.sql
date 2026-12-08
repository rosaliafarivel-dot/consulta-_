-- Cuaderno de internación, cuaderno de emergencia e informe diario de producción por servicios (Enfermería).

CREATE TABLE "enfermeria_informe_servicios" (
  "eis_id" SERIAL PRIMARY KEY,
  "eis_codigo" TEXT NOT NULL UNIQUE,
  "eis_nombre" TEXT NOT NULL,
  "eis_tipo" TEXT NOT NULL,
  "eis_etiqueta_firma" TEXT NOT NULL,
  "eis_orden" INTEGER NOT NULL DEFAULT 0,
  "eis_activo" BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE "enfermeria_informe_columnas" (
  "eic_id" SERIAL PRIMARY KEY,
  "eic_codigo" TEXT NOT NULL UNIQUE,
  "eic_nombre" TEXT NOT NULL,
  "eic_orden" INTEGER NOT NULL DEFAULT 0,
  "eic_activo" BOOLEAN NOT NULL DEFAULT TRUE,
  "eic_validada" BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE "enfermeria_informes_diarios" (
  "eid_id" SERIAL PRIMARY KEY,
  "eid_fecha" DATE NOT NULL UNIQUE,
  "eid_estado" TEXT NOT NULL DEFAULT 'abierto',
  "eid_supervisora" TEXT,
  "eid_cerrado_en" TIMESTAMP(3),
  "eid_cerrado_por" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eid_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE "enfermeria_informe_reportes" (
  "eir_id" SERIAL PRIMARY KEY,
  "eir_informe_id" INTEGER NOT NULL REFERENCES "enfermeria_informes_diarios"("eid_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "eir_servicio_id" INTEGER NOT NULL REFERENCES "enfermeria_informe_servicios"("eis_id") ON UPDATE CASCADE,
  "eir_responsable" TEXT,
  "eir_observacion" TEXT,
  "eir_usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eir_reportado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enfermeria_informe_reportes_informe_servicio_key" UNIQUE ("eir_informe_id", "eir_servicio_id")
);

CREATE TABLE "enfermeria_informe_valores" (
  "eiv_id" SERIAL PRIMARY KEY,
  "eiv_informe_id" INTEGER NOT NULL REFERENCES "enfermeria_informes_diarios"("eid_id") ON DELETE CASCADE ON UPDATE CASCADE,
  "eiv_servicio_id" INTEGER NOT NULL REFERENCES "enfermeria_informe_servicios"("eis_id") ON UPDATE CASCADE,
  "eiv_columna_id" INTEGER NOT NULL REFERENCES "enfermeria_informe_columnas"("eic_id") ON UPDATE CASCADE,
  "eiv_valor" INTEGER NOT NULL,
  CONSTRAINT "enfermeria_informe_valores_unico_key" UNIQUE ("eiv_informe_id", "eiv_servicio_id", "eiv_columna_id")
);

CREATE TABLE "enfermeria_cuaderno_internacion" (
  "eci_id" SERIAL PRIMARY KEY,
  "eci_servicio_id" INTEGER NOT NULL REFERENCES "enfermeria_informe_servicios"("eis_id") ON UPDATE CASCADE,
  "eci_pieza" TEXT NOT NULL,
  "eci_asegurado" TEXT NOT NULL,
  "eci_beneficiario" TEXT,
  "eci_matricula" TEXT,
  "eci_edad" INTEGER,
  "eci_telefono" TEXT,
  "eci_fecha_ingreso" TIMESTAMP(3) NOT NULL,
  "eci_diagnostico_ingreso" TEXT NOT NULL,
  "eci_distrito" TEXT,
  "eci_medico_tratante" TEXT,
  "eci_diagnostico_egreso" TEXT,
  "eci_fecha_egreso" TIMESTAMP(3),
  "eci_tipo_egreso" TEXT,
  "eci_observaciones" TEXT,
  "eci_estado" TEXT NOT NULL DEFAULT 'internado',
  "eci_usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "eci_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "enfermeria_cuaderno_internacion_estado_servicio_idx" ON "enfermeria_cuaderno_internacion"("eci_estado", "eci_servicio_id");
CREATE INDEX "enfermeria_cuaderno_internacion_ingreso_idx" ON "enfermeria_cuaderno_internacion"("eci_fecha_ingreso");

CREATE TABLE "enfermeria_cuaderno_emergencia" (
  "ece_id" SERIAL PRIMARY KEY,
  "ece_fecha" DATE NOT NULL,
  "ece_hora" TEXT NOT NULL,
  "ece_paciente" TEXT NOT NULL,
  "ece_edad" INTEGER,
  "ece_edad_unidad" TEXT NOT NULL DEFAULT 'años',
  "ece_matricula" TEXT,
  "ece_matricula_beneficiario" TEXT,
  "ece_empresa" TEXT,
  "ece_diagnostico" TEXT NOT NULL,
  "ece_tratamiento" TEXT,
  "ece_conducta" TEXT NOT NULL DEFAULT 'ambulatorio',
  "ece_medico" TEXT,
  "ece_usuario_id" INTEGER REFERENCES "usuarios"("srs_id") ON DELETE SET NULL ON UPDATE CASCADE,
  "ece_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "enfermeria_cuaderno_emergencia_fecha_idx" ON "enfermeria_cuaderno_emergencia"("ece_fecha", "ece_hora");

-- Servicios del informe diario (hoja mecanografiada del hospital)
INSERT INTO "enfermeria_informe_servicios" ("eis_codigo","eis_nombre","eis_tipo","eis_etiqueta_firma","eis_orden") VALUES
('CONS_DENTAL','Consulta dental','consulta','CONS. DENTAL',1),
('CONS_CIR_END','Cirugía - Endoscopia (consulta)','consulta','CONS CIR-END',2),
('CARDIOLOGIA','Cardiología','consulta','CARDIOLOGÍA',3),
('OTORRINO','Otorrino','consulta','OTORRINO',4),
('UTI','UTI','internacion','UTI',5),
('UCIN','UCIN','internacion','UCIN',6),
('UTIP','UTIP','internacion','UTIP',7),
('RECUPERACION','Recuperación','internacion','RECUPERACIÓN',8),
('MED_INTERNA','Medicina interna','internacion','MED. INT.',9),
('GINECO_OBST','Gineco-obstetricia','internacion','G.O.',10),
('PEDIATRIA','Pediatría','internacion','PED.',11),
('HEMODIALISIS','Hemodiálisis','internacion','HEMODIÁLISIS',12),
('EMERGENCIA','Emergencia','internacion','EMERGENCIA',13),
('QUIROFANO','Quirófano','internacion','QUIRÓFANO',14),
('CIRUGIA','Cirugía','internacion','CIRUGÍA',15);

-- Columnas provisionales: la foto del formato no permite leer todos los títulos. La jefatura las ajusta y valida.
INSERT INTO "enfermeria_informe_columnas" ("eic_codigo","eic_nombre","eic_orden") VALUES
('PACIENTES','Nº de pacientes',1),
('PRUEBAS_RAPIDAS','Pruebas rápidas',2),
('GLICEMIA','Control de glicemia',3),
('ECG','ECG',4),
('CURACIONES','Curaciones',5),
('SUTURAS','Suturas',6),
('RETIRO_PUNTOS','Retiro de puntos',7),
('VENOCLISIS','Nº de venoclisis',8),
('INYECTABLES','Inyectables',9),
('CANALIZACIONES','Canalizaciones',10),
('NEBULIZACIONES','Nebulizaciones',11),
('MUESTRAS','Toma de muestras',12),
('CONSENTIMIENTOS','Nº de consentimientos',13),
('FALLECIDOS','Nº de fallecidos',14),
('OTROS','Otras atenciones',15);

INSERT INTO "menus" ("mns_id","mns_modulo_id","mns_nombre","mns_icono","mns_ruta","mns_padre_id","mns_orden","mns_activo") VALUES
(2720,27,'Informe diario por servicios','document-text-outline','/enfermeria/informe-diario',NULL,20,TRUE)
ON CONFLICT ("mns_id") DO UPDATE SET "mns_nombre"=EXCLUDED."mns_nombre","mns_icono"=EXCLUDED."mns_icono","mns_ruta"=EXCLUDED."mns_ruta","mns_orden"=EXCLUDED."mns_orden","mns_activo"=EXCLUDED."mns_activo";

INSERT INTO "menu_rol" ("mns_id","rls_id")
SELECT 2720, "rls_id" FROM "roles"
WHERE "rls_codigo" IN ('admin', 'medico', 'enfermeria', 'jefatura_enfermeria')
ON CONFLICT ("mns_id","rls_id") DO NOTHING;

SELECT setval(pg_get_serial_sequence('menus','mns_id'), GREATEST((SELECT MAX("mns_id") FROM "menus"),1));
