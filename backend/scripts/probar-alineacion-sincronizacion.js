/** Integración real, sólo en copias independientes de revisión. */
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { spawnSync } = require('child_process');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });
const { validarDestino } = require('./preparar-hospital-sincronizacion');
const { generarSql, NOMBRE_HOSPITAL, NOMBRE_NACIONAL } = require('./lib/alinear-sedes-sincronizacion');
const catalogo = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../deploy/sincronizacion/principal-sedes.json'), 'utf8'));
const base = process.argv[2];
const bin = process.argv[3] || (process.platform === 'win32' ? 'C:/Program Files/PostgreSQL/18/bin' : '/usr/bin');
const url = new URL(process.env.DATABASE_URL);
validarDestino({ base, copia: true }, url);
url.pathname = '/' + base;
const { PrismaClient, Prisma } = require('@prisma/client');
const p = new PrismaClient({ datasources: { db: { url: url.toString() } } });
const globales = require('../config/catalogos-globales-sede.json').modelos;
const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
  PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: base,
  PGOPTIONS: '-c integra.preparacion_hospital=confirmada' };
const ejecutar = sql => spawnSync(path.join(bin, process.platform === 'win32' ? 'psql.exe' : 'psql'),
  ['-X', '-q', '-A', '-t', '--set', 'ON_ERROR_STOP=1'], { input: sql, env, encoding: 'utf8', windowsHide: true, maxBuffer: 10 * 1024 * 1024 });
