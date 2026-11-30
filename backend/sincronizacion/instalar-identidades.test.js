const { comprobar, identidad, canon, firmar, sha, sqlPreparar } = require('./instalar-identidades-confirmadas');
const clave = Buffer.alloc(32, 7);
function fixture() {
  const persona = { id: 1, tipoDocumento: 'CI', numeroDocumento: 'DOC-PRUEBA', complemento: null,
    nombres: 'PRUEBA', primerApellido: 'UNO', segundoApellido: null, fechaNacimiento: '2000-01-01', sexo: 'F' };
  const empleado = { id: 7, ci: 'CI-PRUEBA', nombres: 'NOMBRE', apellidos: 'APELLIDO' };
  const contrato = { id: 12, empleadoId: 7, numero: 'CON-PRUEBA', fechaInicio: '2026-01-01' };
  const principal = { Persona: [persona], PersonalEmpleado: [empleado], ContratoPersonal: [contrato] };
  const hospital = { Persona: [{ ...persona, id: 66 }], PersonalEmpleado: [{ ...empleado, id: 30 }], ContratoPersonal: [{ ...contrato, id: 40, empleadoId: 30 }] };
  const pe = new Map([[7, empleado]]), he = new Map([[30, hospital.PersonalEmpleado[0]]]);
  const identidades = ['Persona', 'PersonalEmpleado', 'ContratoPersonal'].map(modelo => ({ modelo,
    idPrincipal: principal[modelo][0].id, idHospital: hospital[modelo][0].id,
    principalEsperado: firmar(clave, { modelo, identidad: identidad(modelo, principal[modelo][0], pe) }),
    hospitalEsperados: [firmar(clave, { modelo, identidad: identidad(modelo, hospital[modelo][0], he) })] }));
  const original = { cuerpo: { formato: 1, etapa: 'REQUIERE_VERIFICACION_EN_MERCURY', huellaClave: sha(clave), identidades } };
  original.firma = firmar(clave, original.cuerpo);
  const confirmado = { cuerpo: { formato: 1, etapa: 'VERIFICADO_EN_MERCURY', huellaClave: sha(clave), huellaPlanOriginal: sha(canon(original)), identidades } };
  confirmado.firma = firmar(clave, confirmado.cuerpo);
  return { original, confirmado, principal, hospital };
}
test('instala correspondencias inversas usando columnas físicas sin reutilizar IDs', () => {
  const d = fixture();
  expect(comprobar(d.original, d.confirmado, d.principal, 'principal', clave)[0]).toMatchObject({
    origen: 'hospital', modelo: 'Persona', claveOrigen: { per_id: 66 }, claveLocal: { per_id: 1 } });
  expect(comprobar(d.original, d.confirmado, d.hospital, 'hospital', clave)[0]).toMatchObject({
    origen: 'principal', modelo: 'Persona', claveOrigen: { per_id: 1 }, claveLocal: { per_id: 66 } });
});
test('un cambio desde la confirmación bloquea la instalación completa', () => {
  const d = fixture(); d.principal.Persona[0].numeroDocumento = 'DIFERENTE';
  expect(() => comprobar(d.original, d.confirmado, d.principal, 'principal', clave)).toThrow('IDENTIDAD_CAMBIO_TRAS_CONFIRMACION');
});
test('rechaza alteración del archivo confirmado', () => {
  const d = fixture(); d.confirmado.firma = '0'.repeat(64);
  expect(() => comprobar(d.original, d.confirmado, d.principal, 'principal', clave)).toThrow('FIRMA_INVALIDA');
});
test('rechaza confirmación de otra propuesta aun con firma válida', () => {
  const d = fixture(); d.confirmado.cuerpo.huellaPlanOriginal = '0'.repeat(64); d.confirmado.firma = firmar(clave, d.confirmado.cuerpo);
  expect(() => comprobar(d.original, d.confirmado, d.principal, 'principal', clave)).toThrow('CONFIRMACION_DE_OTRO_PLAN');
});
test('no mezcla un contrato con un empleado no confirmado aunque compartan CI', () => {
  const d = fixture(); d.principal.PersonalEmpleado.push({ ...d.principal.PersonalEmpleado[0], id: 8 });
  d.principal.ContratoPersonal[0].empleadoId = 8;
  expect(() => comprobar(d.original, d.confirmado, d.principal, 'principal', clave)).toThrow('EMPLEADO_DEL_CONTRATO_SIN_MAPA');
});
test('perfiles sin nodo reconocido no pueden instalar', () => {
  const d = fixture();
  expect(() => comprobar(d.original, d.confirmado, d.principal, 'otro', clave)).toThrow('NODO_INVALIDO');
});
test('la preparación SQL no amplía permisos de negocio ni activa aplicación', () => {
  const sql = sqlPreparar('rol"prueba', 'hospital');
  expect(sql).toContain('REVOKE ALL ON integra_sync_runtime.identidades_operativas_v1 FROM PUBLIC');
  expect(sql).toContain('GRANT SELECT,INSERT ON integra_sync_runtime.identidades_operativas_v1 TO "rol""prueba"');
  expect(sql).not.toMatch(/UPDATE\s+integra_sync_runtime.configuracion|GRANT.*ON\s+public\./i);
});
const basePrueba = process.env.INTEGRA_SYNC_TEST_DATABASE;
(basePrueba ? test : test.skip)('PostgreSQL: tabla, permisos y mapa se preparan y revierten en una copia', () => {
  if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(basePrueba)) throw Error('SOLO_COPIA');
  require('dotenv').config();
  const fs = require('node:fs'), { spawnSync } = require('node:child_process');
  const url = new URL(process.env.DATABASE_URL);
  if (!['localhost','127.0.0.1','[::1]'].includes(url.hostname)) throw Error('SOLO_LOCAL');
  const psql = process.platform === 'win32' ? [18,17,16].map(v => `C:/Program Files/PostgreSQL/${v}/bin/psql.exe`).find(p => fs.existsSync(p)) : 'psql';
  if (!psql) throw Error('FALTA_PSQL_PARA_PRUEBA');
  const rol = decodeURIComponent(url.username), modelo = 'PRUEBA_' + require('node:crypto').randomBytes(10).toString('hex');
  const sql = sqlPreparar(rol, 'hospital').replace(/^BEGIN;\s*/, '').replace(/COMMIT;\s*$/, '')
    .replace("current_database()<>'integra'", `current_database()<>'${basePrueba}'`);
  const script = `BEGIN;
DO $$ BEGIN IF current_database()<>'${basePrueba}' THEN RAISE EXCEPTION 'SOLO COPIA'; END IF; END $$;
CREATE SCHEMA IF NOT EXISTS integra_sync_runtime;
CREATE TABLE IF NOT EXISTS integra_sync_runtime.configuracion(id smallint PRIMARY KEY,nodo text);
INSERT INTO integra_sync_runtime.configuracion(id,nodo) VALUES(1,'hospital') ON CONFLICT(id) DO UPDATE SET nodo='hospital';
${sql}
INSERT INTO integra_sync_runtime.identidades_operativas_v1
 (origen,modelo,clave_origen,clave_local,guarda_local,guardas_remotas,plan_sha)
 VALUES('principal','${modelo}','{"id":99}','{"id":100}','PRUEBA','["PRUEBA"]','PRUEBA');
SELECT count(*) FROM integra_sync_runtime.identidades_operativas_v1 WHERE modelo='${modelo}';
ROLLBACK;`;
  const r = spawnSync(psql, ['-X','-qAt','--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'], {
    input: script, encoding: 'utf8', timeout: 30000,
    env: { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432', PGDATABASE: basePrueba,
      PGUSER: rol, PGPASSWORD: decodeURIComponent(url.password) }
  });
  if (r.error || r.status !== 0) throw Error('SQL_DE_PRUEBA_NO_COMPLETADO_' + String(r.status));
  expect(r.stdout.trim().endsWith('1')).toBe(true);
});
