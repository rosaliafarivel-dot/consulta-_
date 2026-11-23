/** Primera fase: clasificar y alinear sedes en una copia o en el hospital Linux. */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { validarCatalogo, generarSql, NOMBRE_HOSPITAL } = require('./lib/alinear-sedes-sincronizacion');

function opciones(args) {
  const r = { base: null, copia: false, aplicar: false, verificarPrincipal: false, bin: null, diagnostico: null };
  const vistos = new Set();
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (vistos.has(a)) throw new Error('Opción repetida: ' + a);
    vistos.add(a);
    if (a === '--base' || a === '--bin' || a === '--diagnostico') {
      const v = args[++i];
      if (!v || v.startsWith('--')) throw new Error('Falta valor de ' + a);
      r[a.slice(2)] = v;
    } else if (a === '--copia') r.copia = true;
    else if (a === '--aplicar') r.aplicar = true;
    else if (a === '--simular') { /* predeterminado: transacción con ROLLBACK */ }
    else if (a === '--verificar-principal') r.verificarPrincipal = true;
    else throw new Error('Opción no reconocida: ' + a);
  }
  if (vistos.has('--simular') && r.aplicar) throw new Error('Elegir simular o aplicar, no ambos.');
  if (r.diagnostico && (r.aplicar || vistos.has('--simular'))) throw new Error('Diagnóstico es sólo lectura; no combinarlo con simular o aplicar.');
  if (r.verificarPrincipal && (r.base || r.copia || r.aplicar || r.diagnostico)) throw new Error('Verificar principal es sólo lectura, sin otras opciones.');
  return r;
}

function validarDestino(op, url, entorno = process.env, plataforma = process.platform) {
  const origen = decodeURIComponent(url.pathname.slice(1));
  if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Se requiere PostgreSQL.');
  if (op.verificarPrincipal) return origen;
  if (!op.base || !/^[a-zA-Z0-9_]+$/.test(op.base)) throw new Error('Indicar --base con el nombre exacto del destino.');
  if (op.copia) {
    if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(op.base) || op.base === origen) {
      throw new Error('La copia debe ser independiente del origen y usar el prefijo integra_revision_sedes_.');
    }
  } else {
    if (plataforma !== 'linux') throw new Error('Preparación institucional permitida sólo en Linux; Windows requiere --copia.');
    if (op.base !== origen || entorno.INTEGRA_PERFIL_SERVIDOR !== 'sucursal' || entorno.SERVIDOR_PRINCIPAL_HABILITADO !== '0') {
      throw new Error('El destino debe coincidir con .env, perfil sucursal y SERVIDOR_PRINCIPAL_HABILITADO=0.');
    }
  }
  return op.base;
}

