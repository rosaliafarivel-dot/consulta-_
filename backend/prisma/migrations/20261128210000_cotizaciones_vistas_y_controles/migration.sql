-- Vista consolidada de recibos por período (requerida por Matriz General, Estado de Ingresos y Kardex)
CREATE OR REPLACE VIEW gestion_recibos_periodos AS
  SELECT r.id, r."decisionId", r.numero, r.fecha, r.total, r.datos
  FROM gestion_recibos r
  WHERE r."operacionId" IS NULL
  UNION ALL
  SELECT r.id || ':' || de.id, de.id, r.numero, r.fecha, p.importe,
    r.datos || jsonb_build_object(
      'codigo', d.codigo,
      'af06', detalle.valor->'af06',
      'pago', (r.datos->'pago') || jsonb_build_object('monto', p.importe::text)
    )
  FROM gestion_recibos r
  JOIN gestion_operacion_periodos p ON p."operacionId" = r."operacionId"
  JOIN gestion_declaraciones d ON d.id = p."declaracionId"
  JOIN gestion_decisiones de ON de."declaracionId" = d.id AND de."operacionId" = r."operacionId"
  LEFT JOIN LATERAL (
    SELECT valor FROM jsonb_array_elements(r.datos->'periodos') valor
    WHERE valor->>'declaracionId' = d.id
  ) detalle ON true;

