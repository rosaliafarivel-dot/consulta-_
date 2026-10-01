-- CreateTable
CREATE TABLE "establecimientos" (
    "stb_id" SERIAL NOT NULL,
    "stb_nombre" TEXT NOT NULL,
    "stb_tipo" TEXT NOT NULL,
    "stb_departamento" TEXT NOT NULL,
    "stb_ciudad" TEXT NOT NULL,
    "stb_direccion" TEXT NOT NULL,
    "stb_telefono" TEXT NOT NULL,
    "stb_nivel" TEXT NOT NULL,
    "stb_ente_gestor" TEXT NOT NULL,
    "stb_estado" TEXT NOT NULL DEFAULT 'activo',
    "stb_admin_usuario_id" INTEGER,

    CONSTRAINT "establecimientos_pkey" PRIMARY KEY ("stb_id")
);

-- CreateTable
CREATE TABLE "especialidades" (
    "spc_id" SERIAL NOT NULL,
    "spc_nombre" TEXT NOT NULL,
    "spc_descripcion" TEXT NOT NULL,
    "spc_duracion_consulta" INTEGER NOT NULL,
    "spc_fichas_virtuales" INTEGER NOT NULL,
    "spc_fichas_presenciales" INTEGER NOT NULL,
    "spc_activa" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "especialidades_pkey" PRIMARY KEY ("spc_id")
);

-- CreateTable
CREATE TABLE "consultorios" (
    "cns_id" SERIAL NOT NULL,
    "cns_nombre" TEXT NOT NULL,
    "cns_establecimiento_id" INTEGER NOT NULL,
    "cns_especialidad_id" INTEGER NOT NULL,
    "cns_piso" INTEGER NOT NULL,
    "cns_numero" TEXT NOT NULL,
    "cns_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "consultorios_pkey" PRIMARY KEY ("cns_id")
);

-- CreateTable
CREATE TABLE "medicos" (
    "mdc_id" SERIAL NOT NULL,
    "mdc_ci" TEXT NOT NULL,
    "mdc_nombre" TEXT NOT NULL,
    "mdc_apellido_paterno" TEXT NOT NULL,
    "mdc_apellido_materno" TEXT NOT NULL,
    "mdc_registro_profesional" TEXT NOT NULL,
    "mdc_especialidad_id" INTEGER NOT NULL,
    "mdc_establecimiento_id" INTEGER NOT NULL,
    "mdc_telefono" TEXT NOT NULL,
    "mdc_email" TEXT NOT NULL,
    "mdc_usuario_id" INTEGER,
    "mdc_estado" TEXT NOT NULL DEFAULT 'activo',
    "mdc_costo_hora" DOUBLE PRECISION,

    CONSTRAINT "medicos_pkey" PRIMARY KEY ("mdc_id")
);

-- CreateTable
CREATE TABLE "enfermeras" (
    "enf_id" SERIAL NOT NULL,
    "enf_ci" TEXT NOT NULL,
    "enf_nombre" TEXT NOT NULL,
    "enf_apellido_paterno" TEXT NOT NULL,
    "enf_apellido_materno" TEXT NOT NULL,
    "enf_registro_profesional" TEXT NOT NULL,
    "enf_area" TEXT NOT NULL,
    "enf_establecimiento_id" INTEGER NOT NULL,
    "enf_telefono" TEXT NOT NULL,
    "enf_email" TEXT NOT NULL,
    "enf_usuario_id" INTEGER,
    "enf_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "enfermeras_pkey" PRIMARY KEY ("enf_id")
);

-- CreateTable
CREATE TABLE "diagnosticos" (
    "dgn_id" SERIAL NOT NULL,
    "dgn_codigo_cie10" TEXT NOT NULL,
    "dgn_nombre" TEXT NOT NULL,
    "dgn_categoria" TEXT NOT NULL,
    "dgn_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "diagnosticos_pkey" PRIMARY KEY ("dgn_id")
);

-- CreateTable
CREATE TABLE "medicamentos" (
    "mdm_id" SERIAL NOT NULL,
    "mdm_codigo" TEXT NOT NULL,
    "mdm_nombre_comercial" TEXT NOT NULL,
    "mdm_principio_activo" TEXT NOT NULL,
    "mdm_concentracion" TEXT NOT NULL,
    "mdm_forma_farmaceutica" TEXT NOT NULL,
    "mdm_via_administracion" TEXT NOT NULL,
    "mdm_grupo_terapeutico" TEXT NOT NULL,
    "mdm_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "medicamentos_pkey" PRIMARY KEY ("mdm_id")
);

