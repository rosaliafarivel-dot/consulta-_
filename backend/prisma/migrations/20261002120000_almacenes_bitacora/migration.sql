-- Fase 7d: bitÃ¡cora propia del mÃ³dulo de Almacenes.

-- CreateTable
CREATE TABLE "bitacora_almacen" (
    "bta_id" SERIAL NOT NULL,
    "bta_fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "bta_usuario_id" INTEGER,
    "bta_usuario" TEXT NOT NULL DEFAULT '',
    "bta_accion" TEXT NOT NULL,
    "bta_entidad" TEXT NOT NULL,
    "bta_entidad_id" INTEGER,
    "bta_documento" TEXT NOT NULL DEFAULT '',
    "bta_almacen_id" INTEGER,
    "bta_resumen" TEXT NOT NULL DEFAULT '',
    "bta_datos" JSONB,
    "bta_origen" TEXT NOT NULL DEFAULT 'integra',
    "bta_origen_id" TEXT,
    "bta_ip" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "bitacora_almacen_pkey" PRIMARY KEY ("bta_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "bitacora_almacen_origen_key" ON "bitacora_almacen"("bta_origen", "bta_origen_id");

-- CreateIndex
CREATE INDEX "bitacora_almacen_fecha_idx" ON "bitacora_almacen"("bta_fecha");

-- CreateIndex
CREATE INDEX "bitacora_almacen_entidad_idx" ON "bitacora_almacen"("bta_entidad", "bta_entidad_id");

-- CreateIndex
CREATE INDEX "bitacora_almacen_documento_idx" ON "bitacora_almacen"("bta_documento");

-- CreateIndex
CREATE INDEX "bitacora_almacen_usuario_idx" ON "bitacora_almacen"("bta_usuario");

-- CreateIndex
CREATE INDEX "bitacora_almacen_alm_fecha_idx" ON "bitacora_almacen"("bta_almacen_id", "bta_fecha");

-- La bitÃ¡cora es de solo-agregar: un trigger impide modificar o borrar renglones ya escritos
-- (tambiÃ©n desde pgAdmin o un UPDATE accidental). Para depurar datos de prueba, desactÃ­valo a propÃ³sito.
CREATE FUNCTION "bitacora_almacen_inmutable"() RETURNS trigger AS $$
BEGIN
    RAISE EXCEPTION 'La bitÃ¡cora de almacenes es de solo lectura: no se pueden % renglones', lower(TG_OP);
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "bitacora_almacen_sin_cambios"
    BEFORE UPDATE OR DELETE ON "bitacora_almacen"
    FOR EACH ROW EXECUTE FUNCTION "bitacora_almacen_inmutable"();
