BEGIN;
-- Los identificadores del catálogo son locales. El 40 ya corresponde a Subsidios.
DO $$
DECLARE
  v_modulo integer;
BEGIN
  LOCK TABLE modulos, menus IN SHARE ROW EXCLUSIVE MODE;
  IF EXISTS (SELECT 1 FROM modulos WHERE mdl_ruta = '/fichaje') THEN
    RAISE EXCEPTION 'Ya existe un módulo /fichaje. Revise su catálogo antes de aplicar la migración.';
  END IF;
  PERFORM setval(pg_get_serial_sequence('modulos','mdl_id'), GREATEST((SELECT max(mdl_id) FROM modulos), (SELECT last_value FROM modulos_mdl_id_seq)));
  PERFORM setval(pg_get_serial_sequence('menus','mns_id'), GREATEST((SELECT max(mns_id) FROM menus), (SELECT last_value FROM menus_mns_id_seq)));
  INSERT INTO modulos (mdl_nombre, mdl_descripcion, mdl_icono, mdl_ruta, mdl_orden, mdl_color, mdl_grupo, mdl_activo)
  VALUES ('Fichaje', 'Turnos y atención ambulatoria', 'clipboard-outline', '/fichaje', 2, '#00897B', 'EMR', true)
  RETURNING mdl_id INTO v_modulo;

  INSERT INTO menus (mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_orden, mns_activo)
  VALUES
  (v_modulo, 'Fichaje y turnos', 'ticket-outline', '/fichaje/turnos', 1, true),
  (v_modulo, 'Signos vitales', 'pulse-outline', '/fichaje/signos-vitales', 2, true),
  (v_modulo, 'Consultorios', 'medical-outline', '/fichaje/consultorios', 3, true),
  (v_modulo, 'Gestión de consultorios', 'business-outline', '/fichaje/gestion-consultorios', 4, true),
  (v_modulo, 'Profesionales', 'people-outline', '/fichaje/profesionales', 5, true),
  (v_modulo, 'Horarios y cupos', 'calendar-number-outline', '/fichaje/horarios', 6, true),
  (v_modulo, 'Pantalla de llamado de pacientes', 'tv-outline', '/fichaje/llamados', 7, true);

  INSERT INTO modulo_rol (mdl_id, rls_id)
  SELECT v_modulo, rls_id FROM roles WHERE rls_codigo IN ('admin','recepcionista','medico','enfermeria');

  INSERT INTO menu_rol (mns_id, rls_id)
  SELECT m.mns_id, r.rls_id FROM menus m CROSS JOIN roles r
  WHERE m.mns_modulo_id = v_modulo AND (
    r.rls_codigo = 'admin'
    OR (r.rls_codigo = 'recepcionista' AND m.mns_ruta IN ('/fichaje/turnos','/fichaje/llamados'))
    OR (r.rls_codigo = 'medico' AND m.mns_ruta IN ('/fichaje/consultorios','/fichaje/llamados'))
    OR (r.rls_codigo = 'enfermeria' AND m.mns_ruta IN ('/fichaje/signos-vitales','/fichaje/llamados'))
  );
END $$;

ALTER TABLE reservas
  ADD COLUMN IF NOT EXISTS fichaje_estado TEXT,
  ADD COLUMN IF NOT EXISTS fichaje_borrador JSONB,
  ADD COLUMN IF NOT EXISTS fichaje_extra BOOLEAN NOT NULL DEFAULT false;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'reservas_fichaje_estado_check') THEN
    ALTER TABLE reservas ADD CONSTRAINT reservas_fichaje_estado_check CHECK (
      fichaje_estado IN ('ESPERA_SIGNOS', 'ESPERA_CONSULTORIO', 'EN_CONSULTA', 'FINALIZADA')
    );
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS reservas_fichaje_cola_idx
  ON reservas(sede_establecimiento_id, rsr_fecha, fichaje_estado);

