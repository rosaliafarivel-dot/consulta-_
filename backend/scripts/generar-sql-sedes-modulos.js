const fs = require('fs');
const path = require('path');
const { Prisma } = require('@prisma/client');
const { equivalencias, normalizar } = require('./generar-sql-afiliados-sede');
const extras = require('../config/alias-ubicaciones-sede.json');
const globales = require('../config/catalogos-globales-sede.json').modelos;
const modelos = Prisma.dmmf.datamodel.models;
const q = nombre => '"' + nombre.replace(/"/g, '""') + '"';
const lit = texto => "'" + texto.replace(/'/g, "''") + "'";
const tabla = m => q(m.dbName || m.name);
const columna = (m, nombre) => q(m.fields.find(f => f.name === nombre).dbName || nombre);
const propietario = m => m.fields.find(f => f.name === 'sedeId') ||
  (['Persona', 'PadronLegado'].includes(m.name) ? m.fields.find(f => f.name === 'establecimientoId') : null);
const operativos = modelos.filter(m => !globales[m.name] && propietario(m));
const nuevas = operativos.filter(m => m.name !== 'Persona' && m.name !== 'PadronLegado');
const porNombre = new Map(modelos.map(m => [m.name, m]));
const normalizado = exp => `regexp_replace(translate(lower(COALESCE(${exp}, '')), 'áéíóúüñ', 'aeiouun'), '[^a-z0-9]', '', 'g')`;
const clave = m => m.fields.find(f => f.isId && f.kind === 'scalar');

function relaciones(m) {
  const prioridad = ['activo', 'zona', 'almacen', 'almacenRef', 'origen', 'cabecera', 'movimiento', 'certificado',
    'persona', 'paciente', 'titular', 'empleado', 'prescripcion', 'ingreso', 'salida', 'lote', 'pedido', 'informe', 'caso', 'reserva', 'medico', 'conductor', 'articulo', 'venta'];
  return m.fields.filter(f => f.kind === 'object' && f.relationFromFields?.length === 1 && propietario(porNombre.get(f.type)))
    .sort((a,b) => (prioridad.indexOf(a.name) < 0 ? 100 : prioridad.indexOf(a.name)) - (prioridad.indexOf(b.name) < 0 ? 100 : prioridad.indexOf(b.name)));
}

function generarSql() {
  if (nuevas.length !== modelos.filter(m => !globales[m.name] && !['Persona', 'PadronLegado'].includes(m.name)).length) {
    throw new Error('Hay modelos operativos sin sede. Ejecuta extender-esquema-sedes y prisma generate.');
  }
  const eq = equivalencias().map(e => ({ ...e, claves: [...new Set([...e.claves, ...(extras[e.codigo] || []).map(normalizar)])] }));
  const aliasVistos = new Map();
  for (const e of eq) for (const alias of e.claves) {
    if (aliasVistos.has(alias) && aliasVistos.get(alias) !== e.codigo) throw new Error('Alias ambiguo: ' + alias);
    aliasVistos.set(alias, e.codigo);
  }
  const estructura = fs.readFileSync(path.join(__dirname, '..', 'prisma', 'migrations', '20261118160000_sedes_todos_modulos', 'migration.sql'), 'utf8');
  const instrucciones = [];
  const contabilizar = (m, criterio, update) => `WITH filas AS (${update} RETURNING 1)
INSERT INTO resumen_sedes_modulos SELECT ${lit(m.name)}, ${lit(criterio)}, count(*) FROM filas HAVING count(*) > 0;`;
  const pendientes = m => `t.${q(propietario(m).dbName)} IS NULL`;
  const actualizarPorTexto = (m, exp, desde = '', condicion = '') => contabilizar(m, 'ubicacion_identificada',
    `UPDATE ${tabla(m)} t SET ${q(propietario(m).dbName)} = e.sede_id FROM equivalencias_sedes_modulos e ${desde}
WHERE ${pendientes(m)} ${condicion} AND e.claves ? ${normalizado(exp)}`);
  const camposTexto = {
    ActivoZona: ['nombre'], ActivoArea: ['ubicacion'], Almacen: ['nombre', 'ubicacion'], IinAlmacen: ['nombre'],
    FarmadocSucursal: ['nombre'], PersonalEmpleado: [], IinCierre: ['almacen'], IinIngreso: ['almacen'], IinSalida: ['almacenOrigen'],
    CertificadoIncapacidad: [], ServicioInforme: [],
  };
  for (const m of nuevas) {
    const est = m.fields.find(f => f.name === 'establecimientoId' && f.kind === 'scalar');
    if (est) instrucciones.push(actualizarPorTexto(m, 's.stb_nombre', ', establecimientos s', `AND s.stb_id = t.${q(est.dbName || est.name)}`));
    for (const nombre of camposTexto[m.name] || []) {
      if (m.fields.some(f => f.name === nombre && f.type === 'String')) instrucciones.push(actualizarPorTexto(m, 't.' + columna(m, nombre)));
    }
    if (m.name === 'PersonalEmpleado') {
      const r = m.fields.find(f => f.type === 'RrhhRegional' && f.relationFromFields?.length);
      const padre = porNombre.get('RrhhRegional');
      instrucciones.push(actualizarPorTexto(m, 'r.' + columna(padre, 'nombre'), ', ' + tabla(padre) + ' r',
        `AND r.${columna(padre, r.relationToFields[0])} = t.${columna(m, r.relationFromFields[0])}`));
    }
    // Datos clínicos antiguos con CI en texto y sin relación Persona: sólo
    // asignar cuando todas las coincidencias pertenecen a una misma sede.
    const ci = m.fields.find(f => ['ci', 'pacienteCi', 'cedula', 'numeroDocumento'].includes(f.name) && f.type === 'String');
    if (ci) instrucciones.push(contabilizar(m, 'documento_en_sede_unica', `UPDATE ${tabla(m)} t SET ${q(propietario(m).dbName)} = p.sede
FROM (SELECT per_numero_documento, min(per_establecimiento_id) sede FROM personas WHERE per_establecimiento_id IS NOT NULL AND per_numero_documento IS NOT NULL
GROUP BY per_numero_documento HAVING count(DISTINCT per_establecimiento_id) = 1) p
WHERE ${pendientes(m)} AND p.per_numero_documento = btrim(t.${q(ci.dbName || ci.name)})`));
  }
  const propagaciones = [];
  for (const m of nuevas) for (const r of relaciones(m)) {
    const padre = porNombre.get(r.type);
    propagaciones.push(contabilizar(m, 'registro_padre', `UPDATE ${tabla(m)} t SET ${q(propietario(m).dbName)} = p.${q(propietario(padre).dbName)}
FROM ${tabla(padre)} p WHERE ${pendientes(m)} AND p.${columna(padre, r.relationToFields[0])} = t.${columna(m, r.relationFromFields[0])}
AND p.${q(propietario(padre).dbName)} IS NOT NULL`));
  }
  // Campos polimórficos: adjuntos y auditoría deben seguir al registro original.
  const entidades = { persona: 'Persona', afiliacion: 'Afiliacion', relacion_familiar: 'RelacionFamiliar', baja: 'Baja',
    documento_respaldo: 'DocumentoRespaldo', certificado_incapacidad: 'CertificadoIncapacidad', activo_fijo: 'ActivoFijo',
    vehiculo: 'Vehiculo', empleado: 'PersonalEmpleado' };
  for (const nombre of ['AuditoriaAfiliacion', 'ArchivoAdjunto']) {
    const m = porNombre.get(nombre);
    const tipo = columna(m, nombre === 'ArchivoAdjunto' ? 'entidadTipo' : 'entidad');
    const id = columna(m, 'entidadId');
    for (const [entidad, padreNombre] of Object.entries(entidades)) {
      const padre = porNombre.get(padreNombre);
      propagaciones.push(contabilizar(m, 'entidad_vinculada', `UPDATE ${tabla(m)} t SET ${q(propietario(m).dbName)} = p.${q(propietario(padre).dbName)}
FROM ${tabla(padre)} p WHERE ${pendientes(m)} AND t.${tipo} = ${lit(entidad)} AND t.${id} = p.${columna(padre, clave(padre).name)}
AND p.${q(propietario(padre).dbName)} IS NOT NULL`));
    }
  }
  const fallback = nuevas.map(m => contabilizar(m, 'sin_ubicacion_oficina_nacional', `UPDATE ${tabla(m)} t SET ${q(propietario(m).dbName)} =
(SELECT sede_id FROM equivalencias_sedes_modulos WHERE codigo='LP-OFICINA-NACIONAL') WHERE ${pendientes(m)}`));
  const controles = nuevas.map(m => `SELECT ${lit(m.name)} AS modelo, count(*)::bigint AS sin_sede FROM ${tabla(m)} WHERE ${q(propietario(m).dbName)} IS NULL`).join('\nUNION ALL\n');
  const huellas = nuevas.map(m => `INSERT INTO huellas_sedes_modulos SELECT ${lit(m.name)}, count(*),
COALESCE(sum(hashtextextended((to_jsonb(t)-'sede_establecimiento_id')::text,0)::numeric),0) FROM ${tabla(m)} t;`).join('\n');
  const conflictos = nuevas.flatMap(m => relaciones(m).filter(r => !(m.name==='ActivoAsignacion' && r.name==='custodio')).map(r => {
    const padre = porNombre.get(r.type);
    return `SELECT ${lit(m.name)} modelo, ${lit(r.name)} relacion, count(*)::bigint registros FROM ${tabla(m)} t
JOIN ${tabla(padre)} p ON p.${columna(padre, r.relationToFields[0])}=t.${columna(m,r.relationFromFields[0])}
WHERE t.${q(propietario(m).dbName)} <> p.${q(propietario(padre).dbName)}`;
  })).join('\nUNION ALL\n');
  return `-- INTEGRA: estructura y clasificación de datos operativos de TODOS los módulos.
-- Principal/desarrollo. Respaldar y detener backend. Requiere 01 y 03 aplicados.
-- No borra registros ni modifica sus identidades; conserva sedeId ya asignada.
BEGIN;
SET LOCAL search_path = public, pg_catalog;
SET LOCAL lock_timeout = '10s';
SET LOCAL statement_timeout = '10min';
DO $$ BEGIN
 IF (SELECT count(*) FROM personas WHERE per_establecimiento_id IS NULL) > 0 THEN
  RAISE EXCEPTION 'Clasifique primero los afiliados con 03_afiliados_por_sede.sql';
 END IF;
END $$;
${estructura}
CREATE TEMP TABLE huellas_sedes_modulos (modelo text PRIMARY KEY, cantidad bigint, huella numeric) ON COMMIT DROP;
${huellas}
-- La bitácora impide UPDATE por diseño. Bloquear la tabla y suspender sólo
-- ese disparador durante la asignación de sede, comprobando todo su contenido.
LOCK TABLE bitacora_almacen IN ACCESS EXCLUSIVE MODE;
CREATE TEMP TABLE guardas_bitacora_sedes ON COMMIT DROP AS
 SELECT t.tgname, t.tgenabled FROM pg_trigger t JOIN pg_proc p ON p.oid=t.tgfoid
 WHERE t.tgrelid='bitacora_almacen'::regclass AND NOT t.tgisinternal AND p.proname='bitacora_almacen_inmutable';
CREATE TEMP TABLE huella_bitacora_sedes ON COMMIT DROP AS
 SELECT count(*) cantidad, COALESCE(sum(hashtextextended((to_jsonb(b)-'sede_establecimiento_id')::text,0)::numeric),0) huella
 FROM bitacora_almacen b;
DO $$ DECLARE g record; BEGIN
 FOR g IN SELECT * FROM guardas_bitacora_sedes WHERE tgenabled <> 'D' LOOP
  EXECUTE format('ALTER TABLE bitacora_almacen DISABLE TRIGGER %I', g.tgname);
 END LOOP;
END $$;
CREATE TEMP TABLE resumen_sedes_modulos (modelo text, criterio text, cantidad bigint) ON COMMIT DROP;
CREATE TEMP TABLE equivalencias_sedes_modulos ON COMMIT DROP AS
 SELECT e->>'codigo' codigo, e->>'nombre' nombre, e->'claves' claves, s.stb_id sede_id
 FROM jsonb_array_elements(${lit(JSON.stringify(eq))}::jsonb) e
 JOIN establecimientos s ON s.stb_nombre=e->>'nombre' AND s.stb_estado='activo';
DO $$ BEGIN
 IF (SELECT count(*) FROM equivalencias_sedes_modulos) <> ${eq.length} THEN
  RAISE EXCEPTION 'Ejecute primero 01_principal_y_desarrollo.sql actualizado; faltan sedes o hay duplicados';
 END IF;
END $$;
${instrucciones.join('\n')}
DO $propagar$ DECLARE anterior bigint; actual bigint; BEGIN
 FOR vuelta IN 1..12 LOOP
  SELECT COALESCE(sum(cantidad),0) INTO anterior FROM resumen_sedes_modulos;
  ${propagaciones.join('\n')}
  SELECT COALESCE(sum(cantidad),0) INTO actual FROM resumen_sedes_modulos;
  EXIT WHEN anterior=actual;
 END LOOP;
END $propagar$;
${fallback.join('\n')}
DO $conservar$ DECLARE m jsonb; n bigint; h numeric; BEGIN
 FOR m IN SELECT value FROM jsonb_array_elements(${lit(JSON.stringify(nuevas.map(m=>({modelo:m.name,tabla:m.dbName||m.name}))))}::jsonb) LOOP
  EXECUTE format('SELECT count(*), COALESCE(sum(hashtextextended((to_jsonb(t)-%L)::text,0)::numeric),0) FROM %I t',
    'sede_establecimiento_id',m->>'tabla') INTO n,h;
  IF EXISTS (SELECT 1 FROM huellas_sedes_modulos WHERE modelo=m->>'modelo' AND (cantidad<>n OR huella<>h)) THEN
    RAISE EXCEPTION 'Cambió el contenido operativo de %. Se revierte la asignación de sedes.', m->>'modelo';
  END IF;
 END LOOP;
END $conservar$;
DO $$ DECLARE g record; n bigint; h numeric; BEGIN
 SELECT count(*), COALESCE(sum(hashtextextended((to_jsonb(b)-'sede_establecimiento_id')::text,0)::numeric),0) INTO n,h FROM bitacora_almacen b;
 IF EXISTS (SELECT 1 FROM huella_bitacora_sedes WHERE cantidad<>n OR huella<>h) THEN
  RAISE EXCEPTION 'Se alteró el contenido de la bitácora; se revierte la migración';
 END IF;
 FOR g IN SELECT * FROM guardas_bitacora_sedes WHERE tgenabled <> 'D' LOOP
  EXECUTE format('ALTER TABLE bitacora_almacen ENABLE %s TRIGGER %I',
    CASE g.tgenabled WHEN 'A' THEN 'ALWAYS' WHEN 'R' THEN 'REPLICA' ELSE '' END, g.tgname);
 END LOOP;
END $$;
SELECT modelo, criterio, sum(cantidad) AS asignados FROM resumen_sedes_modulos GROUP BY modelo, criterio ORDER BY modelo, criterio;
SELECT 'Contenido operativo conservado en ${nuevas.length} modelos' AS verificacion;
COMMIT;
SELECT * FROM (${controles}) controles WHERE sin_sede > 0;
-- Relaciones antiguas entre sedes diferentes: revisar antes de trasladar o
-- reutilizar recursos. El backend no expone esas referencias como propias.
SELECT * FROM (${conflictos}) conflictos WHERE registros > 0 ORDER BY modelo, relacion;
SELECT z.azn_nombre AS zona, e.stb_nombre AS sede, count(a.act_id) AS activos
 FROM activos_zonas z JOIN establecimientos e ON e.stb_id=z.sede_establecimiento_id
 LEFT JOIN activos_fijos a ON a.act_zona_id=z.azn_id GROUP BY z.azn_nombre,e.stb_nombre ORDER BY z.azn_nombre;
`;
}
if (require.main === module) {
  const destino = path.join(__dirname, '..', '..', 'deploy', 'sedes', '04_sedes_todos_modulos.sql');
  fs.writeFileSync(destino, generarSql(), 'utf8');
  fs.writeFileSync(path.join(__dirname, '..', '..', 'deploy', 'sedes', 'cobertura-modelos.json'), JSON.stringify(modelos.map(m => ({
    modelo: m.name, tabla: m.dbName || m.name, alcance: globales[m.name] ? 'catalogo_compartido' :
      ['ActivoCustodio','ActivoArea'].includes(m.name) ? 'sede_y_participacion_en_activos_locales' : 'sede_obligatoria',
    motivo: globales[m.name] || undefined,
  })), null, 2) + '\n');
  console.log('04_sedes_todos_modulos.sql; cobertura-modelos.json');
}
module.exports = { generarSql };