-- Funciones auxiliares y actualización de protección de expediente (soporte de revisión excepcional)
CREATE OR REPLACE FUNCTION gestion_normalizar_comprobante(valor text) RETURNS text IMMUTABLE STRICT LANGUAGE sql AS $$
  SELECT translate(
    btrim(valor, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF'),
    'abcdefghijklmnopqrstuvwxyz',
    'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
  );
$$;

CREATE OR REPLACE FUNCTION gestion_explicacion_informada(valor text) RETURNS boolean IMMUTABLE LANGUAGE sql AS $$
  SELECT coalesce(
    btrim(valor, U&'\0009\000A\000B\000C\000D\0020\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF') <> '',
    false
  );
$$;

CREATE OR REPLACE FUNCTION gestion_proteger_expediente() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN RAISE EXCEPTION 'No se permite borrar expedientes'; END IF;
  IF OLD.estado <> 'PENDIENTE' OR (to_jsonb(NEW) - ARRAY['estado','revision','pagoVerificado','fueraPlazo','excepcional','justificacionExcepcional']) IS DISTINCT FROM
    (to_jsonb(OLD) - ARRAY['estado','revision','pagoVerificado','fueraPlazo','excepcional','justificacionExcepcional']) THEN
    RAISE EXCEPTION 'El expediente o su decisión son inmutables';
  END IF;
  IF NEW.estado <> 'PENDIENTE' AND NOT EXISTS (SELECT 1 FROM gestion_decisiones WHERE "declaracionId" = OLD.id AND tipo = NEW.estado) THEN
    RAISE EXCEPTION 'El cierre requiere una decisión trazable';
  END IF;
  RETURN NEW;
END; $$;

-- Reserva única de comprobantes bancarios y documentales
CREATE OR REPLACE FUNCTION gestion_reservar_comprobante(valor text, titular text, valor_anterior text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE clave text := gestion_normalizar_comprobante(valor);
BEGIN
  IF clave IS NULL OR clave = '' THEN RETURN false; END IF;
  INSERT INTO gestion_reservas_comprobantes (numero, propietario) VALUES (clave, titular) ON CONFLICT (numero) DO NOTHING;
  IF FOUND THEN RETURN true; END IF;
  RETURN clave IS NOT DISTINCT FROM gestion_normalizar_comprobante(valor_anterior)
    AND EXISTS (SELECT 1 FROM gestion_reservas_comprobantes WHERE numero = clave AND propietario = titular);
END; $$;

CREATE OR REPLACE FUNCTION gestion_ultimo_numero_pago(expediente text, requisito text, documento text) RETURNS text
LANGUAGE sql STABLE AS $$
  SELECT pago->>'comprobante' FROM gestion_verificaciones
  WHERE "declaracionId" = expediente AND tipo = requisito AND instancia = documento AND pago IS NOT NULL
  ORDER BY secuencia DESC, fecha DESC, id DESC LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION gestion_reservar_pago_principal() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE anterior text;
BEGIN
  IF NEW."pagoVerificado" IS NULL THEN RETURN NEW; END IF;
  IF TG_OP = 'UPDATE' THEN
    anterior := coalesce(OLD."pagoVerificado"->>'comprobante', gestion_ultimo_numero_pago(NEW.id, 'PAGO', 'principal'));
  END IF;
  IF NOT gestion_reservar_comprobante(NEW."pagoVerificado"->>'comprobante', NEW.id || ':PAGO:principal', anterior) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_reservar_pago_documental() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE desactivado boolean;
BEGIN
  IF NEW.pago IS NULL THEN RETURN NEW; END IF;
  IF NEW.tipo = 'PAGO' AND NEW.instancia = 'principal' THEN
    IF NOT EXISTS (SELECT 1 FROM gestion_declaraciones WHERE id = NEW."declaracionId" AND "pagoVerificado" = NEW.pago) THEN
      RAISE EXCEPTION 'El comprobante principal debe corresponder al pago registrado en el expediente';
    END IF;
    RETURN NEW;
  END IF;
  SELECT retirado INTO desactivado FROM gestion_verificaciones
    WHERE "declaracionId" = NEW."declaracionId" AND tipo = NEW.tipo AND instancia = NEW.instancia
    ORDER BY secuencia DESC, fecha DESC, id DESC LIMIT 1;
  IF coalesce(desactivado, false) OR NOT gestion_reservar_comprobante(
      NEW.pago->>'comprobante',
      NEW."declaracionId" || ':' || NEW.tipo || ':' || NEW.instancia,
      gestion_ultimo_numero_pago(NEW."declaracionId", NEW.tipo, NEW.instancia)
    ) THEN
    RAISE unique_violation USING MESSAGE = 'gestion_comprobante_duplicado';
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_exigir_explicacion_decision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM gestion_declaraciones d
    WHERE d.id = NEW."declaracionId"
      AND d.excepcional
      AND NOT gestion_explicacion_informada(d."justificacionExcepcional")
  ) THEN
    RAISE check_violation USING MESSAGE = 'Debe registrar una explicación del caso excepcional antes de aprobar o rechazar la declaración.';
  END IF;
  RETURN NEW;
END; $$;

-- Funciones de revisión consolidada y conciliación de operaciones multiperíodo
CREATE OR REPLACE FUNCTION gestion_proteger_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' OR OLD.estado <> 'ABIERTA' THEN RAISE EXCEPTION 'La operación cerrada es inmutable'; END IF;
  IF NEW.id <> OLD.id OR NEW."empresaId" <> OLD."empresaId" THEN RAISE EXCEPTION 'La operación conserva su titular'; END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_proteger_miembro_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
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

CREATE OR REPLACE FUNCTION gestion_validar_cierre_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.estado NOT IN ('APROBADA', 'RECHAZADA') THEN RETURN NEW; END IF;
  IF NEW."claveCierre" IS NULL OR NEW."cerradoPor" IS NULL
    OR NEW.total IS DISTINCT FROM (SELECT sum(importe) FROM gestion_operacion_periodos WHERE "operacionId" = NEW.id)
    OR EXISTS (
      SELECT 1 FROM gestion_operacion_periodos p
      JOIN gestion_declaraciones d ON d.id = p."declaracionId"
      LEFT JOIN gestion_decisiones de ON de."declaracionId" = d.id
      WHERE p."operacionId" = NEW.id
        AND (d.estado <> NEW.estado OR d.periodo <> p.periodo OR d.total <> p.importe OR de."operacionId" IS DISTINCT FROM NEW.id)
    )
    OR (SELECT count(*) FROM gestion_decisiones WHERE "operacionId" = NEW.id) <>
       (SELECT count(*) FROM gestion_operacion_periodos WHERE "operacionId" = NEW.id)
    OR EXISTS (SELECT 1 FROM gestion_operacion_comprobantes WHERE "operacionId" = NEW.id AND estado = 'EN_REVISION') THEN
    RAISE EXCEPTION 'El cierre no corresponde a los periodos revisados';
  END IF;
  IF NEW.estado = 'APROBADA' THEN
    IF NEW.total IS DISTINCT FROM (SELECT sum(monto) FROM gestion_operacion_comprobantes WHERE "operacionId" = NEW.id AND estado = 'ACEPTADO')
      OR NOT EXISTS (
        SELECT 1 FROM gestion_recibos r
        JOIN gestion_decisiones d ON d.id = r."decisionId"
        WHERE r."operacionId" = NEW.id AND d."operacionId" = NEW.id AND r.total = NEW.total AND r.contenido IS NOT NULL AND r.sello IS NOT NULL
      ) THEN
      RAISE EXCEPTION 'El recibo exige conciliación bancaria exacta';
    END IF;
  ELSIF EXISTS (SELECT 1 FROM gestion_recibos WHERE "operacionId" = NEW.id) THEN
    RAISE EXCEPTION 'Una operación rechazada no puede tener recibo';
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_exigir_recibo_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."operacionId" IS DISTINCT FROM (SELECT "operacionId" FROM gestion_decisiones WHERE id = NEW."decisionId")
    OR (NEW."operacionId" IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM gestion_operaciones WHERE id = NEW."operacionId" AND estado = 'APROBADA' AND total = NEW.total
    )) THEN
    RAISE EXCEPTION 'El recibo no corresponde a una operación aprobada';
  END IF;
  RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION gestion_validar_decision_operacion() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."operacionId" IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM gestion_operaciones o
    JOIN gestion_operacion_periodos p ON p."operacionId" = o.id
    WHERE o.id = NEW."operacionId" AND o.estado = NEW.tipo AND p."declaracionId" = NEW."declaracionId"
  ) THEN
    RAISE EXCEPTION 'La decisión requiere el cierre de su operación y periodo';
  END IF;
  RETURN NEW;
