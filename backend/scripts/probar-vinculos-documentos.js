const path=require('path'), fs=require('fs'), assert=require('assert/strict');
require('dotenv').config({path:path.join(__dirname,'..','.env')});
const base=process.argv[2];
if(!/^integra_revision_sedes_[a-z0-9_]+$/.test(base||''))throw new Error('Use una copia de revisión');
const url=new URL(process.env.DATABASE_URL);if(decodeURIComponent(url.pathname.slice(1))===base)throw new Error('No probar en origen');
url.pathname='/'+base;process.env.DATABASE_URL=url.toString();
const express=require('express'),request=require('supertest'),jwt=require('jsonwebtoken');
const p=require('../src/config/prisma-client'),app=express();
app.use(express.json(),require('../src/middleware/contexto-solicitud').contextoSolicitud);
for(const nombre of ['personas','relaciones-familiares'])app.use('/api/'+nombre,require('../src/modules/'+nombre+'/'+nombre+'.routes'));
app.use(require('../src/middleware/error-handler').errorHandler);
const reparar=fs.readFileSync(path.join(__dirname,'../../deploy/sedes/05_reparar_secuencias_registros.sql'),'utf8').match(/DO \$repair\$[\s\S]*?END \$repair\$;/)[0];
async function main(){
  const personas=[],relaciones=[],documentos=[];let indice=0;
  try{
    const admin=await p.usuario.findFirst({where:{rol:{codigo:'admin'}}});
    const sede=await p.establecimiento.findFirst({where:{estado:'activo'}});
    const token=jwt.sign({sub:admin.id,rolId:admin.rolId,rolCodigo:'admin',establecimientoId:sede.id},process.env.JWT_SECRET);
    const api=(metodo,ruta)=>request(app)[metodo]('/api/'+ruta).set('Authorization','Bearer '+token);
    const alta=async(tipo,titular=false)=>{
      const numero=String(Date.now())+String(++indice);
      const datos={tipoDocumento:tipo,numeroDocumento:numero,nombres:'PRUEBA',primerApellido:'VINCULOS',segundoApellido:'DOCUMENTOS',sexo:'F',fechaNacimiento:`2020-01-${String(indice).padStart(2,'0')}`};
      if(tipo==='CI')datos.lugarExpedicion='LP';
      if(titular)datos.afiliacionInicial={enteGestor:'CNS',condicion:'RENTISTA',fechaInicio:'2026-01-01'};
      const r=await api('post','personas').send(datos);assert.equal(r.status,201,JSON.stringify(r.body));personas.push(r.body.data.id);return r.body.data;
    };
    const titularCE=await alta('CE',true),titularCN=await alta('CN',true),benefCN=await alta('CERT_NAC'),benefCE=await alta('CIE'),benefCI=await alta('CI');
    assert.equal(titularCE.tipoDocumento,'CIE');assert.equal(titularCN.tipoDocumento,'CERT_NAC');
    for(const[persona,tipo]of[[titularCE,'CE'],[titularCN,'CERTIFICADO_NACIMIENTO'],[benefCN,'CN'],[benefCE,'CE']]){
      const r=await api('get','personas/verificar-derechos?tipoDocumento='+tipo+'&numeroDocumento='+persona.numeroDocumento);
      assert.equal(r.status,200,JSON.stringify(r.body));assert.equal(r.body.data.paciente.id,persona.id);
    }
    await p.persona.update({where:{id:benefCE.id},data:{tipoDocumento:'CE'}});
    const legado=await api('get','personas/verificar-derechos?tipoDocumento=CIE&numeroDocumento='+benefCE.numeroDocumento);
    assert.equal(legado.body.data.paciente.id,benefCE.id);assert.equal(legado.body.data.paciente.tipoDocumento,'CIE');
    const vinculo=async(t,b)=>{
      const r=await api('post','relaciones-familiares').send({titularPersonaId:t.id,beneficiarioPersonaId:b.id,parentesco:'HIJO',fechaInicio:'2026-11-18'});
      assert.equal(r.status,201,JSON.stringify(r.body));relaciones.push(r.body.data.id);return r.body.data;
    };
    const r1=await vinculo(titularCE,benefCN),r2=await vinculo(titularCN,benefCE);
    for(const[r,tipo]of[[r1,'CN'],[r2,'CE']]){
      const resultado=await api('post','relaciones-familiares/'+r.id+'/acreditar').send({tipoDocumento:tipo,numeroDocumento:'123456'});
      assert.equal(resultado.status,200,JSON.stringify(resultado.body));documentos.push(resultado.body.data.documentoRespaldoId);
      assert.equal(resultado.body.data.estado,'VALIDADA');
      assert.equal(resultado.body.data.documentoRespaldo.tipoDocumento,tipo==='CN'?'CERTIFICADO_NACIMIENTO':'CIE');
    }
    const noTitular=await api('post','relaciones-familiares').send({titularPersonaId:benefCE.id,beneficiarioPersonaId:benefCI.id,parentesco:'HIJO',fechaInicio:'2026-11-18'});
    assert.equal(noTitular.status,409);assert.equal(noTitular.body.error.code,'titular_sin_afiliacion');
    const filtrado=await api('get','personas?rol=TITULAR&paraVinculo=true&q='+titularCE.numeroDocumento);
    assert.equal(filtrado.body.data.total,1);
    const excluido=await api('get','personas?rol=TITULAR&paraVinculo=true&q='+benefCI.numeroDocumento);
    assert.equal(excluido.body.data.total,0);
    const fechaInvalida=await api('post','personas').send({nombres:'PRUEBA',primerApellido:'VINCULOS',sexo:'M',fechaNacimiento:'2026-02-30',tipoDocumento:'CN',numeroDocumento:'991234567'});
    assert.equal(fechaInvalida.status,400);assert.equal(fechaInvalida.body.error.code,'fecha_nacimiento_invalida');
    const [antesPersonas,antesVinculos]=await Promise.all([p.persona.count(),p.relacionFamiliar.count()]);
    let max=(await p.auditoriaAfiliacion.aggregate({_max:{id:true}}))._max.id;
    await p.$executeRawUnsafe(`SELECT setval('auditoria_afiliacion_ada_id_seq', ${max-1}, true)`);
    const errorAlta=await api('post','personas').send({nombres:'PRUEBA',primerApellido:'TRANSACCION',sexo:'M',fechaNacimiento:'2020-02-01',tipoDocumento:'CE',numeroDocumento:String(Date.now())});
    assert.equal(errorAlta.status,409,JSON.stringify(errorAlta.body));assert.equal(errorAlta.body.error.code,'secuencia_desactualizada');assert.equal(await p.persona.count(),antesPersonas);
    await p.$executeRawUnsafe(reparar);
    max=(await p.auditoriaAfiliacion.aggregate({_max:{id:true}}))._max.id;
    await p.$executeRawUnsafe(`SELECT setval('auditoria_afiliacion_ada_id_seq', ${max-1}, true)`);
    const falloVinculo=await api('post','relaciones-familiares').send({titularPersonaId:titularCE.id,beneficiarioPersonaId:benefCI.id,parentesco:'HIJO',fechaInicio:'2026-11-18'});
    assert.equal(falloVinculo.status,409,JSON.stringify(falloVinculo.body));assert.equal(falloVinculo.body.error.code,'secuencia_desactualizada');assert.equal(await p.relacionFamiliar.count(),antesVinculos);
    await p.$executeRawUnsafe(reparar);await vinculo(titularCE,benefCI);
    console.log(JSON.stringify({registro:'CE/CIE y CN/CERT_NAC sin expedición forzada; alias históricos localizables',vinculos:'Titular CE→beneficiario CN; titular CN→beneficiario CE; titular CE→beneficiario CI',acreditacion:'CN y CE reconocidos',vigencia:'Titular activo elegible; persona sin afiliación rechazada',errores:'Fecha inválida:400; contador de auditoría atrasado:409 explícito; ninguna alta parcial',produccion:'No accedida ni modificada'},null,2));
  }finally{
    if(relaciones.length)await p.relacionFamiliar.deleteMany({where:{id:{in:relaciones}}});
    if(personas.length){await p.auditoriaAfiliacion.deleteMany({where:{OR:[{entidad:'persona',entidadId:{in:personas}},{entidad:'relacion_familiar',entidadId:{in:relaciones}}]}});}
    if(documentos.length)await p.documentoRespaldo.deleteMany({where:{id:{in:documentos}}});
    if(personas.length){await p.afiliacion.deleteMany({where:{personaId:{in:personas}}});await p.persona.deleteMany({where:{id:{in:personas}}});}
    await p.$disconnect();
  }
}
main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.stack:e.code||e.message);process.exitCode=1;});