async function main(args = process.argv.slice(2)) {
  if (args.includes('--help') || !args.length) {
    console.log('Sólo lectura en Hyperium: --verificar-principal\nHospital: --base integra [--simular | --aplicar]\nCopia: --base integra_revision_sedes_nombre --copia [--simular | --aplicar] [--bin directorio_postgresql]\nInforme de destino: --base nombre [--copia] --diagnostico archivo_nuevo.json\nPredeterminado: simular con ROLLBACK. Requiere backend detenido y respaldo para --aplicar. No activa sincronización.');
    return;
  }
  require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
  const op = opciones(args);
  const catalogo = validarCatalogo(JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../deploy/sincronizacion/principal-sedes.json'), 'utf8')));
  const url = new URL(process.env.DATABASE_URL);
  const base = validarDestino(op, url);
  url.pathname = '/' + base;
  const { PrismaClient } = require('@prisma/client');
  const prisma = new PrismaClient({ datasources: { db: { url: url.toString() } } });
  try {
    if (op.verificarPrincipal) {
      await prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
        const sedes = await tx.establecimiento.findMany({ select: { id: true, nombre: true, departamento: true } });
        if (catalogo.sedes.some(s => !sedes.some(t => t.id === s.id && t.nombre === s.nombre && t.departamento === s.departamento))) {
          throw new Error('El catálogo de Hyperium cambió: regenerar la correspondencia antes de continuar.');
        }
      });
      console.log(JSON.stringify({ verificacion: 'principal_coincide', sedes: catalogo.sedes.length, cambios: 0 }));
      return;
    }
    // En copias se permite partir de un catálogo completo. En el hospital real,
    // rechazar un principal aunque alguien haya copiado equivocadamente su .env.
    if (!op.copia) {
      const activas = await prisma.establecimiento.findMany({ where: { estado: 'activo' }, select: { nombre: true } });
      if (activas.length !== 1 || activas[0].nombre !== NOMBRE_HOSPITAL) throw new Error('El destino no es el catálogo exclusivo del hospital.');
      const tabla = await prisma.$queryRawUnsafe("SELECT to_regclass('public.integra_configuracion_servidor') IS NOT NULL AS existe");
      if (tabla[0].existe) {
        const config = await prisma.$queryRawUnsafe('SELECT perfil,habilitado FROM public.integra_configuracion_servidor WHERE id=1');
        if (config.some(c => c.perfil === 'principal' || c.habilitado)) throw new Error('La configuración SQL identifica un servidor principal: operación rechazada.');
      }
    }
    if (op.diagnostico) {
      const reporte = await require('./revisar-sincronizacion').revisar(prisma, op.copia ? 'hospital_copia_preparada' : 'hospital');
      fs.writeFileSync(op.diagnostico, JSON.stringify(reporte, (_, v) => typeof v === 'bigint' ? v.toString() : v, 2) + '\n', { flag: 'wx', mode: 0o600 });
      console.log('Diagnóstico del destino guardado; sólo lectura, sin habilitar sincronización.');
      return;
    }
  } finally { await prisma.$disconnect(); }
  const env = { ...process.env, PGHOST: url.hostname, PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username), PGPASSWORD: decodeURIComponent(url.password), PGDATABASE: base };
  if (url.searchParams.has('sslmode')) env.PGSSLMODE = url.searchParams.get('sslmode');
  // Rechazar opciones PG de la sesión: la única opción agregada es nuestra marca.
  env.PGOPTIONS = '-c integra.preparacion_hospital=confirmada';
  const exe = op.bin ? path.join(op.bin, process.platform === 'win32' ? 'psql.exe' : 'psql') : 'psql';
  const resultado = spawnSync(exe, ['-X', '-q', '-A', '-t', '--set', 'ON_ERROR_STOP=1', '--set', 'VERBOSITY=sqlstate'], {
    input: generarSql(catalogo, op), env, encoding: 'utf8', windowsHide: true,
    maxBuffer: 10 * 1024 * 1024, timeout: 600000,
  });
  if (resultado.error || resultado.status !== 0) {
    // stderr de PostgreSQL puede incluir filas clínicas: no imprimirlo al chat.
    const codigo = resultado.stderr?.match(/ERROR:\s+([A-Z0-9]{5})\b/)?.[1];
    throw new Error('Preparación cancelada' + (codigo ? ' (SQLSTATE ' + codigo + ')' : '') + '; no se confirmó la transacción. Revisar estructura, referencias y bloqueos en una copia.');
  }
  const resumen = resultado.stdout.trim().split(/\r?\n/).reverse().find(l => l.startsWith('{"fase"') || l.includes('"fase": "catalogo_alineado"'));
  if (!resumen) throw new Error('No se obtuvo resumen; verificar el destino antes de repetir.');
  console.log(resumen);
  if (!op.aplicar) console.log('Simulación revertida: no se confirmó ningún cambio de filas. nextval puede consumir números de secuencia.');
}

if (require.main === module) main().catch(e => { console.error(e.code ? 'No se completó la preparación (' + e.code + '). Revisar la conexión y estructura del destino.' :
  e.message.startsWith('Invalid') ? 'Revisar configuración local.' : e.message); process.exitCode = 1; });
module.exports = { opciones, validarDestino, main };
