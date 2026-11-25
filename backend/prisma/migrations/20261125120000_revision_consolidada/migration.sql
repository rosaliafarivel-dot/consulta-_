BEGIN;
CREATE TABLE gestion_operaciones (
  id text PRIMARY KEY, "empresaId" integer NOT NULL REFERENCES empresas(mpr_id) ON DELETE RESTRICT ON UPDATE CASCADE,
  estado text NOT NULL DEFAULT 'ABIERTA' CHECK (estado IN ('ABIERTA','APROBADA','RECHAZADA','CANCELADA')),
  revision integer NOT NULL DEFAULT 0, total decimal(18,2) NOT NULL CHECK (total > 0),
  "claveCierre" text UNIQUE, "cerradoPor" integer REFERENCES usuarios(srs_id), motivo text,
  "creadoEn" timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE (id, "empresaId"),
  CHECK (estado <> 'RECHAZADA' OR motivo IS NOT NULL AND motivo ~ '[^[:space:]]')
);
CREATE INDEX "gestion_operaciones_empresaId_estado_idx" ON gestion_operaciones("empresaId", estado);
CREATE UNIQUE INDEX gestion_una_operacion_abierta ON gestion_operaciones("empresaId") WHERE estado = 'ABIERTA';
CREATE TRIGGER portal_operacion_cambio AFTER INSERT OR UPDATE ON gestion_operaciones FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();
CREATE UNIQUE INDEX "gestion_declaraciones_id_empresaId_key" ON gestion_declaraciones(id, "empresaId");
CREATE TABLE gestion_operacion_periodos (
  "operacionId" text NOT NULL, "declaracionId" text NOT NULL, "empresaId" integer NOT NULL,
  periodo text NOT NULL, importe decimal(14,2) NOT NULL CHECK (importe > 0),
  PRIMARY KEY ("operacionId", "declaracionId"), UNIQUE ("operacionId", periodo),
  FOREIGN KEY ("operacionId", "empresaId") REFERENCES gestion_operaciones(id, "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE,
  FOREIGN KEY ("declaracionId", "empresaId") REFERENCES gestion_declaraciones(id, "empresaId") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "gestion_operacion_periodos_declaracionId_idx" ON gestion_operacion_periodos("declaracionId");
CREATE TABLE gestion_operacion_comprobantes (
  id text PRIMARY KEY, "operacionId" text NOT NULL REFERENCES gestion_operaciones(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  estado text NOT NULL DEFAULT 'EN_REVISION' CHECK (estado IN ('EN_REVISION','ACEPTADO','RECHAZADO','RETIRADO')),
  numero text, monto decimal(14,2) CHECK (monto > 0), "fechaPago" text, "fechaPresencial" text,
  banco text, evidencia text, motivo text, "usuarioId" integer NOT NULL REFERENCES usuarios(srs_id),
  fecha timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK (estado <> 'ACEPTADO' OR numero IS NOT NULL AND monto IS NOT NULL AND "fechaPago" IS NOT NULL AND banco IS NOT NULL),
  CHECK (estado <> 'RECHAZADO' OR motivo IS NOT NULL AND motivo ~ '[^[:space:]]')
);
CREATE INDEX "gestion_operacion_comprobantes_operacionId_idx" ON gestion_operacion_comprobantes("operacionId");
CREATE TABLE gestion_operacion_evidencias (
  id text PRIMARY KEY, "comprobanteId" text NOT NULL REFERENCES gestion_operacion_comprobantes(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  nombre text NOT NULL, mime text NOT NULL, sha256 text NOT NULL, contenido bytea NOT NULL,
  "usuarioId" integer NOT NULL REFERENCES usuarios(srs_id), fecha timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "gestion_operacion_evidencias_comprobanteId_idx" ON gestion_operacion_evidencias("comprobanteId");
CREATE TRIGGER gestion_evidencia_operacion_inmutable BEFORE UPDATE OR DELETE ON gestion_operacion_evidencias FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();
ALTER TABLE gestion_decisiones ADD COLUMN "operacionId" text REFERENCES gestion_operaciones(id) ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "gestion_decisiones_operacionId_idx" ON gestion_decisiones("operacionId");
ALTER TABLE gestion_recibos ADD COLUMN "operacionId" text UNIQUE REFERENCES gestion_operaciones(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE gestion_recibos ALTER COLUMN total TYPE decimal(18,2);

CREATE FUNCTION gestion_proteger_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.estado <> 'ABIERTA' THEN RAISE EXCEPTION 'La operación cerrada es inmutable'; END IF;
  IF NEW.id <> OLD.id OR NEW."empresaId" <> OLD."empresaId" THEN RAISE EXCEPTION 'La operación conserva su titular'; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_operacion_inmutable BEFORE UPDATE OR DELETE ON gestion_operaciones FOR EACH ROW EXECUTE FUNCTION gestion_proteger_operacion();

CREATE FUNCTION gestion_proteger_miembro_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE titular text; anterior text;
BEGIN
  IF TG_OP = 'DELETE' THEN titular := OLD."operacionId"; ELSE titular := NEW."operacionId"; END IF;
  IF TG_OP = 'UPDATE' AND NEW."operacionId" <> OLD."operacionId" THEN RAISE EXCEPTION 'El registro conserva su operación'; END IF;
  IF NOT EXISTS (SELECT 1 FROM gestion_operaciones WHERE id = titular AND estado = 'ABIERTA' FOR UPDATE) THEN
    RAISE EXCEPTION 'La operación cerrada es inmutable';
  END IF;
  IF TG_TABLE_NAME = 'gestion_operacion_comprobantes' AND TG_OP <> 'DELETE' THEN
    IF TG_OP = 'UPDATE' THEN
      IF OLD.estado = 'RETIRADO' THEN RAISE EXCEPTION 'El comprobante retirado es inmutable'; END IF;
      anterior := OLD.numero;
    END IF;
    IF NEW.numero IS NOT NULL AND NOT gestion_reservar_comprobante(NEW.numero, 'operacion:' || titular || ':' || NEW.id, anterior) THEN
      RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
    END IF;
  END IF;
  IF TG_TABLE_NAME = 'gestion_operacion_comprobantes' AND TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Retire el comprobante para conservar su historial';
  END IF;
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END; $$;
CREATE TRIGGER gestion_operacion_proteger_periodo BEFORE INSERT OR UPDATE OR DELETE ON gestion_operacion_periodos
  FOR EACH ROW EXECUTE FUNCTION gestion_proteger_miembro_operacion();
CREATE TRIGGER gestion_operacion_reservar_comprobante BEFORE INSERT OR UPDATE OR DELETE ON gestion_operacion_comprobantes
  FOR EACH ROW EXECUTE FUNCTION gestion_proteger_miembro_operacion();

CREATE FUNCTION gestion_validar_cierre_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado NOT IN ('APROBADA', 'RECHAZADA') THEN RETURN NEW; END IF;
  IF NEW."claveCierre" IS NULL OR NEW."cerradoPor" IS NULL
    OR NEW.total IS DISTINCT FROM (SELECT sum(importe) FROM gestion_operacion_periodos WHERE "operacionId" = NEW.id)
    OR EXISTS (SELECT 1 FROM gestion_operacion_periodos p JOIN gestion_declaraciones d ON d.id = p."declaracionId"
      LEFT JOIN gestion_decisiones de ON de."declaracionId" = d.id WHERE p."operacionId" = NEW.id
      AND (d.estado <> NEW.estado OR d.periodo <> p.periodo OR d.total <> p.importe OR de."operacionId" IS DISTINCT FROM NEW.id))
    OR (SELECT count(*) FROM gestion_decisiones WHERE "operacionId" = NEW.id) <>
      (SELECT count(*) FROM gestion_operacion_periodos WHERE "operacionId" = NEW.id)
    OR EXISTS (SELECT 1 FROM gestion_operacion_comprobantes WHERE "operacionId" = NEW.id AND estado = 'EN_REVISION') THEN
    RAISE EXCEPTION 'El cierre no corresponde a los periodos revisados';
  END IF;
  IF NEW.estado = 'APROBADA' THEN
    IF NEW.total IS DISTINCT FROM (SELECT sum(monto) FROM gestion_operacion_comprobantes WHERE "operacionId" = NEW.id AND estado = 'ACEPTADO')
      OR NOT EXISTS (SELECT 1 FROM gestion_recibos r JOIN gestion_decisiones d ON d.id = r."decisionId"
        WHERE r."operacionId" = NEW.id AND d."operacionId" = NEW.id AND r.total = NEW.total AND r.contenido IS NOT NULL AND r.sello IS NOT NULL) THEN
      RAISE EXCEPTION 'El recibo exige conciliación bancaria exacta';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM gestion_recibos WHERE "operacionId" = NEW.id) THEN
    RAISE EXCEPTION 'Una operación rechazada no puede tener recibo';
  END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER gestion_validar_cierre AFTER UPDATE OF estado ON gestion_operaciones
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_validar_cierre_operacion();

CREATE FUNCTION gestion_exigir_recibo_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."operacionId" IS DISTINCT FROM (SELECT "operacionId" FROM gestion_decisiones WHERE id = NEW."decisionId")
    OR (NEW."operacionId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM gestion_operaciones WHERE id = NEW."operacionId" AND estado = 'APROBADA' AND total = NEW.total
    )) THEN RAISE EXCEPTION 'El recibo no corresponde a una operación aprobada'; END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER gestion_exigir_recibo_conciliado AFTER INSERT ON gestion_recibos
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_exigir_recibo_operacion();

CREATE FUNCTION gestion_validar_decision_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."operacionId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM gestion_operaciones o JOIN gestion_operacion_periodos p ON p."operacionId" = o.id
      WHERE o.id = NEW."operacionId" AND o.estado = NEW.tipo AND p."declaracionId" = NEW."declaracionId"
  ) THEN RAISE EXCEPTION 'La decisión requiere el cierre de su operación y periodo'; END IF;
  RETURN NEW;
END; $$;
CREATE CONSTRAINT TRIGGER gestion_exigir_decision_consolidada AFTER INSERT ON gestion_decisiones
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_validar_decision_operacion();

CREATE VIEW gestion_recibos_periodos AS
  SELECT r.id, r."decisionId", r.numero, r.fecha, r.total, r.datos FROM gestion_recibos r WHERE r."operacionId" IS NULL
  UNION ALL
  SELECT r.id || ':' || de.id, de.id, r.numero, r.fecha, p.importe,
    r.datos || jsonb_build_object('codigo', d.codigo, 'af06', detalle.valor->'af06',
      'pago', (r.datos->'pago') || jsonb_build_object('monto', p.importe::text))
  FROM gestion_recibos r JOIN gestion_operacion_periodos p ON p."operacionId" = r."operacionId"
  JOIN gestion_declaraciones d ON d.id = p."declaracionId"
  JOIN gestion_decisiones de ON de."declaracionId" = d.id AND de."operacionId" = r."operacionId"
  LEFT JOIN LATERAL (SELECT valor FROM jsonb_array_elements(r.datos->'periodos') valor WHERE valor->>'declaracionId' = d.id) detalle ON true;
COMMIT;
