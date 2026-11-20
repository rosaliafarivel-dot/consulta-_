// Exporta public a una copia temporal, prepara sellos demo y verifica otra restauración.
// La base de origen se usa exclusivamente para lecturas y pg_dump.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const bcrypt = require('bcrypt');
const u = require('./demo-base-util.cjs');
require('dotenv').config({path:path.join(u.root,'backend/.env')});
const url = process.env.DATABASE_URL, origen = new URL(url);
assert(['localhost','127.0.0.1'].includes(origen.hostname) && origen.pathname === '/integra', 'La exportación requiere la base local integra.');
const temporal = 'integra_demo_export_' + crypto.randomBytes(6).toString('hex');
const validacion = 'integra_demo_validacion_' + crypto.randomBytes(6).toString('hex');
const dir = path.join(u.root,'.local/demo-compartida'); fs.mkdirSync(dir,{recursive:true});
const archivo = path.join(u.root,'backend/prisma/backup_integra.sql');
const datosDir = path.join(u.root,'backend/demo'); fs.mkdirSync(datosDir,{recursive:true});
const control = u.conectar(url,'postgres');
let copia, creada=false, validacionCreada=false;
function ordenado(v) { return Array.isArray(v)?v.map(ordenado):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordenado(v[k])])):v; }
async function credenciales(p) {
  const actuales = JSON.parse(fs.readFileSync(path.join(u.root,'integra/src/assets/data/usuarios.json'),'utf8')).usuarios;
  const previosPath = path.join(u.root,'backend/demo/accesos-demo.json');
  const previos = fs.existsSync(previosPath) ? JSON.parse(fs.readFileSync(previosPath,'utf8')) : { integra: [], portal: [] };
  const qaPath = path.join(u.root,'.local/empresa-qa/accesos.json');
  const qa = fs.existsSync(qaPath) ? JSON.parse(fs.readFileSync(qaPath,'utf8')) : null;
  const tresPath = path.join(u.root,'.local/demo-empresas/accesos.json');
  const tres = fs.existsSync(tresPath) ? JSON.parse(fs.readFileSync(tresPath,'utf8')) : null;
  const candidatos = new Map(actuales.map(a=>[a.srs_usuario,a.srs_contrasena]));
  for(const c of previos.integra || []) if(c.contrasena) candidatos.set(c.usuario,c.contrasena);
  if(qa) for(const c of [qa.afiliaciones,qa.cotizaciones]) if(c) candidatos.set(c.usuario,c.password);
  const integra=[];
  for(const a of await p.usuario.findMany({include:{rol:true},orderBy:{id:'asc'}})) {
    const clave=candidatos.get(a.usuario);
    const coincide=!!clave&&await bcrypt.compare(clave,a.passwordHash);
    integra.push({usuario:a.usuario,nombre:`${a.nombre} ${a.apellido}`,rol:a.rol.codigo,estado:a.estado,contrasena:coincide?clave:null});
  }
  const patronales = new Map((previos.portal || []).filter(a=>a.contrasena).map(a=>[a.numeroPatronal,a.contrasena]));
  if(qa?.portal) patronales.set(qa.portal.patronal,qa.portal.password);
  if(tres) for(const a of Object.values(tres)) if(a?.patronal) patronales.set(a.patronal,a.password);
  const portal=[];
  for(const a of await p.accesoPortal.findMany({include:{empresa:true},orderBy:{empresaId:'asc'}})) {
    const opciones = [...new Set(['12345678', patronales.get(a.numeroPatronal)].filter(Boolean))];
    let claveValidada = null;
    for(const cand of opciones) {
      if(await bcrypt.compare(cand, a.passwordHash)) { claveValidada = cand; break; }
    }
    portal.push({empresa:a.empresa.razonSocial,nit:a.empresa.nit,numeroPatronal:a.numeroPatronal,activo:a.activo,debeCambiarPassword:a.debeCambiarPassword,
      contrasena:claveValidada,...(!claveValidada?{observacion:'La contraseña actual no está disponible en texto; se conserva su hash sin restablecerla.'}:{})});
  }
  assert(integra.every(a=>a.contrasena),'Hay usuarios institucionales sin contraseña demo validada.');
  assert(portal.filter(a=>a.contrasena).length>=4,'Deben estar verificadas las cuentas demo conocidas.');
  return {version:1,uso:'Credenciales compartidas exclusivamente para la base de demostracion del repositorio.',integra,portal};
}
async function main() {
  const dump=path.join(dir,'origen.dump');
  u.ejecutarPg('pg_dump',['--format=custom','--schema=public','--no-owner','--no-acl','--file',dump],url,'integra');
  await control.$executeRawUnsafe(`CREATE DATABASE "${temporal}"`); creada=true;
  u.ejecutarPg('pg_restore',['--clean','--if-exists','--no-owner','--no-acl','--exit-on-error',dump],url,temporal);
  copia=u.conectar(url,temporal);
  const accesos=await credenciales(copia), recibos=await copia.reciboGestion.findMany();
  const servicio=require('../src/modules/gestion-planillas/recibos');
  // Comprueba el sello de origen antes de preparar una copia con clave pública demo.
  for(const r of recibos) servicio.verificarSello(r);
  const clave=require('../demo/configuracion-demo.json').claveSelladoRecibos;
  const contenidos=[];
  for(const r of recibos){
    const sello=crypto.createHmac('sha256',clave).update('INTEGRA:RECIBO:v1\n'+JSON.stringify(ordenado(r.datos))).digest('hex');
    contenidos.push({id:r.id,sello,contenido:await servicio.documento(r.datos,sello),complementaria:r.complementaria?await servicio.documento(r.datos,sello,true):null});
  }
  await copia.$transaction(async tx=>{
    const [r]=await tx.$queryRaw`SELECT current_database() AS nombre`;
    assert.equal(r.nombre,temporal);assert(/^integra_demo_export_[a-f0-9]{12}$/.test(r.nombre));
    // Sólo esta copia efímera: actualizar los sellos y sus PDF sin tocar originales ni importes.
    await tx.$executeRawUnsafe("SET LOCAL session_replication_role = 'replica'");
    for(const r of contenidos) await tx.reciboGestion.update({where:{id:r.id},data:{sello:r.sello,contenido:r.contenido,complementaria:r.complementaria}});
  },{timeout:60000});
  const tablas=await u.contarTablas(copia);
  const expedientes=await copia.declaracionGestion.findMany({select:{codigo:true,periodo:true,estado:true,total:true,empresa:{select:{razonSocial:true}}},orderBy:{codigo:'asc'}});
  u.ejecutarPg('pg_dump',['--format=plain','--schema=public','--no-owner','--no-acl','--no-comments','--file',archivo],url,temporal);
  let sql=fs.readFileSync(archivo,'utf8').replace(/\r\n/g,'\n').replace(/^CREATE SCHEMA public;$/gm,'CREATE SCHEMA IF NOT EXISTS public;');
  for(const secreto of [process.env.JWT_SECRET,decodeURIComponent(origen.password),process.env.RECIBO_SELLADO_CLAVE,process.env.OPENAI_API_KEY,process.env.DEEPSEEK_API_KEY].filter(s=>s&&s.length>=12)) assert(!sql.includes(secreto),'Se detectó una clave privada del entorno en el respaldo.');
  assert(!/eyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}/.test(sql),'El respaldo contiene un token de sesión.');
  fs.writeFileSync(archivo,sql);
  const manifiesto={version:1,tipo:'BASE_COMPARTIDA_DE_DESARROLLO',exportadaEn:new Date().toISOString(),archivo:'backend/prisma/backup_integra.sql',
    sha256:crypto.createHash('sha256').update(sql).digest('hex'),bytes:Buffer.byteLength(sql),tablas,recibosPreparadosParaDemo:recibos.length,
    nota:'Importes, usuarios, hashes de acceso y expedientes conservados. Sellos y PDF de recibos preparados únicamente en una copia con la clave pública demo; origen intacto.',
    expedientes:expedientes.map(d=>({...d,total:d.total.toFixed(2)}))};
  fs.writeFileSync(path.join(datosDir,'accesos-demo.json'),JSON.stringify(accesos,null,2)+'\n');
  fs.writeFileSync(path.join(datosDir,'base-compartida.manifest.json'),JSON.stringify(manifiesto,null,2)+'\n');
  await control.$executeRawUnsafe(`CREATE DATABASE "${validacion}"`);validacionCreada=true;
  u.ejecutarPg('psql',['-v','ON_ERROR_STOP=1','--single-transaction','-q','-f',archivo],url,validacion);
  const env=u.entornoDemo(url,validacion);
  const prueba=spawnSync(process.execPath,[path.join(__dirname,'verificar-demo-compartida.cjs')],{cwd:path.join(u.root,'integra'),env:{...process.env,...env},windowsHide:true,encoding:'utf8',maxBuffer:2*1024*1024});
  assert.equal(prueba.status,0,prueba.stderr||prueba.stdout);process.stdout.write(prueba.stdout);
  console.log(JSON.stringify({respaldo:manifiesto.archivo,bytes:manifiesto.bytes,tablas:Object.keys(tablas).length,usuarios:accesos.integra.length,accesosPatronales:accesos.portal.length,clavesPortalVerificadas:accesos.portal.filter(a=>a.contrasena).length,recibos:recibos.length}));
}
main().catch(e=>{console.error(e.stack||e.message);process.exitCode=1}).finally(async()=>{
  if(copia) await copia.$disconnect();
  for(const [nombre,existe] of [[validacion,validacionCreada],[temporal,creada]]) if(existe&&/^integra_demo_(export|validacion)_[a-f0-9]{12}$/.test(nombre)) await control.$executeRawUnsafe(`DROP DATABASE "${nombre}" WITH (FORCE)`);
  await control.$disconnect();await require('../src/config/prisma-client').$disconnect();
});
