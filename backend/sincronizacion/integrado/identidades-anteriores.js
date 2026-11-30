#!/usr/bin/env node
'use strict';
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const { createRequire } = require('node:module');
const { spawnSync } = require('node:child_process');
const MODELOS = ['Persona', 'PersonalEmpleado', 'ContratoPersonal'];
const COLUMNAS = { Persona: 'per_id', PersonalEmpleado: 'pem_id', ContratoPersonal: 'cpe_id', Establecimiento: 'stb_id' };
const ordenar = v => Array.isArray(v) ? v.map(ordenar) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, ordenar(v[k])])) : v;
const canon = v => JSON.stringify(ordenar(v));
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const firmar = (k, v) => crypto.createHmac('sha256', k).update(canon(v)).digest('hex');
const texto = v => v == null ? null : String(v).normalize('NFKC').trim().toUpperCase();
const fecha = v => v == null ? null : (v instanceof Date ? v.toISOString() : String(v)).slice(0, 10);
const fallo = codigo => { const e = Error(codigo); e.codigo = codigo; throw e; };
function identidad(modelo, r, empleados) {
  if (!r) return null;
  if (modelo === 'Persona') {
    const doc = texto(r.numeroDocumento), matricula = texto(r.matricula);
    if (!doc && !matricula) return null;
    return { tipo: doc ? 'DOCUMENTO' : 'MATRICULA', tipoDocumento: doc ? texto(r.tipoDocumento) : null,
      documento: doc, complemento: doc ? texto(r.complemento) : null, matricula: doc ? null : matricula,
      nombres: texto(r.nombres), primerApellido: texto(r.primerApellido), segundoApellido: texto(r.segundoApellido),
      nacimiento: fecha(r.fechaNacimiento), sexo: texto(r.sexo) };
  }
  if (modelo === 'PersonalEmpleado') return texto(r.ci) ? { ci: texto(r.ci), nombres: texto(r.nombres), apellidos: texto(r.apellidos) } : null;
  const empleado = empleados.get(r.empleadoId);
  return empleado && texto(empleado.ci) && texto(r.numero) && r.fechaInicio
    ? { ciEmpleado: texto(empleado.ci), numero: texto(r.numero), inicio: fecha(r.fechaInicio) } : null;
}
function verificarFirma(doc, clave, etapa) {
  if (doc?.cuerpo?.formato !== 1 || doc.cuerpo.etapa !== etapa || doc.cuerpo.huellaClave !== sha(clave)
    || !/^[a-f0-9]{64}$/.test(doc.firma || '')) fallo('DOCUMENTO_O_CLAVE_INVALIDOS');
  if (!crypto.timingSafeEqual(Buffer.from(doc.firma, 'hex'), Buffer.from(firmar(clave, doc.cuerpo), 'hex'))) fallo('FIRMA_INVALIDA');
}
function comprobar(original, confirmado, datos, nodo, clave) {
  if (!['principal', 'hospital'].includes(nodo)) fallo('NODO_INVALIDO');
  verificarFirma(original, clave, 'REQUIERE_VERIFICACION_EN_MERCURY');
  verificarFirma(confirmado, clave, 'VERIFICADO_EN_MERCURY');
  if (confirmado.cuerpo.huellaPlanOriginal !== sha(canon(original))) fallo('CONFIRMACION_DE_OTRO_PLAN');
  if (!Array.isArray(original.cuerpo.identidades) || !Array.isArray(confirmado.cuerpo.identidades)) fallo('PLAN_INCOMPLETO');
  const propuestas = new Map(original.cuerpo.identidades.map(c => [c.modelo + ':' + c.idHospital, c]));
  const indices = Object.fromEntries(MODELOS.map(m => [m, new Map(datos[m].map(r => [r.id, r]))]));
  const empleados = indices.PersonalEmpleado, vistos = new Set(), locales = new Set(), mapas = [];
  for (const c of confirmado.cuerpo.identidades) {
    if (!MODELOS.includes(c.modelo) || !Number.isSafeInteger(c.idHospital) || c.idHospital < 1
      || !Number.isSafeInteger(c.idPrincipal) || c.idPrincipal < 1
      || !/^[a-f0-9]{64}$/.test(c.principalEsperado || '') || !Array.isArray(c.hospitalEsperados)
      || !c.hospitalEsperados.length || c.hospitalEsperados.some(h => !/^[a-f0-9]{64}$/.test(h))) fallo('MAPA_INVALIDO');
    if (c.modelo === 'Persona' && [109, 111].includes(c.idHospital)) fallo('IDENTIDAD_DECLARADA_DISTINTA');
    const k = c.modelo + ':' + c.idHospital, l = c.modelo + ':' + c.idPrincipal;
    if (vistos.has(k) || locales.has(l)) fallo('MAPA_AMBIGUO'); vistos.add(k); locales.add(l);
    if (canon(propuestas.get(k)) !== canon(c)) fallo('MAPA_AJENO_A_PROPUESTA');
    const local = nodo === 'principal' ? c.idPrincipal : c.idHospital;
    const fila = indices[c.modelo].get(local), i = identidad(c.modelo, fila, empleados);
    if (!i) fallo('IDENTIDAD_ACTUAL_AUSENTE');
    const huella = firmar(clave, { modelo: c.modelo, identidad: i });
    if (nodo === 'principal' ? c.principalEsperado !== huella : !c.hospitalEsperados.includes(huella)) fallo('IDENTIDAD_CAMBIO_TRAS_CONFIRMACION');
    const columna = COLUMNAS[c.modelo];
    mapas.push({ origen: nodo === 'principal' ? 'hospital' : 'principal', modelo: c.modelo,
      claveOrigen: { [columna]: nodo === 'principal' ? c.idHospital : c.idPrincipal }, claveLocal: { [columna]: local },
      guardaLocal: huella, guardasRemotas: nodo === 'principal' ? c.hospitalEsperados : [c.principalEsperado] });
  }
  // Un contrato debe pertenecer al empleado confirmado, no sólo tener su mismo CI.
  const empleadosConfirmados = new Map(confirmado.cuerpo.identidades.filter(c => c.modelo === 'PersonalEmpleado')
    .map(c => [nodo === 'principal' ? c.idPrincipal : c.idHospital, c]));
  for (const c of confirmado.cuerpo.identidades.filter(c => c.modelo === 'ContratoPersonal')) {
    const fila = indices.ContratoPersonal.get(nodo === 'principal' ? c.idPrincipal : c.idHospital);
    if (!empleadosConfirmados.has(fila.empleadoId)) fallo('EMPLEADO_DEL_CONTRATO_SIN_MAPA');
  }
  return mapas;
}
const q = s => '"' + s.replace(/"/g, '""') + '"';
function sqlPreparar(rol, nodo) {
  if (!['principal', 'hospital'].includes(nodo)) fallo('NODO_INVALIDO');
  return `BEGIN;
SET LOCAL lock_timeout='3s';
DO $$ BEGIN IF current_database()<>'integra' OR NOT EXISTS(SELECT 1 FROM integra_sync_runtime.configuracion WHERE id=1 AND nodo='${nodo}')
THEN RAISE EXCEPTION 'Destino inesperado'; END IF; END $$;
CREATE TABLE IF NOT EXISTS integra_sync_runtime.identidades_operativas_v1 (
 origen text NOT NULL CHECK(origen IN ('principal','hospital')),modelo text NOT NULL,
 clave_origen jsonb NOT NULL,clave_local jsonb NOT NULL,guarda_local text NOT NULL,guardas_remotas jsonb NOT NULL,
 plan_sha text NOT NULL,creado_en timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(origen,modelo,clave_origen),UNIQUE(origen,modelo,clave_local));
REVOKE ALL ON integra_sync_runtime.identidades_operativas_v1 FROM PUBLIC;
GRANT SELECT,INSERT ON integra_sync_runtime.identidades_operativas_v1 TO ${q(rol)};
COMMIT;`;
}
async function leerActual(tx) {
  return { Persona: await tx.persona.findMany({ select: { id: true, tipoDocumento: true, numeroDocumento: true,
    complemento: true, matricula: true, nombres: true, primerApellido: true, segundoApellido: true, fechaNacimiento: true, sexo: true } }),
  PersonalEmpleado: await tx.personalEmpleado.findMany({ select: { id: true, ci: true, nombres: true, apellidos: true } }),
  ContratoPersonal: await tx.contratoPersonal.findMany({ select: { id: true, empleadoId: true, numero: true, fechaInicio: true } }) };
}
async function main() {
  const [nodo, modo, ...extra] = process.argv.slice(2);
  const equipos = { principal: 'hyperium-hpelitedesk800g2twr', hospital: 'mercury-systemproductname' };
  if (os.hostname() !== equipos[nodo] || process.platform !== 'linux') fallo('EQUIPO_O_NODO_INVALIDO');
  if (!['--simular', '--instalar'].includes(modo) || extra.length) fallo('USO_NODO_SIMULAR_O_INSTALAR');
  const home = os.homedir(), leer = p => JSON.parse(fs.readFileSync(p, 'utf8'));
  const confirmado = leer(path.join(home, 'integra-conciliacion/identidades-confirmadas-mercury-v1.json'));
  const original = leer(path.join(home, nodo === 'principal'
    ? 'integra-union-real-20261120204048_2a5bc1/plan-identidades-operativas-v1.json' : 'integra-conciliacion/plan-identidades-operativas-v1.json'));
  const clave = fs.readFileSync(path.join(home, 'integra-conciliacion/clave-conciliacion.bin'));
  if (clave.length < 32 || clave.length > 1024) fallo('CLAVE_INVALIDA');
  verificarFirma(original, clave, 'REQUIERE_VERIFICACION_EN_MERCURY'); verificarFirma(confirmado, clave, 'VERIFICADO_EN_MERCURY');
  const req = createRequire(path.join(process.cwd(), 'package.json'));
  if (req('./package.json').name !== 'integra-backend') fallo('EJECUTAR_DESDE_BACKEND');
  req('dotenv').config({ path: path.join(process.cwd(), '.env') });
  const url = new URL(process.env.DATABASE_URL);
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    || decodeURIComponent(url.pathname) !== '/integra') fallo('SE_REQUIERE_INTEGRA_LOCAL');
  const instalar = modo === '--instalar';
  // H usa un rol sin CREATE en el esquema privado. Preparar sólo la tabla de
  // mapas como administrador; no ampliar sus permisos sobre tablas de negocio.
  if (instalar) {
    const r = spawnSync('sudo', ['-n', '-u', 'postgres', 'psql', '-h', '/var/run/postgresql', '-p', url.port || '5432',
      '-d', 'integra', '-X', '-q', '--set', 'ON_ERROR_STOP=1', '--set', 'VERBOSITY=sqlstate'],
    { input: sqlPreparar(decodeURIComponent(url.username), nodo), encoding: 'utf8', timeout: 30000 });
    if (r.error || r.status !== 0) fallo('NO_SE_PREPARO_TABLA_RENOVAR_SUDO_O_REVISAR');
  }
  const { PrismaClient } = req('@prisma/client'), p = new PrismaClient();
  try {
    const resultado = await p.$transaction(async tx => {
      if (!instalar) await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
      else {
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout='3s'");
        await tx.$executeRawUnsafe('LOCK TABLE public.establecimientos,public.personas,public.rrhh_contratos,public.rrhh_empleados IN SHARE MODE');
      }
      const [cfg] = await tx.$queryRawUnsafe('SELECT nodo,hospital_sede_local FROM integra_sync_runtime.configuracion WHERE id=1');
      const local = nodo === 'principal' ? 18 : 16;
      if (cfg?.nodo !== nodo || cfg.hospital_sede_local !== local) fallo('CONFIGURACION_LOCAL_DISTINTA');
      const [sede] = await tx.$queryRawUnsafe('SELECT stb_nombre FROM public.establecimientos WHERE stb_id=$1', local);
      if (sede?.stb_nombre !== 'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.') fallo('HOSPITAL_LOCAL_NO_COINCIDE');
      const mapas = comprobar(original, confirmado, await leerActual(tx), nodo, clave);
      const cantidadNegocio = mapas.length;
      mapas.push({ origen: nodo === 'principal' ? 'hospital' : 'principal', modelo: 'Establecimiento',
        claveOrigen: { stb_id: nodo === 'principal' ? 16 : 18 }, claveLocal: { stb_id: local },
        guardaLocal: firmar(clave, { modelo: 'Establecimiento', nombre: sede.stb_nombre }),
        guardasRemotas: [firmar(clave, { modelo: 'Establecimiento', nombre: sede.stb_nombre })] });
      let nuevos = 0, existentes = 0;
      if (instalar) for (const m of mapas) {
        const [anterior] = await tx.$queryRawUnsafe(`SELECT clave_local,guarda_local,guardas_remotas FROM integra_sync_runtime.identidades_operativas_v1
          WHERE origen=$1 AND modelo=$2 AND clave_origen=$3::jsonb`, m.origen, m.modelo, canon(m.claveOrigen));
        if (anterior) {
          if (canon(anterior.clave_local) !== canon(m.claveLocal) || anterior.guarda_local !== m.guardaLocal
            || canon(anterior.guardas_remotas) !== canon(m.guardasRemotas)) fallo('MAPA_EXISTENTE_DISTINTO_NO_SOBRESCRITO');
          existentes++;
        } else {
          await tx.$executeRawUnsafe(`INSERT INTO integra_sync_runtime.identidades_operativas_v1
            (origen,modelo,clave_origen,clave_local,guarda_local,guardas_remotas,plan_sha)
            VALUES ($1,$2,$3::jsonb,$4::jsonb,$5,$6::jsonb,$7)`, m.origen, m.modelo,
          canon(m.claveOrigen), canon(m.claveLocal), m.guardaLocal, canon(m.guardasRemotas), sha(canon(confirmado)));
          nuevos++;
        }
      }
      return { nodo, modo, mapasNegocioVerificados: cantidadNegocio, mapaSedeVerificado: 1,
        mapasInstalados: nuevos, mapasYaExistentes: existentes, filasDeNegocioModificadas: 0, sincronizacionGeneralHabilitada: false };
    }, { isolationLevel: 'Serializable', timeout: 90000 });
    console.log(JSON.stringify(resultado, null, 2));
  } finally { await p.$disconnect(); }
}
if (require.main === module) main().catch(e => { console.error(JSON.stringify({ completado: false, codigo: e.codigo || e.code || 'INSTALACION_NO_COMPLETADA',
  ...(e.code === 'ENOENT' && typeof e.path === 'string' ? { archivoFaltante: e.path } : {}), filasDeNegocioModificadas: 0 })); process.exitCode = 1; });
module.exports = { comprobar, identidad, canon, firmar, sha, sqlPreparar };