END; $$;

-- Índice parcial de operación única abierta por empresa
CREATE UNIQUE INDEX IF NOT EXISTS gestion_una_operacion_abierta
  ON gestion_operaciones("empresaId")
  WHERE estado = 'ABIERTA';

-- Restricciones de dominio (NOT VALID preserva datos históricos migrados)
ALTER TABLE gestion_reservas_comprobantes DROP CONSTRAINT IF EXISTS gestion_comprobante_normalizado;
ALTER TABLE gestion_reservas_comprobantes ADD CONSTRAINT gestion_comprobante_normalizado
  CHECK (numero <> '' AND numero = gestion_normalizar_comprobante(numero)) NOT VALID;

ALTER TABLE gestion_declaraciones DROP CONSTRAINT IF EXISTS gestion_cierre_excepcional_explicado;
ALTER TABLE gestion_declaraciones ADD CONSTRAINT gestion_cierre_excepcional_explicado
  CHECK (estado = 'PENDIENTE' OR NOT excepcional OR gestion_explicacion_informada("justificacionExcepcional")) NOT VALID;

ALTER TABLE gestion_verificaciones DROP CONSTRAINT IF EXISTS gestion_rechazo_documental_motivo;
ALTER TABLE gestion_verificaciones ADD CONSTRAINT gestion_rechazo_documental_motivo
  CHECK (
    (NOT inconsistencia AND NOT faltante) OR
    (NOT verificado AND (inconsistencia <> faltante) AND gestion_explicacion_informada(observaciones))
  ) NOT VALID;

ALTER TABLE gestion_decisiones DROP CONSTRAINT IF EXISTS gestion_rechazo_declaracion_motivo;
ALTER TABLE gestion_decisiones ADD CONSTRAINT gestion_rechazo_declaracion_motivo
  CHECK (tipo <> 'RECHAZADA' OR gestion_explicacion_informada(motivo)) NOT VALID;

