-- CreateTable
CREATE TABLE "gestion_declaraciones" (
    "id" TEXT NOT NULL,
    "envioId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "empresaId" INTEGER NOT NULL,
    "planillaId" INTEGER,
    "periodo" TEXT NOT NULL,
    "recibidoEn" TIMESTAMP(3) NOT NULL,
    "diaPresentacion" TEXT NOT NULL,
    "fechaLimite" TEXT NOT NULL,
    "fueraPlazo" BOOLEAN NOT NULL DEFAULT false,
    "estado" TEXT NOT NULL DEFAULT 'PENDIENTE',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "datos" JSONB NOT NULL,
    "pagoVerificado" JSONB,

    CONSTRAINT "gestion_declaraciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_documentos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "origen" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "contenido" BYTEA NOT NULL,
    "usuarioId" INTEGER,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_documentos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_verificaciones" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "verificado" BOOLEAN NOT NULL,
    "inconsistencia" BOOLEAN NOT NULL DEFAULT false,
    "observaciones" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_verificaciones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_decisiones" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT NOT NULL,
    "claveOperacion" TEXT NOT NULL,
    "tipo" TEXT NOT NULL,
    "usuarioId" INTEGER NOT NULL,
    "funcionario" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "motivo" TEXT NOT NULL,
    "checklist" JSONB NOT NULL,

    CONSTRAINT "gestion_decisiones_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_recibos" (
    "id" TEXT NOT NULL,
    "decisionId" TEXT NOT NULL,
    "numero" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total" DECIMAL(14,2) NOT NULL,
    "contenido" BYTEA,

    CONSTRAINT "gestion_recibos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gestion_eventos" (
    "id" TEXT NOT NULL,
    "declaracionId" TEXT,
    "usuarioId" INTEGER,
    "operacion" TEXT NOT NULL,
    "resultado" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gestion_eventos_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_envioId_key" ON "gestion_declaraciones"("envioId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_declaraciones_codigo_key" ON "gestion_declaraciones"("codigo");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_recibidoEn_idx" ON "gestion_declaraciones"("estado", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_estado_fueraPlazo_recibidoEn_idx" ON "gestion_declaraciones"("estado", "fueraPlazo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_empresaId_periodo_recibidoEn_idx" ON "gestion_declaraciones"("empresaId", "periodo", "recibidoEn");

-- CreateIndex
CREATE INDEX "gestion_declaraciones_planillaId_idx" ON "gestion_declaraciones"("planillaId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_documentos_declaracionId_tipo_sha256_key" ON "gestion_documentos"("declaracionId", "tipo", "sha256");

-- CreateIndex
CREATE INDEX "gestion_verificaciones_declaracionId_tipo_fecha_idx" ON "gestion_verificaciones"("declaracionId", "tipo", "fecha");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_declaracionId_key" ON "gestion_decisiones"("declaracionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_decisiones_claveOperacion_key" ON "gestion_decisiones"("claveOperacion");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_decisionId_key" ON "gestion_recibos"("decisionId");

-- CreateIndex
CREATE UNIQUE INDEX "gestion_recibos_numero_key" ON "gestion_recibos"("numero");

-- CreateIndex
CREATE INDEX "gestion_eventos_declaracionId_fecha_idx" ON "gestion_eventos"("declaracionId", "fecha");

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_empresaId_fkey" FOREIGN KEY ("empresaId") REFERENCES "empresas"("mpr_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_declaraciones" ADD CONSTRAINT "gestion_declaraciones_planillaId_fkey" FOREIGN KEY ("planillaId") REFERENCES "planillas_salarios"("pls_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_documentos" ADD CONSTRAINT "gestion_documentos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_verificaciones" ADD CONSTRAINT "gestion_verificaciones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_decisiones" ADD CONSTRAINT "gestion_decisiones_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_recibos" ADD CONSTRAINT "gestion_recibos_decisionId_fkey" FOREIGN KEY ("decisionId") REFERENCES "gestion_decisiones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gestion_eventos" ADD CONSTRAINT "gestion_eventos_declaracionId_fkey" FOREIGN KEY ("declaracionId") REFERENCES "gestion_declaraciones"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Restricciones adicionales de dominio y conservación del expediente.
ALTER TABLE gestion_declaraciones ADD CONSTRAINT gestion_estado CHECK (estado IN ('PENDIENTE','APROBADA','RECHAZADA'));
ALTER TABLE gestion_declaraciones ADD CONSTRAINT gestion_total CHECK (total >= 0);
ALTER TABLE gestion_decisiones ADD CONSTRAINT gestion_decision_tipo CHECK (tipo IN ('APROBADA','RECHAZADA') AND (tipo <> 'RECHAZADA' OR length(trim(motivo)) > 0));
ALTER TABLE gestion_documentos ADD CONSTRAINT gestion_doc_tipo CHECK (tipo IN ('COT01','PLANILLAS','LIQUIDACION','PAGO','GESTORA','PAGO_GESTORA'));
ALTER TABLE gestion_documentos ADD CONSTRAINT gestion_doc_usuario FOREIGN KEY ("usuarioId") REFERENCES usuarios(srs_id) ON DELETE RESTRICT;
ALTER TABLE gestion_verificaciones ADD CONSTRAINT gestion_verificador FOREIGN KEY ("usuarioId") REFERENCES usuarios(srs_id) ON DELETE RESTRICT;
ALTER TABLE gestion_decisiones ADD CONSTRAINT gestion_responsable FOREIGN KEY ("usuarioId") REFERENCES usuarios(srs_id) ON DELETE RESTRICT;

CREATE FUNCTION gestion_solo_adicion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Registro institucional inmutable: %', TG_TABLE_NAME; END; $$;
CREATE TRIGGER gestion_decision_inmutable BEFORE UPDATE OR DELETE ON gestion_decisiones FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_documento_inmutable BEFORE UPDATE OR DELETE ON gestion_documentos FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_verificacion_inmutable BEFORE UPDATE OR DELETE ON gestion_verificaciones FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
CREATE TRIGGER gestion_evento_inmutable BEFORE UPDATE OR DELETE ON gestion_eventos FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();

CREATE FUNCTION gestion_proteger_expediente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar expedientes'; END IF;
  IF OLD.estado <> 'PENDIENTE' OR (to_jsonb(NEW) - ARRAY['estado','revision','pagoVerificado','fueraPlazo']) IS DISTINCT FROM (to_jsonb(OLD) - ARRAY['estado','revision','pagoVerificado','fueraPlazo']) THEN
    RAISE EXCEPTION 'El expediente o su decisión son inmutables';
  END IF;
  IF NEW.estado <> 'PENDIENTE' AND NOT EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = OLD.id AND tipo = NEW.estado) THEN
    RAISE EXCEPTION 'El cierre requiere una decisión trazable';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_expediente_inmutable BEFORE UPDATE OR DELETE ON gestion_declaraciones FOR EACH ROW EXECUTE FUNCTION gestion_proteger_expediente();

CREATE FUNCTION gestion_proteger_recibo() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar recibos'; END IF;
  IF OLD.contenido IS NOT NULL OR (to_jsonb(NEW) - 'contenido') IS DISTINCT FROM (to_jsonb(OLD) - 'contenido') THEN
    RAISE EXCEPTION 'Sólo se permite completar una vez el PDF del recibo original';
  END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_recibo_inmutable BEFORE UPDATE OR DELETE ON gestion_recibos FOR EACH ROW EXECUTE FUNCTION gestion_proteger_recibo();

CREATE FUNCTION gestion_exigir_pendiente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM gestion_declaraciones WHERE id = NEW."declaracionId" AND estado = 'PENDIENTE' FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'El expediente ya está finalizado'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_documento_pendiente BEFORE INSERT ON gestion_documentos FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();
CREATE TRIGGER gestion_verificacion_pendiente BEFORE INSERT ON gestion_verificaciones FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();
CREATE TRIGGER gestion_decision_pendiente BEFORE INSERT ON gestion_decisiones FOR EACH ROW EXECUTE FUNCTION gestion_exigir_pendiente();
