-- Integración nativa de Fichaje en INTEGRA 2.0 (mdl_id = 41, colas compartidas, cupos extra y llamados)

INSERT INTO modulos (mdl_id, mdl_nombre, mdl_descripcion, mdl_icono, mdl_ruta, mdl_orden, mdl_color, mdl_grupo, mdl_activo)
VALUES (41, 'Fichaje', 'Turnos y atención ambulatoria', 'clipboard-outline', '/fichaje', 2, '#00897B', 'EMR', true)
ON CONFLICT (mdl_id) DO UPDATE SET
  mdl_nombre = EXCLUDED.mdl_nombre,
  mdl_descripcion = EXCLUDED.mdl_descripcion,
  mdl_icono = EXCLUDED.mdl_icono,
  mdl_ruta = EXCLUDED.mdl_ruta,
  mdl_orden = EXCLUDED.mdl_orden,
  mdl_color = EXCLUDED.mdl_color,
  mdl_grupo = EXCLUDED.mdl_grupo,
  mdl_activo = true;

INSERT INTO menus (mns_id, mns_modulo_id, mns_nombre, mns_icono, mns_ruta, mns_orden, mns_activo)
VALUES
  (4101, 41, 'Fichaje y turnos', 'ticket-outline', '/fichaje/turnos', 1, true),
  (4102, 41, 'Signos vitales', 'pulse-outline', '/fichaje/signos-vitales', 2, true),
  (4103, 41, 'Consultorios', 'medical-outline', '/fichaje/consultorios', 3, true),
  (4104, 41, 'Gestión de consultorios', 'business-outline', '/fichaje/gestion-consultorios', 4, true),
  (4105, 41, 'Profesionales', 'people-outline', '/fichaje/profesionales', 5, true),
  (4106, 41, 'Horarios y cupos', 'calendar-number-outline', '/fichaje/horarios', 6, true),
  (4107, 41, 'Pantalla de llamado de pacientes', 'tv-outline', '/fichaje/llamados', 7, true)
ON CONFLICT (mns_id) DO UPDATE SET
  mns_modulo_id = EXCLUDED.mns_modulo_id,
  mns_nombre = EXCLUDED.mns_nombre,
  mns_icono = EXCLUDED.mns_icono,
  mns_ruta = EXCLUDED.mns_ruta,
  mns_orden = EXCLUDED.mns_orden,
  mns_activo = true;

INSERT INTO modulo_rol (mdl_id, rls_id)
SELECT 41, rls_id
FROM roles
WHERE rls_codigo IN ('admin', 'medico', 'enfermeria', 'recepcionista')
ON CONFLICT DO NOTHING;

DELETE FROM menu_rol WHERE mns_id BETWEEN 4101 AND 4107;

SELECT setval(pg_get_serial_sequence('modulos', 'mdl_id'), GREATEST((SELECT COALESCE(MAX(mdl_id), 1) FROM modulos), 41));
SELECT setval(pg_get_serial_sequence('menus', 'mns_id'), GREATEST((SELECT COALESCE(MAX(mns_id), 1) FROM menus), 4107));

ALTER TABLE reservas
  ADD COLUMN IF NOT EXISTS fichaje_estado TEXT,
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

ALTER TABLE solicitudes_lab
  ADD COLUMN IF NOT EXISTS sol_reserva_id INTEGER REFERENCES reservas(rsr_id);

CREATE INDEX IF NOT EXISTS solicitudes_lab_reserva_idx
  ON solicitudes_lab(sol_reserva_id);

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