-- Triggers institucionales complementarios
DROP TRIGGER IF EXISTS gestion_reserva_inmutable ON gestion_reservas_comprobantes;
CREATE TRIGGER gestion_reserva_inmutable BEFORE UPDATE OR DELETE ON gestion_reservas_comprobantes
  FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();

DROP TRIGGER IF EXISTS gestion_reservar_pago_principal ON gestion_declaraciones;
CREATE TRIGGER gestion_reservar_pago_principal AFTER INSERT OR UPDATE OF "pagoVerificado" ON gestion_declaraciones
  FOR EACH ROW EXECUTE FUNCTION gestion_reservar_pago_principal();

DROP TRIGGER IF EXISTS gestion_reservar_pago_documental ON gestion_verificaciones;
CREATE TRIGGER gestion_reservar_pago_documental BEFORE INSERT ON gestion_verificaciones
  FOR EACH ROW EXECUTE FUNCTION gestion_reservar_pago_documental();

DROP TRIGGER IF EXISTS gestion_decision_requiere_explicacion ON gestion_decisiones;
CREATE TRIGGER gestion_decision_requiere_explicacion BEFORE INSERT ON gestion_decisiones
  FOR EACH ROW EXECUTE FUNCTION gestion_exigir_explicacion_decision();

DROP TRIGGER IF EXISTS portal_operacion_cambio ON gestion_operaciones;
CREATE TRIGGER portal_operacion_cambio AFTER INSERT OR UPDATE ON gestion_operaciones
  FOR EACH ROW EXECUTE FUNCTION portal_notificar_cambio();

DROP TRIGGER IF EXISTS gestion_evidencia_operacion_inmutable ON gestion_operacion_evidencias;
CREATE TRIGGER gestion_evidencia_operacion_inmutable BEFORE UPDATE OR DELETE ON gestion_operacion_evidencias
  FOR EACH ROW EXECUTE FUNCTION gestion_solo_adicion();

DROP TRIGGER IF EXISTS gestion_operacion_inmutable ON gestion_operaciones;
CREATE TRIGGER gestion_operacion_inmutable BEFORE UPDATE OR DELETE ON gestion_operaciones
  FOR EACH ROW EXECUTE FUNCTION gestion_proteger_operacion();

DROP TRIGGER IF EXISTS gestion_operacion_proteger_periodo ON gestion_operacion_periodos;
CREATE TRIGGER gestion_operacion_proteger_periodo BEFORE INSERT OR UPDATE OR DELETE ON gestion_operacion_periodos
  FOR EACH ROW EXECUTE FUNCTION gestion_proteger_miembro_operacion();

DROP TRIGGER IF EXISTS gestion_operacion_reservar_comprobante ON gestion_operacion_comprobantes;
CREATE TRIGGER gestion_operacion_reservar_comprobante BEFORE INSERT OR UPDATE OR DELETE ON gestion_operacion_comprobantes
  FOR EACH ROW EXECUTE FUNCTION gestion_proteger_miembro_operacion();

DROP TRIGGER IF EXISTS gestion_validar_cierre ON gestion_operaciones;
CREATE CONSTRAINT TRIGGER gestion_validar_cierre AFTER UPDATE OF estado ON gestion_operaciones
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_validar_cierre_operacion();

DROP TRIGGER IF EXISTS gestion_exigir_recibo_conciliado ON gestion_recibos;
CREATE CONSTRAINT TRIGGER gestion_exigir_recibo_conciliado AFTER INSERT ON gestion_recibos
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_exigir_recibo_operacion();

DROP TRIGGER IF EXISTS gestion_exigir_decision_consolidada ON gestion_decisiones;
CREATE CONSTRAINT TRIGGER gestion_exigir_decision_consolidada AFTER INSERT ON gestion_decisiones
  DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION gestion_validar_decision_operacion();
