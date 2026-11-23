/** Integración sobre fixtures de una copia independiente; nunca la base origen. */
const fs=require('fs'),path=require('path'),crypto=require('crypto'),assert=require('assert/strict');
require('dotenv').config({path:path.resolve(__dirname,'../.env')});
const{sello}=require('./exportar-conciliacion-identidades');
const{IDENTIDAD,validarDestino,ejecutar}=require('./corregir-tipos-documento-conciliacion');
const base=process.argv[2],u=new URL(process.env.DATABASE_URL);validarDestino(base,u);u.pathname='/'+base;
const{PrismaClient}=require('@prisma/client'),p=new PrismaClient({datasources:{db:{url:u.toString()}}});
async function main(){
 const clave=crypto.randomBytes(32),filas=[];let duplicada;
 try{
  for(const tipo of ['CIE','CIE','CERT_NAC'])filas.push(await p.persona.create({data:{tipoDocumento:tipo,numeroDocumento:'PRUEBA-CONC-'+crypto.randomUUID(),
   nombres:'PRUEBA',primerApellido:'CONCILIACION',fechaNacimiento:new Date('1990-01-01'),sexo:'M',lugarExpedicion:'LP',estadoIdentidad:'VALIDADO'}}));
  const ids=filas.map(f=>f.id),leer=()=>p.persona.findMany({where:{id:{in:ids}},orderBy:{id:'asc'}});
  const auditorias=()=>p.auditoriaAfiliacion.count({where:{entidad:'persona',entidadId:{in:ids}}});
  for(const f of filas)await p.validacionIdentidad.create({data:{personaId:f.id,fuente:'PRUEBA_LOCAL',resultado:'VALIDO',estadoResultante:'VALIDADO'}});
  const historial=await p.validacionIdentidad.findMany({where:{personaId:{in:ids}},orderBy:{id:'asc'}});
  const plan={formato:1,tipo:'decisiones_identidades',keyId:crypto.createHash('sha256').update(clave).digest('hex'),mantenerDistintos:[],
   correcciones:filas.map(f=>({idHospital:f.id,valor:'CI',origenElegido:'principal',tipoDocumentoPrincipal:sello(clave,'Persona:tipoDocumento','CI'),
    tipoDocumentoHospital:sello(clave,'Persona:tipoDocumento',f.tipoDocumento),identidadEsperada:Object.fromEntries(IDENTIDAD.map(c=>[c,sello(clave,'Persona:'+c,f[c])]))}))};
  const antes=await leer();
  assert.equal((await ejecutar(p,plan,clave)).aplicado,false);
  assert.deepEqual(await leer(),antes);assert.equal(await auditorias(),0);
  await p.$executeRawUnsafe(`CREATE FUNCTION prueba_fallo_auditoria_conciliacion() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.ada_usuario='conciliacion-servidores' AND NEW.ada_entidad_id=${ids[2]} THEN RAISE EXCEPTION 'FALLO_PRUEBA'; END IF; RETURN NEW; END $$`);
  await p.$executeRawUnsafe('CREATE TRIGGER prueba_conciliacion_audit BEFORE INSERT ON auditoria_afiliacion FOR EACH ROW EXECUTE FUNCTION prueba_fallo_auditoria_conciliacion()');
  try{
   await assert.rejects(ejecutar(p,plan,clave,{aplicar:true}));assert.deepEqual(await leer(),antes);assert.equal(await auditorias(),0);
  }finally{await p.$executeRawUnsafe('DROP TRIGGER prueba_conciliacion_audit ON auditoria_afiliacion');await p.$executeRawUnsafe('DROP FUNCTION prueba_fallo_auditoria_conciliacion()');}
  const f=filas[2];duplicada=await p.persona.create({data:{tipoDocumento:'CI',numeroDocumento:f.numeroDocumento,nombres:'OTRA',primerApellido:'PRUEBA',fechaNacimiento:new Date('1990-01-01'),sexo:'M',lugarExpedicion:'LP'}});
  await assert.rejects(ejecutar(p,plan,clave,{aplicar:true}),/duplicado/);assert.deepEqual(await leer(),antes);assert.equal(await auditorias(),0);
  await p.persona.delete({where:{id:duplicada.id}});duplicada=null;
  const r=await ejecutar(p,plan,clave,{aplicar:true});assert.equal(r.aplicado,true);
  const despues=await leer();assert(despues.every(f=>f.tipoDocumento==='CI'&&f.estadoIdentidad==='PENDIENTE'));
  assert.equal(await auditorias(),6);
  assert.deepEqual(await p.validacionIdentidad.findMany({where:{personaId:{in:ids}},orderBy:{id:'asc'}}),historial);
  assert((await ejecutar(p,plan,clave,{aplicar:true})).acciones.every(a=>a.estado==='ya_tiene_CI'));
  assert.equal(await auditorias(),6);assert.deepEqual(await leer(),despues);
  console.log(JSON.stringify({basePrueba:base,simulacion:'revertida',falloAuditoria:'revierte_las_tres',duplicado:'revierte_las_tres',
   correcciones:3,auditorias:6,historialValidacion:'conservado',repeticion:'sin_cambios',original:'sin_modificaciones'},null,2));
 }finally{
  const ids=filas.map(f=>f.id);if(duplicada)await p.persona.delete({where:{id:duplicada.id}});
  if(ids.length){await p.validacionIdentidad.deleteMany({where:{personaId:{in:ids}}});await p.auditoriaAfiliacion.deleteMany({where:{entidad:'persona',entidadId:{in:ids}}});await p.persona.deleteMany({where:{id:{in:ids}}});}
  await p.$disconnect();
 }
}
main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.message:e.code||'Fallo en copia de pruebas');process.exitCode=1;});
