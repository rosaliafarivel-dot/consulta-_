-- Ejecutar en pgAdmin, sobre la base institucional correcta, con respaldo previo.
-- Repara contadores de las altas afectadas sin borrar ni modificar sus filas.
-- No ejecutar si existe un esquema de IDs distribuidos por nodo sin revisarlo.
BEGIN;
SET LOCAL lock_timeout = '10s';
DO $repair$
DECLARE
  r record;
  contador text;
  ultimo bigint;
  usado boolean;
  maximo bigint;
  incremento bigint;
BEGIN
  FOR r IN
    SELECT c.relname AS tabla, a.attname AS columna
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_constraint k ON k.conrelid = c.oid AND k.contype = 'p' AND cardinality(k.conkey) = 1
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum = k.conkey[1]
    WHERE n.nspname = 'public' AND c.relname IN
      ('personas', 'afiliaciones', 'planificaciones_medicas', 'ausencias',
       'lotes_desvinculacion', 'detalles_lote_desvinculacion', 'auditoria_afiliacion',
       'relaciones_familiares', 'documentos_respaldo')
    ORDER BY c.relname
  LOOP
    EXECUTE format('LOCK TABLE public.%I IN SHARE ROW EXCLUSIVE MODE', r.tabla);
    contador := pg_get_serial_sequence(format('public.%I', r.tabla), r.columna);
    IF contador IS NULL THEN CONTINUE; END IF;
    SELECT seqincrement INTO incremento FROM pg_sequence WHERE seqrelid = contador::regclass;
    IF incremento <> 1 THEN
      RAISE EXCEPTION 'La secuencia % usa incremento %, revise su estrategia de IDs antes de reparar', contador, incremento;
    END IF;
    EXECUTE format('SELECT last_value, is_called FROM %s', contador) INTO ultimo, usado;
    EXECUTE format('SELECT max(%I)::bigint FROM public.%I', r.columna, r.tabla) INTO maximo;
    IF maximo IS NOT NULL AND (maximo > ultimo OR (maximo = ultimo AND NOT usado)) THEN
      -- ALTER RESTART se revierte con ROLLBACK; nunca se baja el contador.
      EXECUTE format('ALTER SEQUENCE %s RESTART WITH %s', contador, maximo + 1);
      RAISE NOTICE '%: siguiente identificador ajustado a %', r.tabla, maximo + 1;
    ELSE
      RAISE NOTICE '%: contador correcto; sin cambios', r.tabla;
    END IF;
  END LOOP;
END $repair$;
COMMIT;
