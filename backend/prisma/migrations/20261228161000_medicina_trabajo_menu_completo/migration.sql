-- Menús de las demás áreas de Medicina del Trabajo. No toca los de otros módulos.
DO $$
DECLARE
  modulo INTEGER;
BEGIN
  LOCK TABLE "menus" IN SHARE ROW EXCLUSIVE MODE;
  SELECT "mdl_id" INTO modulo FROM "modulos" WHERE "mdl_ruta" = '/medicina-trabajo' LIMIT 1;
  IF modulo IS NULL THEN RETURN; END IF;

  UPDATE "modulos" SET "mdl_descripcion" = 'Exámenes ocupacionales, certificados, incapacidades e informes' WHERE "mdl_id" = modulo;

  INSERT INTO "menus" ("mns_modulo_id", "mns_nombre", "mns_icono", "mns_ruta", "mns_orden", "mns_grupo", "mns_activo")
  SELECT modulo, o.nombre, o.icono, '/medicina-trabajo/' || o.ruta, o.orden, o.grupo, true
  FROM (VALUES
    ('Asignación de fichas', 'ticket-outline', 'fichas', 30, 'Atención'),
    ('Signos vitales', 'pulse-outline', 'signos', 31, 'Atención'),
    ('Revisión médica', 'medkit-outline', 'revision', 32, 'Atención'),
    ('Recepción de rayos X', 'download-outline', 'recepcion-rayos-x', 33, 'Atención'),
    ('Recepción de laboratorio', 'download-outline', 'recepcion-laboratorio', 34, 'Atención'),
    ('Historial clínico', 'folder-open-outline', 'historial', 35, 'Atención'),
    ('Postocupacional', 'clipboard-outline', 'postocupacional', 41, 'Programaciones'),
    ('Control periódico', 'clipboard-outline', 'control', 42, 'Programaciones'),
    ('Eval. de incapacidades', 'accessibility-outline', 'incapacidades', 43, 'Programaciones'),
    ('Exámenes depurados', 'archive-outline', 'depurados', 44, 'Programaciones'),
    ('Informes de rayos X', 'scan-outline', 'informes-rayos-x', 50, 'Informes'),
    ('Informes de laboratorio', 'flask-outline', 'informes-laboratorio', 51, 'Informes'),
    ('Informe diario médico', 'document-text-outline', 'reportes/informe-diario', 60, 'Reportes'),
    ('Estadístico mensual', 'calendar-outline', 'reportes/mensual', 61, 'Reportes'),
    ('Estadístico por médico', 'person-outline', 'reportes/medico', 62, 'Reportes'),
    ('ASUSS', 'bar-chart-outline', 'reportes/asuss', 63, 'Reportes'),
    ('Estadístico por empresa', 'business-outline', 'reportes/empresa', 64, 'Reportes'),
    ('Estadísticas', 'stats-chart-outline', 'reportes/estadisticas', 65, 'Reportes'),
    ('Atenciones', 'list-outline', 'reportes/atenciones', 66, 'Reportes'),
    ('Certificados a Afiliación', 'send-outline', 'reportes/afiliacion', 67, 'Reportes'),
    ('Bloqueo de fichas', 'lock-closed-outline', 'bloqueos', 70, 'Administración'),
    ('Seguimiento de trámite', 'git-commit-outline', 'seguimiento', 71, 'Administración'),
    ('Registro administrativo', 'file-tray-full-outline', 'registro-administrativo', 72, 'Administración')
  ) AS o(nombre, icono, ruta, orden, grupo)
  WHERE NOT EXISTS (SELECT 1 FROM "menus" WHERE "mns_ruta" = '/medicina-trabajo/' || o.ruta);
END $$;
