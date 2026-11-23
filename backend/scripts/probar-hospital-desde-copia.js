const path=require('path'),fs=require('fs'),assert=require('assert/strict'),crypto=require('crypto');
const{spawnSync}=require('child_process');
require('dotenv').config({path:path.join(__dirname,'..','.env')});
const base=process.argv[2];if(!/^integra_revision_sedes_[a-z0-9_]+$/.test(base||''))throw new Error('Use una copia de revisión');
const url=new URL(process.env.DATABASE_URL);if(decodeURIComponent(url.pathname.slice(1))===base)throw new Error('No probar en origen');
url.pathname='/'+base;process.env.DATABASE_URL=url.toString();
const{PrismaClient,Prisma}=require('@prisma/client');const p=new PrismaClient();
const globales=require('../config/catalogos-globales-sede.json').modelos;
const{sinTransaccion}=require('./generar-sql-hospital-desde-copia');
const sql=fs.readFileSync(path.resolve(__dirname,'../../deploy/sedes/07_preparar_hospital_desde_copia.sql'),'utf8');
const exe=path.join(process.argv[3]||'C:/Program Files/PostgreSQL/18/bin',process.platform==='win32'?'psql.exe':'psql');
const entorno={...process.env,PGHOST:url.hostname,PGPORT:url.port||'5432',PGUSER:decodeURIComponent(url.username),PGPASSWORD:decodeURIComponent(url.password),PGDATABASE:base};
const ejecutar=texto=>spawnSync(exe,['-X','--set','ON_ERROR_STOP=1'],{input:texto,env:entorno,encoding:'utf8',windowsHide:true,maxBuffer:10*1024*1024});
const q=s=>'"'+s.replace(/"/g,'""')+'"';
let limiteAudit=null;
async function huellas(){
 const resultado={};
 for(const m of Prisma.dmmf.datamodel.models){
  if(globales[m.name]||m.name==='FarmadocSucursal')continue;
  const campo=['Persona','PadronLegado'].includes(m.name)?(['Persona'].includes(m.name)?'per_establecimiento_id':'pld_establecimiento_id'):'sede_establecimiento_id';
  const[h]=await p.$queryRawUnsafe(`SELECT count(*)::text cantidad,COALESCE(sum(hashtextextended((to_jsonb(t)-'${campo}')::text,0)::numeric),0)::text huella FROM ${q(m.dbName||m.name)} t${m.name==='AuditoriaAfiliacion'&&limiteAudit!==null?' WHERE t.ada_id <= '+limiteAudit:''}`);
  resultado[m.name]=h;
 }return resultado;
}
async function main(){
 let conRegional,sinRegional,activo;try{
  assert.equal((sql.match(/^BEGIN;$/gm)||[]).length,1);assert.equal((sql.match(/^COMMIT;$/gm)||[]).length,1);
  assert.throws(()=>sinTransaccion('BEGIN;\nCOMMIT;\nCOMMIT;','prueba'));
  const hospital=await p.establecimiento.findFirst({where:{nombre:'Hospital de segundo nivel de Obrajes - Caja de Salud de Caminos y R.A.'}});
  assert(hospital,'Se requiere una copia con catálogo institucional');
  const categoria=await p.activoCategoria.findFirst(),zona=await p.activoZona.findFirst({where:{sedeId:hospital.id}});
  assert(zona,'Se requiere zona hospitalaria');
  const marca=crypto.randomUUID();
  const persona=doc=>({tipoDocumento:'CI',numeroDocumento:doc,nombres:'PRUEBA',primerApellido:'HOSPITAL',fechaNacimiento:new Date('1990-01-01'),sexo:'M'});
  conRegional=await p.persona.create({data:{...persona('PRUEBA-'+marca),afiliaciones:{create:{enteGestor:'CNS',condicion:'RENTISTA',fechaInicio:new Date('2026-01-01'),regional:'Tarija'}}}});
  sinRegional=await p.persona.create({data:persona('SINSEDE-'+marca)});
  activo=await p.activoFijo.create({data:{codigo:'PRUEBA-HOSP-'+marca,nombre:'PRUEBA HOSPITAL',categoriaId:categoria.id,zonaId:zona.id}});
  limiteAudit=(await p.auditoriaAfiliacion.aggregate({_max:{id:true}}))._max.id ?? 0;
  const antes=await huellas();const activasAntes=await p.establecimiento.count({where:{estado:'activo'}});
  const forzar=sql.replace(/^COMMIT;$/m,"DO $$ BEGIN RAISE EXCEPTION 'PRUEBA ROLLBACK'; END $$;\nCOMMIT;");
  let r=ejecutar(forzar);assert.notEqual(r.status,0,'El escenario de rollback debía fallar');
  assert.equal((await p.persona.findUnique({where:{id:conRegional.id}})).establecimientoId,null);
  assert.equal(await p.establecimiento.count({where:{estado:'activo'}}),activasAntes);
  r=ejecutar(sql);assert.equal(r.status,0,r.stderr);
  assert.deepEqual(await huellas(),antes,'El contenido de negocio debe conservarse');
  const activos=await p.establecimiento.findMany({where:{estado:'activo'}});assert.equal(activos.length,1);assert.equal(activos[0].id,hospital.id);
  assert.equal(await p.farmadocSucursal.count({where:{activo:true}}),1);
  const tarija=await p.establecimiento.findFirst({where:{nombre:{startsWith:'Regional Tarija -'}}});
  const nacional=await p.establecimiento.findFirst({where:{nombre:{startsWith:'Oficina Nacional -'}}});
  assert.equal((await p.persona.findUnique({where:{id:conRegional.id}})).establecimientoId,tarija.id);
  assert.equal((await p.persona.findUnique({where:{id:sinRegional.id}})).establecimientoId,nacional.id);
  assert.equal((await p.activoFijo.findUnique({where:{id:activo.id}})).sedeId,hospital.id);
  const[config]=await p.$queryRawUnsafe('SELECT perfil,habilitado FROM integra_configuracion_servidor WHERE id=1');assert.equal(config.perfil,'sucursal');assert.equal(config.habilitado,false);
  r=ejecutar(sql);assert.equal(r.status,0,r.stderr);assert.deepEqual(await huellas(),antes);
  console.log(JSON.stringify({basePrueba:base,modelosConContenidoConservado:Object.keys(antes).length,hospitalesActivos:activos.length,sucursalFarmaciaActiva:1,clasificacion:'Tarija permanece Tarija; sin señal a Oficina Nacional; activo por zona al hospital',transaccion:'Fallo forzado revierte clasificación y catálogo; repetición sin duplicar',principal:'Deshabilitado en la configuración de la copia',borrados:'Ninguno'},null,2));
 }finally{
  const ids=[conRegional?.id,sinRegional?.id].filter(Boolean);
  if(ids.length)await p.auditoriaAfiliacion.deleteMany({where:{entidadId:{in:ids},entidad:{in:['persona','personas']}}});
  if(activo)await p.activoFijo.delete({where:{id:activo.id}});
  for(const persona of [conRegional,sinRegional].filter(Boolean)){await p.afiliacion.deleteMany({where:{personaId:persona.id}});await p.persona.delete({where:{id:persona.id}});}
  await p.$disconnect();
 }
}
main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.stack:e.code||e.message);process.exitCode=1;});
