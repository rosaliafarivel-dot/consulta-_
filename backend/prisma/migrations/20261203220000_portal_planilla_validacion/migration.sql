CREATE TABLE "portal_planilla_validacion" (
    "id" UUID PRIMARY KEY,
    "empresa_id" INTEGER NOT NULL REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "numero_patronal" TEXT NOT NULL,
    "periodo" VARCHAR(7) NOT NULL,
    "nombre_archivo" TEXT NOT NULL,
    "tamano_archivo" INTEGER NOT NULL,
    "hash_archivo" CHAR(64) NOT NULL,
    "archivo_original" BYTEA NOT NULL,
    "filas" JSONB NOT NULL,
    "resultado" JSONB NOT NULL,
    "estado" TEXT NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizado_en" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "portal_planilla_validacion_periodo_check" CHECK ("periodo" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
    CONSTRAINT "portal_planilla_validacion_archivo_key" UNIQUE ("empresa_id", "numero_patronal", "periodo", "hash_archivo")
);

CREATE INDEX "portal_planilla_validacion_listado_idx"
    ON "portal_planilla_validacion"("empresa_id", "numero_patronal", "actualizado_en");

CREATE TABLE "portal_planilla_validacion_evento" (
    "id" BIGSERIAL PRIMARY KEY,
    "borrador_id" UUID NOT NULL REFERENCES "portal_planilla_validacion"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    "actor" TEXT NOT NULL,
    "accion" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "detalle" JSONB NOT NULL,
    "creado_en" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX "portal_planilla_validacion_evento_idx"
    ON "portal_planilla_validacion_evento"("borrador_id", "id");
