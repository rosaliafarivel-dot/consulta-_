-- CreateTable
CREATE TABLE "indicadores_asuss" (
    "ind_id" SERIAL NOT NULL,
    "ind_nombre" TEXT NOT NULL,
    "ind_valor" DOUBLE PRECISION NOT NULL,
    "ind_meta" DOUBLE PRECISION NOT NULL,
    "ind_unidad" TEXT NOT NULL,
    "ind_tendencia" TEXT NOT NULL,
    "ind_categoria" TEXT NOT NULL,
    "ind_descripcion" TEXT NOT NULL,
    "ind_cumple" BOOLEAN NOT NULL,

    CONSTRAINT "indicadores_asuss_pkey" PRIMARY KEY ("ind_id")
);

-- CreateTable
CREATE TABLE "eventos_auditoria" (
    "aud_id" SERIAL NOT NULL,
    "aud_fecha" DATE NOT NULL,
    "aud_hora" TEXT NOT NULL,
    "aud_usuario" TEXT NOT NULL,
    "aud_tipo" TEXT NOT NULL,
    "aud_modulo" TEXT NOT NULL,
    "aud_descripcion" TEXT NOT NULL,
    "aud_resultado" TEXT NOT NULL,

    CONSTRAINT "eventos_auditoria_pkey" PRIMARY KEY ("aud_id")
);

-- CreateTable
CREATE TABLE "reportes_asuss" (
    "rpt_id" SERIAL NOT NULL,
    "rpt_nombre" TEXT NOT NULL,
    "rpt_descripcion" TEXT NOT NULL,
    "rpt_categoria" TEXT NOT NULL,
    "rpt_formato" TEXT NOT NULL,
    "rpt_periodicidad" TEXT NOT NULL,
    "rpt_ultima_generacion" DATE NOT NULL,

    CONSTRAINT "reportes_asuss_pkey" PRIMARY KEY ("rpt_id")
);

-- CreateTable
CREATE TABLE "archivos_adjuntos" (
    "adj_id" SERIAL NOT NULL,
    "adj_entidad_tipo" TEXT NOT NULL,
    "adj_entidad_id" INTEGER NOT NULL,
    "adj_nombre" TEXT NOT NULL,
    "adj_ruta" TEXT NOT NULL,
    "adj_mime" TEXT NOT NULL,
    "adj_tamano" INTEGER NOT NULL,
    "adj_subido_por" INTEGER,
    "adj_subido_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "archivos_adjuntos_pkey" PRIMARY KEY ("adj_id")
);