const q = s => '"' + s.replace(/"/g, '""') + '"';
let limiteAudit;

async function huellas() {
  const resultado = {};
  for (const m of Prisma.dmmf.datamodel.models) {
    if (globales[m.name] || m.name === 'FarmadocSucursal') continue;
    const tabla = q(m.dbName || m.name);
    const propias = ['Persona', 'PadronLegado'].includes(m.name) ? 'establecimientoId' : 'sedeId';
    const fisica = n => { const f = m.fields.find(f => f.name === n); return f.dbName || f.name; };
    const sede = fisica(propias);
    let normalizado = `(to_jsonb(t)-'${sede}')`;
    // Normalizar por nombre institucional las referencias reales, conservando
    // el resto de los datos. No ignorar médico, cama, empresa ni otras relaciones.
    const referencias = m.fields.filter(f => f.kind === 'object' && f.type === 'Establecimiento')
      .flatMap(f => f.relationFromFields || []).filter(n => n !== propias);
    for (const campo of new Set(referencias)) {
      const c = fisica(campo);
      normalizado = `(${normalizado}-'${c}' || jsonb_build_object('${c}',(SELECT stb_nombre FROM establecimientos e WHERE e.stb_id=t.${q(c)})))`;
    }
    const filtro = m.name === 'AuditoriaAfiliacion' ? ` WHERE t.ada_id <= ${Number(limiteAudit)}` : '';
    const [h] = await p.$queryRawUnsafe(`SELECT count(*)::text cantidad,
      COALESCE(sum(hashtextextended(${normalizado}::text,0)::numeric),0)::text huella FROM ${tabla} t${filtro}`);
    resultado[m.name] = h;
  }
  return resultado;
}

async function main() {
  try {
    // Preparar solamente la copia de prueba; nunca la base original.
    assert.equal(ejecutar(generarSql(catalogo, { aplicar: true })).status, 0, 'Preparación inicial de copia');
    const hospital = await p.establecimiento.findFirstOrThrow({ where: { nombre: NOMBRE_HOSPITAL } });
    const nacional = await p.establecimiento.findFirstOrThrow({ where: { nombre: NOMBRE_NACIONAL } });
    assert.equal(hospital.id, 18); assert.equal(nacional.id, 16);
    // Reproducir la colisión real: el hospital local usa 16 y Nacional usa 18.
    const invertido = { ...catalogo, sedes: catalogo.sedes.map(s => ({ ...s, id: s.id === 16 ? 18 : s.id === 18 ? 16 : s.id })) };
    assert.equal(ejecutar(generarSql(invertido, { aplicar: true })).status, 0, 'Crear escenario de IDs invertidos');
    const persona = await p.persona.create({ data: { tipoDocumento: 'CERT_NAC', numeroDocumento: 'SYNC-PRUEBA-' + require('crypto').randomUUID(),
      nombres: 'PRUEBA', primerApellido: 'SINCRONIZACION', sexo: 'M', fechaNacimiento: new Date('2025-01-01') } });
    limiteAudit = (await p.auditoriaAfiliacion.aggregate({ _max: { id: true } }))._max.id || 0;
    const antes = await huellas();
    const guardas = () => p.$queryRawUnsafe("SELECT tgname,tgenabled FROM pg_trigger WHERE tgrelid='bitacora_almacen'::regclass AND NOT tgisinternal ORDER BY tgname");
    const guardasAntes = await guardas();
    const idsAntes = await p.establecimiento.findMany({ select: { id: true, nombre: true }, orderBy: { id: 'asc' } });
    assert.equal(ejecutar(generarSql(catalogo)).status, 0, 'Simulación debe funcionar');
    assert.deepEqual(await huellas(), antes);
    assert.deepEqual(await p.establecimiento.findMany({ select: { id: true, nombre: true }, orderBy: { id: 'asc' } }), idsAntes);
    assert.equal((await p.persona.findUniqueOrThrow({ where: { id: persona.id } })).establecimientoId, null);
    assert.notEqual(ejecutar(generarSql(catalogo, { aplicar: true, falloPrueba: true })).status, 0);
    assert.deepEqual(await huellas(), antes, 'Fallo forzado debe revertir datos');
    assert.deepEqual(await guardas(), guardasAntes, 'Fallo restaura las guardas de la bitácora');
    assert.deepEqual(await p.establecimiento.findMany({ select: { id: true, nombre: true }, orderBy: { id: 'asc' } }), idsAntes);
    // Una referencia que no propaga el cambio de PK debe impedir toda preparación.
    await p.$executeRawUnsafe('CREATE TABLE sync_prueba_fk_no_cascade (sede integer REFERENCES establecimientos(stb_id) ON UPDATE RESTRICT)');
    try {
      assert.notEqual(ejecutar(generarSql(catalogo, { aplicar: true })).status, 0);
      assert.deepEqual(await huellas(), antes);
    } finally { await p.$executeRawUnsafe('DROP TABLE sync_prueba_fk_no_cascade'); }
    // Reproducir un trigger local inesperado: la cascada no puede modificar
    // otros campos de un consultorio sin que la preparación lo detecte.
    assert(await p.consultorio.count({ where: { sedeId: { in: [16,18] } } }), 'Se requiere consultorio afectado por la permutación');
    await p.$executeRawUnsafe("CREATE FUNCTION sync_prueba_alterar_contenido() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.cns_nombre := NEW.cns_nombre || ' [ERROR_PRUEBA]'; RETURN NEW; END $$");
    await p.$executeRawUnsafe('CREATE TRIGGER sync_prueba_contenido BEFORE UPDATE OF sede_establecimiento_id ON consultorios FOR EACH ROW EXECUTE FUNCTION sync_prueba_alterar_contenido()');
    try {
      assert.notEqual(ejecutar(generarSql(catalogo, { aplicar: true })).status, 0, 'Un trigger que cambia contenido debe cancelar la operación');
      assert.deepEqual(await huellas(), antes);
      assert.deepEqual(await guardas(), guardasAntes);
    } finally {
      await p.$executeRawUnsafe('DROP TRIGGER sync_prueba_contenido ON consultorios');
      await p.$executeRawUnsafe('DROP FUNCTION sync_prueba_alterar_contenido()');
    }
    const aplicar = ejecutar(generarSql(catalogo, { aplicar: true }));
    assert.equal(aplicar.status, 0, 'Aplicación debe funcionar');
    assert.deepEqual(await huellas(), antes, 'Conservar datos y destinos semánticos de todas las referencias');
    assert.deepEqual(await guardas(), guardasAntes, 'Las guardas siguen activas después de aplicar');
    assert.equal((await p.establecimiento.findFirstOrThrow({ where: { nombre: NOMBRE_HOSPITAL } })).id, 18);
    assert.equal((await p.establecimiento.findFirstOrThrow({ where: { nombre: NOMBRE_NACIONAL } })).id, 16);
    assert.equal((await p.persona.findUniqueOrThrow({ where: { id: persona.id } })).establecimientoId, 16);
    assert.equal(await p.establecimiento.count({ where: { estado: 'activo' } }), 1);
    const repetir = ejecutar(generarSql(catalogo, { aplicar: true }));
    assert.equal(repetir.status, 0);
    assert(repetir.stdout.includes('"idsReasignados": 0'), 'Repetición no debe volver a permutar');
    assert.deepEqual(await huellas(), antes);
    console.log(JSON.stringify({ basePrueba: base, modelosConservados: Object.keys(antes).length,
      hospitalId: 18, nacionalId: 16, simulacion: 'revertida', falloForzado: 'revertido',
      referenciaSinCascade: 'rechazada', cambioInesperadoDeContenido: 'rechazado_y_revertido',
      repeticion: 'sin_cambios_de_id', sincronizacionActiva: false }, null, 2));
  } finally { await p.$disconnect(); }
}
main().catch(e => { console.error(e.code === 'ERR_ASSERTION' ? e.message : (e.code || 'Fallo de integración; revisar la copia')); process.exitCode = 1; });
