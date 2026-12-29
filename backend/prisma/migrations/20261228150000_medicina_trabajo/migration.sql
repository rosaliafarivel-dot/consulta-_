-- CreateTable
CREATE TABLE "mdt_funciones" (
    "sede_establecimiento_id" INTEGER,
    "mdf_id" SERIAL NOT NULL,
    "mdf_usuario_id" INTEGER NOT NULL,
    "mdf_funcion" TEXT NOT NULL,

    CONSTRAINT "mdt_funciones_pkey" PRIMARY KEY ("mdf_id")
);

-- CreateTable
CREATE TABLE "mdt_medicos" (
    "sede_establecimiento_id" INTEGER,
    "mdm_id" SERIAL NOT NULL,
    "mdm_medico_id" INTEGER NOT NULL,
    "mdm_tipo" TEXT NOT NULL,
    "mdm_consultorio" INTEGER,
    "mdm_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "mdt_medicos_pkey" PRIMARY KEY ("mdm_id")
);

-- CreateTable
CREATE TABLE "mdt_configuracion" (
    "sede_establecimiento_id" INTEGER,
    "mdc_id" SERIAL NOT NULL,
    "mdc_dir_medicina" TEXT NOT NULL DEFAULT '',
    "mdc_horario_revision" TEXT NOT NULL DEFAULT '',
    "mdc_dir_laboratorio" TEXT NOT NULL DEFAULT '',
    "mdc_tel_laboratorio" TEXT NOT NULL DEFAULT '',
    "mdc_horario_laboratorio" TEXT NOT NULL DEFAULT '',
    "mdc_dir_rayos_x" TEXT NOT NULL DEFAULT '',
    "mdc_tel_rayos_x" TEXT NOT NULL DEFAULT '',
    "mdc_horario_rayos_x" TEXT NOT NULL DEFAULT '',
    "mdc_nombre_encargado" TEXT NOT NULL DEFAULT '',
    "mdc_cargo_encargado" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "mdt_configuracion_pkey" PRIMARY KEY ("mdc_id")
);

-- CreateTable
CREATE TABLE "mdt_examenes" (
    "sede_establecimiento_id" INTEGER,
    "mde_id" SERIAL NOT NULL,
    "mde_tipo" TEXT NOT NULL,
    "mde_nro_recibo" TEXT NOT NULL DEFAULT '',
    "mde_nro_sigep" TEXT NOT NULL DEFAULT '',
    "mde_apellido_paterno" TEXT NOT NULL,
    "mde_apellido_materno" TEXT NOT NULL DEFAULT '',
    "mde_nombres" TEXT NOT NULL,
    "mde_sexo" TEXT NOT NULL,
    "mde_fecha_nacimiento" DATE NOT NULL,
    "mde_posible_embarazo" BOOLEAN NOT NULL DEFAULT false,
    "mde_empresa_id" INTEGER NOT NULL,
    "mde_empresa" TEXT NOT NULL,
    "mde_fecha_ingreso" DATE NOT NULL,
    "mde_telefono" TEXT NOT NULL DEFAULT '',
    "mde_telefono_encargado" TEXT NOT NULL DEFAULT '',
    "mde_fecha_solicitud" DATE NOT NULL,
    "mde_fecha_programada" DATE NOT NULL,
    "mde_fecha_revision" DATE,
    "mde_fecha_caducidad" DATE,
    "mde_ficha" INTEGER NOT NULL,
    "mde_hora_cita" TEXT NOT NULL,
    "mde_laboratorio" BOOLEAN NOT NULL DEFAULT true,
    "mde_rayos_x" BOOLEAN NOT NULL DEFAULT true,
    "mde_observaciones" TEXT NOT NULL DEFAULT '',
    "mde_reprogramado" BOOLEAN NOT NULL DEFAULT false,
    "mde_motivo_cambio" TEXT NOT NULL DEFAULT '',
    "mde_modificado_por" TEXT,
    "mde_modificado_en" TIMESTAMP(3),
    "mde_anulado" BOOLEAN NOT NULL DEFAULT false,
    "mde_motivo_anulacion" TEXT NOT NULL DEFAULT '',
    "mde_anulado_por" TEXT,
    "mde_anulado_en" TIMESTAMP(3),
    "mde_creado_por_id" INTEGER NOT NULL,
    "mde_creado_por" TEXT NOT NULL,
    "mde_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mdt_examenes_pkey" PRIMARY KEY ("mde_id")
);

-- CreateTable
CREATE TABLE "mdt_auditoria" (
    "sede_establecimiento_id" INTEGER,
    "mda_id" SERIAL NOT NULL,
    "mda_usuario_id" INTEGER NOT NULL,
    "mda_usuario" TEXT NOT NULL,
    "mda_accion" TEXT NOT NULL,
    "mda_detalle" TEXT NOT NULL,
    "mda_creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mdt_auditoria_pkey" PRIMARY KEY ("mda_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "mdt_funciones_sede_usuario_key" ON "mdt_funciones"("sede_establecimiento_id", "mdf_usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_medicos_sede_medico_key" ON "mdt_medicos"("sede_establecimiento_id", "mdm_medico_id");

-- CreateIndex
CREATE UNIQUE INDEX "mdt_configuracion_sede_key" ON "mdt_configuracion"("sede_establecimiento_id");

-- CreateIndex
CREATE INDEX "mdt_examenes_sede_tipo_solicitud_idx" ON "mdt_examenes"("sede_establecimiento_id", "mde_tipo", "mde_fecha_solicitud");

-- CreateIndex
CREATE INDEX "mdt_examenes_sede_programada_idx" ON "mdt_examenes"("sede_establecimiento_id", "mde_fecha_programada");

-- CreateIndex
CREATE INDEX "mdt_auditoria_sede_fecha_idx" ON "mdt_auditoria"("sede_establecimiento_id", "mda_creado_en");


-- Una ficha vigente no se repite el mismo día en la misma sucursal; al anular, la ficha queda libre.
CREATE UNIQUE INDEX "mdt_examenes_ficha_vigente_key" ON "mdt_examenes"("sede_establecimiento_id", "mde_fecha_programada", "mde_ficha") WHERE NOT "mde_anulado";
ALTER TABLE "mdt_examenes" ADD CONSTRAINT "mdt_examenes_valores" CHECK (
  "mde_tipo" IN ('PRE', 'POST', 'CONTROL') AND "mde_sexo" IN ('M', 'F') AND "mde_ficha" BETWEEN 1 AND 56 AND NOT ("mde_posible_embarazo" AND "mde_rayos_x"));
ALTER TABLE "mdt_medicos" ADD CONSTRAINT "mdt_medicos_tipo" CHECK ("mdm_tipo" IN ('TRABAJO', 'GENERAL', 'RADIOLOGO'));

-- Sede propietaria de cada registro.
DO $$
DECLARE tabla TEXT;
BEGIN
  FOREACH tabla IN ARRAY ARRAY['mdt_funciones', 'mdt_medicos', 'mdt_configuracion', 'mdt_examenes', 'mdt_auditoria']
  LOOP
    EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY ("sede_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE', tabla, 'sede_' || tabla || '_fk');
  END LOOP;
END $$;