CREATE UNIQUE INDEX IF NOT EXISTS reservas_horario_vigente_key
  ON reservas(rsr_medico_id, rsr_fecha, rsr_hora) WHERE rsr_estado <> 'cancelada';

DROP INDEX IF EXISTS reservas_rsr_medico_id_rsr_fecha_rsr_hora_key;

CREATE UNIQUE INDEX IF NOT EXISTS reservas_fichaje_consultorio_ocupado_key
  ON reservas(rsr_consultorio_id) WHERE fichaje_estado = 'EN_CONSULTA';

ALTER TABLE planificaciones_medicas
  ADD COLUMN IF NOT EXISTS fichaje_cupos_extra INTEGER NOT NULL DEFAULT 0;

DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'planificaciones_fichaje_cupos_extra_check') THEN
    ALTER TABLE planificaciones_medicas
      ADD CONSTRAINT planificaciones_fichaje_cupos_extra_check CHECK (fichaje_cupos_extra >= 0);
  END IF;
END $$;

ALTER TABLE notas_consulta
  ADD COLUMN IF NOT EXISTS fichaje_usuario_id INTEGER REFERENCES usuarios(srs_id),
  ADD COLUMN IF NOT EXISTS fichaje_riesgo TEXT,
  ADD COLUMN IF NOT EXISTS fichaje_glucemia DOUBLE PRECISION;

ALTER TABLE prescripciones
  ADD COLUMN IF NOT EXISTS fichaje_reserva_id INTEGER REFERENCES reservas(rsr_id);

CREATE INDEX IF NOT EXISTS prescripciones_fichaje_reserva_idx
  ON prescripciones(fichaje_reserva_id);

ALTER TABLE solicitudes_lab
  ADD COLUMN IF NOT EXISTS fichaje_reserva_id INTEGER REFERENCES reservas(rsr_id),
  ADD COLUMN IF NOT EXISTS fichaje_paciente_id INTEGER REFERENCES personas(per_id);

CREATE INDEX IF NOT EXISTS solicitudes_lab_fichaje_reserva_idx
  ON solicitudes_lab(fichaje_reserva_id);

CREATE TABLE IF NOT EXISTS fichaje_llamados (
  id SERIAL PRIMARY KEY,
  sede_establecimiento_id INTEGER NOT NULL REFERENCES establecimientos(stb_id),
  reserva_id INTEGER NOT NULL REFERENCES reservas(rsr_id),
  usuario_id INTEGER NOT NULL REFERENCES usuarios(srs_id),
  destino TEXT NOT NULL,
  creado_en TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS fichaje_llamados_sede_fecha_idx
  ON fichaje_llamados(sede_establecimiento_id, creado_en, id);

CREATE TABLE IF NOT EXISTS fichaje_solicitudes_extra (
  id SERIAL PRIMARY KEY,
  sede_establecimiento_id INTEGER NOT NULL REFERENCES establecimientos(stb_id),
  persona_id INTEGER NOT NULL REFERENCES personas(per_id),
  planificacion_id INTEGER NOT NULL REFERENCES planificaciones_medicas(pln_id),
  solicitado_por INTEGER NOT NULL REFERENCES usuarios(srs_id),
  resuelto_por INTEGER REFERENCES usuarios(srs_id),
  reserva_id INTEGER UNIQUE REFERENCES reservas(rsr_id),
  hora TEXT NOT NULL,
  motivo TEXT NOT NULL,
  estado TEXT NOT NULL DEFAULT 'PENDIENTE' CHECK (estado IN ('PENDIENTE', 'AUTORIZADA', 'RECHAZADA')),
  creado_en TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  resuelto_en TIMESTAMP(3)
);

CREATE INDEX IF NOT EXISTS fichaje_extra_sede_estado_idx
  ON fichaje_solicitudes_extra(sede_establecimiento_id, estado, id);

CREATE UNIQUE INDEX IF NOT EXISTS fichaje_extra_pendiente_idx
  ON fichaje_solicitudes_extra(persona_id, planificacion_id) WHERE estado = 'PENDIENTE';

COMMIT;
