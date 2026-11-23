/** Lectura local de identidades para conciliación; no importa ni modifica filas. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { createRequire } = require('module');

function normalizar(v) {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (typeof v === 'bigint') return v.toString();
  if (typeof v === 'object') {
    if (typeof v.toFixed === 'function') return v.toString();
    if (Array.isArray(v)) return v.map(normalizar);
    return Object.fromEntries(Object.keys(v).sort().map(k => [k, normalizar(v[k])]));
  }
  return v;
}
function sello(clave, contexto, valor) {
  return crypto.createHmac('sha256', clave).update(JSON.stringify([contexto,normalizar(valor)])).digest('hex');
}
const texto = v => String(v ?? '').trim().toUpperCase();
function documento(p) {
  const tipo = ({ CE: 'CIE', CN: 'CERT_NAC', CERTIFICADO_NACIMIENTO: 'CERT_NAC', PASAPORTE: 'PAS' })[texto(p.tipoDocumento)] || texto(p.tipoDocumento);
  return texto(p.numeroDocumento) ? [tipo,texto(p.numeroDocumento),texto(p.complemento)] : null;
}

function protegerFilas(datos, clave, etiqueta, meta = {}) {
  if (!Buffer.isBuffer(clave) || clave.length !== 32) throw new Error('La clave de conciliación debe tener 32 bytes.');
  const empleados = new Map(datos.PersonalEmpleado.map(e => [e.id,e]));
  const modelos = {};
  for (const modelo of ['Persona','PersonalEmpleado','ContratoPersonal']) {
    modelos[modelo] = datos[modelo].map(fila => {
      const identidades = {};
      const agregar = (tipo,valor) => { if (valor !== null && valor !== undefined && valor !== '') identidades[tipo] = sello(clave,'identidad:'+tipo,valor); };
      if (modelo === 'Persona') {
        agregar('documento',documento(fila));
        agregar('matricula',texto(fila.matricula) || null);
      } else if (modelo === 'PersonalEmpleado') {
        agregar('ciEmpleado',texto(fila.ci) || null);
        agregar('codigoEmpleado',texto(fila.codigo) || null);
        agregar('origenEmpleado',fila.idOrigen);
      } else {
        const ci = texto(empleados.get(fila.empleadoId)?.ci);
        // Una coincidencia de esta clave es candidata, nunca una orden de fusión.
        agregar('contrato',ci && fila.numero ? [ci,texto(fila.numero),texto(fila.tipo),normalizar(fila.fechaInicio)] : null);
      }
      const campos = {};
      for (const [campo,valor] of Object.entries(fila)) {
        if (campo === 'id') continue;
        campos[campo] = sello(clave,modelo+':'+campo,valor);
      }
      const referencias = {};
      if (modelo === 'ContratoPersonal') {
        const ci = texto(empleados.get(fila.empleadoId)?.ci);
        referencias.empleadoPorCi = ci ? sello(clave,'identidad:ciEmpleado',ci) : null;
      }
      return { id: fila.id, identidades, campos, referencias };
    });
  }
  return { formato: 1, tipo: 'identidades_para_conciliacion', etiqueta,
    keyId: crypto.createHash('sha256').update(clave).digest('hex'),
    generadoEn: new Date().toISOString(), equipoEjecutor: require('os').hostname(),
    ...meta, soloLectura: true, autorizaFusion: false, modelos,
    limites: ['Huellas HMAC, no valores de documentos ni nombres en claro. Conservar el informe como interno.',
      'Los IDs son referencias locales; una coincidencia de documento requiere revisar duplicados y otros campos.',
      'Las diferencias de fechas y referencias no demuestran por sí solas una edición clínica.',
      'Este informe no aplica cambios, no elige ganadores y no activa sincronización.'] };
}

async function exportar(prisma, clave, etiqueta) {
  return prisma.$transaction(async tx => {
    await tx.$executeRawUnsafe('SET TRANSACTION READ ONLY');
    await tx.$executeRawUnsafe("SET LOCAL statement_timeout='30s'");
    const [servidor] = await tx.$queryRawUnsafe("SELECT current_database()::text AS base,current_setting('transaction_read_only')::text AS soloLecturaPostgres");
    const datos = { Persona: await tx.persona.findMany({ orderBy: { id: 'asc' } }),
      PersonalEmpleado: await tx.personalEmpleado.findMany({ orderBy: { id: 'asc' } }),
      ContratoPersonal: await tx.contratoPersonal.findMany({ orderBy: { id: 'asc' } }) };
    return protegerFilas(datos,clave,etiqueta,{ servidor });
  }, { isolationLevel: 'RepeatableRead', timeout: 120000 });
}

async function main(args = process.argv.slice(2)) {
  if (args.length !== 3 || !['principal','hospital'].includes(args[0])) throw new Error('Desde backend: node /ruta/exportar-conciliacion-identidades.js principal|hospital /ruta/clave.bin /ruta/informe_nuevo.json');
  const backend = process.cwd();
  const pkg = JSON.parse(fs.readFileSync(path.join(backend,'package.json'),'utf8'));
  if (pkg.name !== 'integra-backend') throw new Error('Ejecutar desde la carpeta backend de INTEGRA.');
  const requerir = createRequire(path.join(backend,'package.json'));
  requerir('dotenv').config({ path: path.join(backend,'.env') });
  const clave = fs.readFileSync(args[1]);
  if (clave.length !== 32) throw new Error('Clave de conciliación inválida.');
  const { PrismaClient } = requerir('@prisma/client');
  const prisma = new PrismaClient();
  try {
    const informe = await exportar(prisma,clave,args[0]);
    fs.writeFileSync(args[2],JSON.stringify(informe,null,2)+'\n',{ flag:'wx',mode:0o600 });
    console.log(JSON.stringify({ soloLectura:true,equipo:informe.equipoEjecutor,base:informe.servidor.base,
      filas:Object.fromEntries(Object.entries(informe.modelos).map(([m,f])=>[m,f.length])),autorizaFusion:false }));
  } finally { await prisma.$disconnect(); }
}
if (require.main === module) main().catch(e => {
  console.error(e.code ? (e.code === 'EEXIST' ? 'El informe ya existe; elegir otro nombre.' : 'No se completó la lectura ('+e.code+').') : e.message);
  process.exitCode=1;
});
module.exports = { documento, protegerFilas, exportar, sello };
