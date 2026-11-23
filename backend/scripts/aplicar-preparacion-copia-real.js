/** Ejecuta la preparación verificada sólo en la copia identificada por el paquete. */
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),crypto=require('node:crypto');
const {spawnSync}=require('node:child_process');
const {createRequire}=require('node:module');
function validar(m,url,equipo){
 if(m.formato!==1||m.nodo!=='hospital'||m.equipo!=='mercury-systemproductname'||equipo!==m.equipo||!/^integra_revision_sedes_real_h_[a-z0-9_]+$/.test(m.base))throw new Error('Paquete o equipo de destino no permitido.');
 if(!['postgres:','postgresql:'].includes(url.protocol)||!['localhost','127.0.0.1','[::1]'].includes(url.hostname)||decodeURIComponent(url.pathname)!=='/integra')throw new Error('Se requiere el backend hospital con integra local.');
 const port=Number(url.port||5432);if(!Number.isSafeInteger(port)||port<1||port>65535)throw new Error('Puerto inválido.');
 return port;
}
function sqlAdmin(m,port,sql){
 const guardia=`DO $$ BEGIN IF current_database() <> '${m.base}' THEN RAISE EXCEPTION 'Destino no permitido'; END IF; END $$;\n`;
 const r=spawnSync('sudo',['-n','-u','postgres','psql','-h','/var/run/postgresql','-p',String(port),'-X','-qAt','-d',m.base,'--set','ON_ERROR_STOP=1','--set','VERBOSITY=sqlstate'],
  {input:guardia+sql,encoding:'utf8',windowsHide:true,timeout:600000,maxBuffer:1024*1024});
 if(r.error||r.status!==0)throw new Error('Preparación cancelada. Revisar permisos o estructura de la copia; no se imprimen filas ni credenciales.');
 return r.stdout.trim();
}
function describirError(e){
 if(e.code==='ENOENT'&&typeof e.path==='string')return 'Falta el archivo requerido: '+e.path+'. No generar otra clave ni recrear la copia; localizar el archivo original.';
 if(e.code==='EACCES'&&typeof e.path==='string')return 'No se puede leer el archivo requerido: '+e.path+'. Revisar su propietario y permisos.';
 return e.code?'No se completó el paso ('+e.code+'). Revisar la copia; no cambiar la base integra.':e.message;
}
async function main(){
 if(process.platform!=='linux'||os.hostname()!=='mercury-systemproductname')throw new Error('Este paquete se ejecuta sólo en Mercury Linux.');
 const req=createRequire(path.join(process.cwd(),'package.json'));
 if(req('./package.json').name!=='integra-backend')throw new Error('Ejecutar desde backend de INTEGRA.');
 req('dotenv').config({path:path.join(process.cwd(),'.env')});
 const m=JSON.parse(fs.readFileSync(path.join(__dirname,'destino.json'),'utf8')),url=new URL(process.env.DATABASE_URL),port=validar(m,url,os.hostname());
 const leer=nombre=>{const contenido=fs.readFileSync(path.join(__dirname,nombre));if(crypto.createHash('sha256').update(contenido).digest('hex')!==m.archivos[nombre])throw new Error('Archivo del paquete alterado: '+nombre);return contenido.toString('utf8');};
 const simular=leer('alinear-sedes-simular.sql'),aplicar=leer('alinear-sedes-aplicar.sql');
 for(const nombre of ['decisiones.json','corregir-tipos-documento-conciliacion.js','exportar-conciliacion-identidades.js'])leer(nombre);
 const clave=fs.readFileSync(path.join(os.homedir(),'integra-conciliacion','clave-conciliacion.bin'));
 const plan=JSON.parse(leer('decisiones.json'));
 const {validarPlan,ejecutar}=require('./corregir-tipos-documento-conciliacion');validarPlan(plan,clave);
 const filas=JSON.parse(sqlAdmin(m,port,"BEGIN TRANSACTION READ ONLY; SELECT json_build_object('personas',(SELECT count(*) FROM personas),'empleados',(SELECT count(*) FROM rrhh_empleados),'contratos',(SELECT count(*) FROM rrhh_contratos)); COMMIT;"));
 if(Object.keys(m.filas).some(k=>m.filas[k]!==filas[k]))throw new Error('Cambió el contenido de la copia: detener y revisar.');
 const {PrismaClient}=req('@prisma/client');url.pathname='/'+m.base;
 const p=new PrismaClient({datasources:{db:{url:url.toString()}}});
 try{
  await ejecutar(p,plan,clave,{aplicar:false});
  sqlAdmin(m,port,"SET integra.preparacion_hospital='confirmada';\n"+simular);
  console.log(JSON.stringify({fase:'simulacion_verificada',base:m.base}));
  const salida=sqlAdmin(m,port,"SET integra.preparacion_hospital='confirmada';\n"+aplicar);
  const linea=salida.split(/\r?\n/).reverse().find(l=>l.includes('catalogo_alineado'));
  if(!linea)throw new Error('Falta resumen de alineación; revisar copia antes de repetir.');
  console.log(linea);
  console.log(JSON.stringify({fase:'documentos_preparados',base:m.base,...await ejecutar(p,plan,clave,{aplicar:true}),baseOriginalModificada:false}));
 }finally{await p.$disconnect();}
}
if(require.main===module)main().catch(e=>{console.error(describirError(e));process.exitCode=1;});
module.exports={validar,describirError};
