-- CreateTable
CREATE TABLE "casos_sociales" (
    "cst_id" SERIAL NOT NULL,
    "cst_asegurado_id" INTEGER NOT NULL,
    "cst_establecimiento_id" INTEGER NOT NULL,
    "cst_fecha_apertura" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "cst_motivo" TEXT NOT NULL,
    "cst_tipo_vulnerabilidad" TEXT NOT NULL,
    "cst_valoracion_socioeconomica" TEXT,
    "cst_valoracion_familiar" TEXT,
    "cst_trabajador_social" TEXT NOT NULL,
    "cst_estado" TEXT NOT NULL DEFAULT 'abierto',
    "cst_fecha_cierre" DATE,

    CONSTRAINT "casos_sociales_pkey" PRIMARY KEY ("cst_id")
);

-- CreateTable
CREATE TABLE "caso_social_seguimientos" (
    "css_id" SERIAL NOT NULL,
    "css_caso_id" INTEGER NOT NULL,
    "css_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "css_nota" TEXT NOT NULL,
    "css_trabajador_social" TEXT NOT NULL,

    CONSTRAINT "caso_social_seguimientos_pkey" PRIMARY KEY ("css_id")
);

-- CreateTable
CREATE TABLE "caso_social_derivaciones" (
    "csd_id" SERIAL NOT NULL,
    "csd_caso_id" INTEGER NOT NULL,
    "csd_institucion" TEXT NOT NULL,
    "csd_motivo" TEXT NOT NULL,
    "csd_fecha" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "csd_estado" TEXT NOT NULL DEFAULT 'pendiente',

    CONSTRAINT "caso_social_derivaciones_pkey" PRIMARY KEY ("csd_id")
);

-- AddForeignKey
ALTER TABLE "casos_sociales" ADD CONSTRAINT "casos_sociales_cst_asegurado_id_fkey" FOREIGN KEY ("cst_asegurado_id") REFERENCES "asegurados"("sgr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "casos_sociales" ADD CONSTRAINT "casos_sociales_cst_establecimiento_id_fkey" FOREIGN KEY ("cst_establecimiento_id") REFERENCES "establecimientos"("stb_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caso_social_seguimientos" ADD CONSTRAINT "caso_social_seguimientos_css_caso_id_fkey" FOREIGN KEY ("css_caso_id") REFERENCES "casos_sociales"("cst_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "caso_social_derivaciones" ADD CONSTRAINT "caso_social_derivaciones_csd_caso_id_fkey" FOREIGN KEY ("csd_caso_id") REFERENCES "casos_sociales"("cst_id") ON DELETE CASCADE ON UPDATE CASCADE;