-- CreateTable
CREATE TABLE "almacenes" (
    "alm_id" SERIAL NOT NULL,
    "alm_codigo" TEXT NOT NULL,
    "alm_nombre" TEXT NOT NULL,
    "alm_ubicacion" TEXT NOT NULL,
    "alm_tipo" TEXT NOT NULL,
    "alm_activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "almacenes_pkey" PRIMARY KEY ("alm_id")
);

-- CreateTable
CREATE TABLE "empresas" (
    "mpr_id" SERIAL NOT NULL,
    "mpr_razon_social" TEXT NOT NULL,
    "mpr_nit" TEXT NOT NULL,
    "mpr_direccion" TEXT NOT NULL,
    "mpr_telefono" TEXT NOT NULL,
    "mpr_sector" TEXT NOT NULL,
    "mpr_estado" TEXT NOT NULL DEFAULT 'activo',
    "mpr_fecha_afiliacion" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "empresas_pkey" PRIMARY KEY ("mpr_id")
);

-- CreateTable
CREATE TABLE "asegurados" (
    "sgr_id" SERIAL NOT NULL,
    "sgr_ci" TEXT NOT NULL,
    "sgr_ci_expedicion" TEXT NOT NULL,
    "sgr_nombre" TEXT NOT NULL,
    "sgr_apellido_paterno" TEXT NOT NULL,
    "sgr_apellido_materno" TEXT NOT NULL,
    "sgr_fecha_nacimiento" TIMESTAMP(3) NOT NULL,
    "sgr_genero" TEXT NOT NULL,
    "sgr_telefono" TEXT NOT NULL,
    "sgr_direccion" TEXT NOT NULL,
    "sgr_empresa_id" INTEGER NOT NULL,
    "sgr_num_patronal" TEXT NOT NULL,
    "sgr_fecha_afiliacion" TIMESTAMP(3) NOT NULL,
    "sgr_estado" TEXT NOT NULL DEFAULT 'activo',
    "sgr_tipo_asegurado" TEXT NOT NULL,
    "sgr_grupo_sanguineo" TEXT,

    CONSTRAINT "asegurados_pkey" PRIMARY KEY ("sgr_id")
);

-- CreateTable
CREATE TABLE "beneficiarios" (
    "bnf_id" SERIAL NOT NULL,
    "bnf_asegurado_id" INTEGER NOT NULL,
    "bnf_ci" TEXT NOT NULL,
    "bnf_ci_expedicion" TEXT NOT NULL,
    "bnf_nombre" TEXT NOT NULL,
    "bnf_apellido_paterno" TEXT NOT NULL,
    "bnf_apellido_materno" TEXT NOT NULL,
    "bnf_fecha_nacimiento" TIMESTAMP(3) NOT NULL,
    "bnf_genero" TEXT NOT NULL,
    "bnf_relacion_familiar" TEXT NOT NULL,
    "bnf_fecha_afiliacion" TIMESTAMP(3) NOT NULL,
    "bnf_estado" TEXT NOT NULL DEFAULT 'activo',

    CONSTRAINT "beneficiarios_pkey" PRIMARY KEY ("bnf_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "medicamentos_mdm_codigo_key" ON "medicamentos"("mdm_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "almacenes_alm_codigo_key" ON "almacenes"("alm_codigo");

-- CreateIndex
CREATE UNIQUE INDEX "asegurados_sgr_ci_key" ON "asegurados"("sgr_ci");

-- CreateIndex
CREATE UNIQUE INDEX "beneficiarios_bnf_ci_key" ON "beneficiarios"("bnf_ci");

-- AddForeignKey
ALTER TABLE "consultorios" ADD CONSTRAINT "consultorios_cns_establecimiento_id_fkey" FOREIGN KEY ("cns_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultorios" ADD CONSTRAINT "consultorios_cns_especialidad_id_fkey" FOREIGN KEY ("cns_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medicos" ADD CONSTRAINT "medicos_mdc_especialidad_id_fkey" FOREIGN KEY ("mdc_especialidad_id") REFERENCES "especialidades"("spc_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "medicos" ADD CONSTRAINT "medicos_mdc_establecimiento_id_fkey" FOREIGN KEY ("mdc_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enfermeras" ADD CONSTRAINT "enfermeras_enf_establecimiento_id_fkey" FOREIGN KEY ("enf_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asegurados" ADD CONSTRAINT "asegurados_sgr_empresa_id_fkey" FOREIGN KEY ("sgr_empresa_id") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "beneficiarios" ADD CONSTRAINT "beneficiarios_bnf_asegurado_id_fkey" FOREIGN KEY ("bnf_asegurado_id") REFERENCES "asegurados"("sgr_id") ON DELETE RESTRICT ON UPDATE CASCADE;
