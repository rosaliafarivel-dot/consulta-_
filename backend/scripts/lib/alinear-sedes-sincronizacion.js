const fs = require('fs');
const path = require('path');
const { sinTransaccion } = require('../generar-sql-hospital-desde-copia');

const NOMBRE_HOSPITAL = 'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.';
const NOMBRE_NACIONAL = 'Oficina Nacional - Caja de Salud de Caminos y R.A.';
const literal = valor => "'" + String(valor).replace(/'/g, "''") + "'";

function validarCatalogo(catalogo) {
  if (catalogo.formato !== 1 || !Array.isArray(catalogo.sedes) || catalogo.sedes.length !== 16) {
    throw new Error('Se requiere el catálogo institucional de 16 sedes de Hyperium.');
  }
  const ids = new Set(), nombres = new Set();
  for (const s of catalogo.sedes) {
    if (!Number.isSafeInteger(s.id) || s.id <= 0 || s.id > 2147483647 ||
        typeof s.nombre !== 'string' || !s.nombre || typeof s.departamento !== 'string' ||
        ids.has(s.id) || nombres.has(s.nombre)) throw new Error('Catálogo ambiguo o inválido.');
    ids.add(s.id); nombres.add(s.nombre);
  }
  if (!nombres.has(NOMBRE_HOSPITAL) || !nombres.has(NOMBRE_NACIONAL)) {
    throw new Error('Falta el hospital o la Oficina Nacional.');
  }
  return catalogo;
}

function correspondencias(catalogo, actuales) {
  validarCatalogo(catalogo);
  return catalogo.sedes.map(s => {
    const candidatas = actuales.filter(a => a.nombre === s.nombre);
    if (candidatas.length !== 1 || candidatas[0].departamento !== s.departamento) {
      throw new Error('Falta clasificar una sede o su identidad es ambigua: ' + s.nombre);
    }
    const ocupante = actuales.find(a => a.id === s.id);
    if (ocupante && !catalogo.sedes.some(a => a.nombre === ocupante.nombre)) {
      throw new Error('Un ID institucional está ocupado por una sede no reconocida: ' + s.id);
    }
    return { nombre: s.nombre, origen: candidatas[0].id, destino: s.id };
  });
}

function generarSql(catalogo, { aplicar = false, falloPrueba = false, copia = false } = {}) {
  validarCatalogo(catalogo);
  const preparacion = fs.readFileSync(path.resolve(__dirname, '../../../deploy/sedes/07_preparar_hospital_desde_copia.sql'), 'utf8');
  const filas = catalogo.sedes.map(s => `(${s.id}, ${literal(s.nombre)}, ${literal(s.departamento)})`).join(',\n');
  return `-- Generado por preparar-hospital-sincronizacion.js. No instala replicación.
BEGIN;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '120s';
SET LOCAL search_path = public, pg_catalog;
SET LOCAL client_min_messages = warning;
DO $proteccion$
BEGIN
 IF current_setting('integra.preparacion_hospital', true) IS DISTINCT FROM 'confirmada' THEN
  RAISE EXCEPTION 'Usar el ejecutor de preparación, no ejecutar el SQL directamente';
 END IF;
END $proteccion$;
-- Bloquear referencias antes de clasificar; el backend debe permanecer detenido.
LOCK TABLE establecimientos IN EXCLUSIVE MODE;
${copia ? '-- Destino de prueba aislado: se permite partir de un catálogo completo.' : `DO $validar_hospital$
BEGIN
 IF (SELECT count(*) FROM establecimientos WHERE stb_estado='activo') <> 1 OR
    NOT EXISTS (SELECT 1 FROM establecimientos WHERE stb_estado='activo' AND stb_nombre=${literal(NOMBRE_HOSPITAL)}) THEN
  RAISE EXCEPTION 'El destino no tiene el catálogo exclusivo hospitalario';
 END IF;
 IF to_regclass('public.integra_configuracion_servidor') IS NOT NULL THEN
  IF EXISTS (SELECT 1 FROM public.integra_configuracion_servidor WHERE perfil='principal' OR habilitado) THEN
   RAISE EXCEPTION 'La configuración SQL corresponde al principal';
  END IF;
 END IF;
END $validar_hospital$;`}
DO $bloquear$
DECLARE r record;
BEGIN
 FOR r IN SELECT DISTINCT n.nspname, c.relname FROM pg_constraint fk
   JOIN pg_class c ON c.oid=fk.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE fk.contype='f' AND fk.confrelid='public.establecimientos'::regclass
   ORDER BY n.nspname,c.relname LOOP
  EXECUTE format('LOCK TABLE %I.%I IN SHARE ROW EXCLUSIVE MODE',r.nspname,r.relname);
 END LOOP;
 IF EXISTS (SELECT 1 FROM pg_constraint WHERE contype='f'
    AND confrelid='public.establecimientos'::regclass
    AND (confupdtype <> 'c' OR array_length(conkey,1) <> 1 OR NOT convalidated)) THEN
  RAISE EXCEPTION 'Hay referencias sin ON UPDATE CASCADE, compuestas o sin validar';
 END IF;
END $bloquear$;

${sinTransaccion(preparacion, '07_preparar_hospital_desde_copia.sql')}

CREATE TEMP TABLE sync_sedes_canonicas (
 destino integer PRIMARY KEY, nombre text UNIQUE NOT NULL, departamento text NOT NULL
) ON COMMIT DROP;
INSERT INTO sync_sedes_canonicas VALUES ${filas};
CREATE TEMP TABLE sync_sedes_movimientos (
 nombre text PRIMARY KEY, origen integer UNIQUE NOT NULL,
 temporal integer UNIQUE NOT NULL, destino integer UNIQUE NOT NULL
) ON COMMIT DROP;
-- Verificar también en el servidor destino el contenido anterior y posterior.
-- Las referencias se comparan por nombre institucional, no por el ID permutado.
CREATE TEMP TABLE sync_filas_antes (tabla oid, clave jsonb, huella text, PRIMARY KEY(tabla,clave)) ON COMMIT DROP;
CREATE TEMP TABLE sync_filas_despues (LIKE sync_filas_antes INCLUDING ALL) ON COMMIT DROP;
CREATE FUNCTION pg_temp.sync_capturar_estado(destino regclass) RETURNS void LANGUAGE plpgsql AS $capturar$
DECLARE t record; f record; normalizado text; expresion_pk text;
BEGIN
 FOR t IN SELECT c.oid,n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='public' AND c.relkind IN ('r','p') AND c.oid <> 'public.establecimientos'::regclass
  ORDER BY c.oid LOOP
  normalizado := 'to_jsonb(t)';
  FOR f IN SELECT DISTINCT a.attname FROM pg_constraint k
   JOIN pg_attribute a ON a.attrelid=k.conrelid AND a.attnum=k.conkey[1]
   WHERE k.contype='f' AND k.conrelid=t.oid AND k.confrelid='public.establecimientos'::regclass LOOP
   normalizado := format('(%s - %L || jsonb_build_object(%L,(SELECT e.stb_nombre FROM public.establecimientos e WHERE e.stb_id=t.%I)))',
     normalizado,f.attname,f.attname,f.attname);
  END LOOP;
  SELECT string_agg(format('(%s)->%L',normalizado,a.attname),',' ORDER BY x.orden)
   INTO expresion_pk FROM pg_index i CROSS JOIN LATERAL unnest(i.indkey) WITH ORDINALITY x(numero,orden)
   JOIN pg_attribute a ON a.attrelid=i.indrelid AND a.attnum=x.numero
   WHERE i.indrelid=t.oid AND i.indisprimary;
  IF expresion_pk IS NULL THEN RAISE EXCEPTION 'Tabla sin PK: revisar antes de alinear'; END IF;
  EXECUTE format('INSERT INTO %s SELECT %s,jsonb_build_array(%s),md5((%s)::text) FROM %I.%I t',
    destino,t.oid,expresion_pk,normalizado,t.nspname,t.relname);
 END LOOP;
END $capturar$;
SELECT pg_temp.sync_capturar_estado('sync_filas_antes'::regclass);
-- La bitácora es inmutable incluso para una cascada legítima de su FK.
-- Suspender únicamente su guarda, bajo bloqueo exclusivo y con huella de todo
-- el contenido salvo esa FK. DDL y restauración pertenecen a esta transacción.
LOCK TABLE bitacora_almacen IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE sync_guardas_bitacora ON COMMIT DROP AS
 SELECT t.tgname,t.tgenabled FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
 WHERE t.tgrelid='bitacora_almacen'::regclass AND NOT t.tgisinternal
 AND p.proname='bitacora_almacen_inmutable';
CREATE TEMP TABLE sync_huella_bitacora ON COMMIT DROP AS
 SELECT count(*) cantidad,COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) huella
 FROM bitacora_almacen t;
DO $suspender_guarda$
DECLARE r record;
BEGIN
 FOR r IN SELECT * FROM sync_guardas_bitacora WHERE tgenabled <> 'D' LOOP
  EXECUTE format('ALTER TABLE bitacora_almacen DISABLE TRIGGER %I',r.tgname);
 END LOOP;
END $suspender_guarda$;
DO $alinear$
DECLARE r record; base_temporal bigint; secuencia regclass; valor_secuencia bigint; secuencia_usada boolean;
BEGIN
 IF EXISTS (SELECT 1 FROM sync_sedes_canonicas k LEFT JOIN establecimientos e
     ON e.stb_nombre=k.nombre GROUP BY k.nombre,k.departamento
     HAVING count(e.stb_id) <> 1 OR min(e.stb_departamento) <> k.departamento) THEN
  RAISE EXCEPTION 'No coinciden los nombres y departamentos institucionales';
 END IF;
 IF EXISTS (SELECT 1 FROM sync_sedes_canonicas k JOIN establecimientos e ON e.stb_id=k.destino
   WHERE NOT EXISTS (SELECT 1 FROM sync_sedes_canonicas x WHERE x.nombre=e.stb_nombre)) THEN
  RAISE EXCEPTION 'Un ID de Hyperium pertenece a una sede local no reconocida';
 END IF;
 SELECT greatest(COALESCE(max(stb_id),0), (SELECT max(destino) FROM sync_sedes_canonicas))
   INTO base_temporal FROM establecimientos;
 -- ID temporales positivos para no confundir el ID virtual -1 del principal.
 IF base_temporal > 2147483600 THEN RAISE EXCEPTION 'No hay espacio para IDs temporales'; END IF;
 INSERT INTO sync_sedes_movimientos
 SELECT k.nombre,e.stb_id,(base_temporal+row_number() OVER (ORDER BY k.destino))::integer,k.destino
 FROM sync_sedes_canonicas k JOIN establecimientos e ON e.stb_nombre=k.nombre
 WHERE e.stb_id <> k.destino;
 FOR r IN SELECT * FROM sync_sedes_movimientos ORDER BY destino LOOP
  UPDATE establecimientos SET stb_id=r.temporal WHERE stb_id=r.origen;
 END LOOP;
 FOR r IN SELECT * FROM sync_sedes_movimientos ORDER BY destino LOOP
  UPDATE establecimientos SET stb_id=r.destino WHERE stb_id=r.temporal;
 END LOOP;
 IF EXISTS (SELECT 1 FROM sync_sedes_canonicas k LEFT JOIN establecimientos e
   ON e.stb_id=k.destino AND e.stb_nombre=k.nombre AND e.stb_departamento=k.departamento
   WHERE e.stb_id IS NULL) THEN RAISE EXCEPTION 'Falló la alineación; se revierte todo'; END IF;
 -- No tocar setval: las secuencias no son transaccionales. 07 ya creó el catálogo
 -- con nextval; comprobar que la secuencia permanece por encima del máximo final.
 secuencia := pg_get_serial_sequence('public.establecimientos','stb_id')::regclass;
 IF secuencia IS NULL THEN RAISE EXCEPTION 'Falta la secuencia de establecimientos'; END IF;
 EXECUTE format('SELECT last_value,is_called FROM %s',secuencia) INTO valor_secuencia,secuencia_usada;
 IF valor_secuencia < (SELECT max(stb_id) FROM establecimientos) OR
    (NOT secuencia_usada AND valor_secuencia = (SELECT max(stb_id) FROM establecimientos)) THEN
  RAISE EXCEPTION 'Secuencia atrasada; reparar por separado antes de preparar';
 END IF;
END $alinear$;
DO $restaurar_guarda$
DECLARE r record; cantidad_actual bigint; huella_actual numeric;
BEGIN
 SELECT count(*),COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0)
 INTO cantidad_actual,huella_actual FROM bitacora_almacen t;
 IF EXISTS (SELECT 1 FROM sync_huella_bitacora WHERE cantidad <> cantidad_actual OR huella <> huella_actual) THEN
  RAISE EXCEPTION 'La bitácora cambió fuera de su FK: se revierte toda la preparación';
 END IF;
 FOR r IN SELECT * FROM sync_guardas_bitacora LOOP
  IF r.tgenabled='O' THEN EXECUTE format('ALTER TABLE bitacora_almacen ENABLE TRIGGER %I',r.tgname);
  ELSIF r.tgenabled='A' THEN EXECUTE format('ALTER TABLE bitacora_almacen ENABLE ALWAYS TRIGGER %I',r.tgname);
  ELSIF r.tgenabled='R' THEN EXECUTE format('ALTER TABLE bitacora_almacen ENABLE REPLICA TRIGGER %I',r.tgname);
  ELSIF r.tgenabled='D' THEN EXECUTE format('ALTER TABLE bitacora_almacen DISABLE TRIGGER %I',r.tgname);
  ELSE RAISE EXCEPTION 'Estado de trigger no reconocido'; END IF;
 END LOOP;
END $restaurar_guarda$;
SELECT pg_temp.sync_capturar_estado('sync_filas_despues'::regclass);
DO $verificar_contenido$
BEGIN
 IF EXISTS (SELECT 1 FROM sync_filas_antes a LEFT JOIN sync_filas_despues d USING(tabla,clave)
   WHERE d.huella IS DISTINCT FROM a.huella) THEN
  RAISE EXCEPTION 'Cambió contenido o desapareció una fila al alinear las sedes: se revierte todo';
 END IF;
 IF EXISTS (SELECT 1 FROM sync_filas_despues d LEFT JOIN sync_filas_antes a USING(tabla,clave)
   WHERE a.clave IS NULL AND d.tabla <> 'public.auditoria_afiliacion'::regclass) THEN
  RAISE EXCEPTION 'Aparecieron filas inesperadas al alinear las sedes: se revierte todo';
 END IF;
END $verificar_contenido$;
SELECT jsonb_build_object('fase','catalogo_alineado','aplicado',${aplicar},
 'hospitalId',(SELECT stb_id FROM establecimientos WHERE stb_nombre=${literal(NOMBRE_HOSPITAL)}),
 'nacionalId',(SELECT stb_id FROM establecimientos WHERE stb_nombre=${literal(NOMBRE_NACIONAL)}),
 'sedesActivas',(SELECT count(*) FROM establecimientos WHERE stb_estado='activo'),
 'idsReasignados',(SELECT count(*) FROM sync_sedes_movimientos),
 'contenidoVerificado',true,
 'sincronizacionActiva',false,'requiereRenovarSesiones',true);
${falloPrueba ? "DO $$ BEGIN RAISE EXCEPTION 'FALLO_FORZADO_PRUEBA'; END $$;" : ''}
${aplicar ? 'COMMIT;' : 'ROLLBACK;'}
`;
}

module.exports = { validarCatalogo, correspondencias, generarSql, NOMBRE_HOSPITAL, NOMBRE_NACIONAL };
