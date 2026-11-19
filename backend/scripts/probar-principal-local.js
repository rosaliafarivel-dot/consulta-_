const path=require('path');
const assert=require('assert/strict');
const crypto=require('crypto');
const os=require('os');
require('dotenv').config({path:path.join(__dirname,'..','.env')});
const base=process.argv[2];
if(!/^integra_revision_sedes_[a-z0-9_]+$/.test(base||''))throw new Error('Indica una base de revisión.');
const url=new URL(process.env.DATABASE_URL);
if(decodeURIComponent(url.pathname.slice(1))===base)throw new Error('No probar sobre la base origen.');
url.pathname='/'+base;process.env.DATABASE_URL=url.toString();
delete process.env.SERVIDOR_PRINCIPAL_HABILITADO;delete process.env.INTEGRA_PERFIL_SERVIDOR;
process.env.SERVIDOR_PRINCIPAL_LOCAL='1';process.env.SERVIDOR_PRINCIPAL_EQUIPO=os.hostname();process.env.SERVIDOR_PRINCIPAL_BASE=base;
const express=require('express');const request=require('supertest');const bcrypt=require('bcrypt');
const {Prisma}=require('@prisma/client');const prisma=require('../src/config/prisma-client');
const {contextoSolicitud}=require('../src/middleware/contexto-solicitud');
const {authJwt}=require('../src/middleware/auth-jwt');
const {campoSede}=require('../src/middleware/sede-afiliacion');
const app=express();app.use(express.json(),contextoSolicitud);
for(const modulo of ['auth','establecimientos','activos','personas','farmadoc'])app.use('/api/'+modulo,require('../src/modules/'+modulo+'/'+modulo+'.routes'));
app.get('/api/prueba-conteos',authJwt,async(req,res,next)=>{try{
  const resultado={};for(const m of Prisma.dmmf.datamodel.models){if(campoSede(m.name))resultado[m.name]=await prisma[m.name[0].toLowerCase()+m.name.slice(1)].count();}res.json({data:resultado});
}catch(e){next(e);}});
app.use(require('../src/middleware/error-handler').errorHandler);

async function main(){
  const usuarios=[]; const zonasPrueba=[]; let activoPrueba;
  try{
    const roles=await prisma.rol.findMany();const admin=roles.find(r=>r.codigo==='admin');const normal=roles.find(r=>r.codigo!=='admin');
    const clave=crypto.randomBytes(20).toString('hex');const hash=await bcrypt.hash(clave,4);
    for(const rol of [admin,normal]){const codigo=crypto.randomUUID();usuarios.push(await prisma.usuario.create({data:{nombre:'Prueba',apellido:'Principal local',email:codigo+'@example.invalid',usuario:codigo,passwordHash:hash,rolId:rol.id}}));}
    const login=(u,sede)=>request(app).post('/api/auth/login').send({usuario:u.usuario,contrasena:clave,establecimientoId:sede});
    const lista=await request(app).get('/api/establecimientos?paraLogin=true');assert(lista.body.data.some(e=>e.stb_id===-1&&e.stb_nombre==='Servidor principal'));
    assert(!(await request(app).get('/api/establecimientos')).body.data.some(e=>e.stb_id===-1));
    const totalSedes=await prisma.establecimiento.count();
    const respuesta=await login(usuarios[0],-1);assert.equal(respuesta.status,200,JSON.stringify(respuesta.body));
    assert.equal(respuesta.body.data.soloLectura,false);assert.equal(respuesta.body.data.alcanceDatos,'global_local');
    const token=respuesta.body.data.token;
    const api=(metodo,ruta,t=token)=>request(app)[metodo]('/api/'+ruta).set('Authorization','Bearer '+t);
    assert.equal((await login(usuarios[1],-1)).status,403);
    const global=await api('get','activos');assert.equal(global.status,200,JSON.stringify(global.body));
    assert.equal(global.body.data.total,await prisma.activoFijo.count());
    const personas=await api('get','personas');assert.equal(personas.body.data.total,await prisma.persona.count());
    const conteos=await api('get','prueba-conteos');assert.equal(conteos.status,200,JSON.stringify(conteos.body));
    for(const [nombre,total]of Object.entries(conteos.body.data))assert.equal(total,await prisma[nombre[0].toLowerCase()+nombre.slice(1)].count(),'Falta vista global en '+nombre);
    const antes=await prisma.activoZona.count();
    const intento=await api('post','activos/zonas').send({nombre:'NO CREAR PRINCIPAL '+crypto.randomUUID()});
    assert.equal(intento.status,400);assert.equal(intento.body.error.code,'principal_seleccione_sede');assert.equal(await prisma.activoZona.count(),antes);
    const sc=await prisma.establecimiento.findFirst({where:{nombre:{startsWith:'Regional Santa Cruz -'},estado:'activo'}});
    const tokenSC=(await login(usuarios[0],sc.id)).body.data.token;
    const otraSede=await prisma.establecimiento.findFirst({where:{estado:'activo',id:{not:sc.id}}});
    const nueva=await api('post','activos/zonas').set('X-Integra-Sede-Operacion',String(sc.id)).send({nombre:'PRUEBA PRINCIPAL '+crypto.randomUUID(),sedeId:otraSede.id});
    assert.equal(nueva.status,201,JSON.stringify(nueva.body));zonasPrueba.push(nueva.body.data.id);
    assert.equal((await prisma.activoZona.findUnique({where:{id:nueva.body.data.id}})).sedeId,sc.id);
    const ruta='activos/zonas/'+nueva.body.data.id;
    const editar=await api('put',ruta).set('X-Integra-Sede-Operacion',String(sc.id)).send({nombre:'EDITADA PRINCIPAL '+crypto.randomUUID()});
    assert.equal(editar.status,200,JSON.stringify(editar.body));
    assert.equal((await prisma.activoZona.findUnique({where:{id:nueva.body.data.id}})).sedeId,sc.id);
    const equivocada=await api('put',ruta).set('X-Integra-Sede-Operacion',String(otraSede.id)).send({nombre:'NO GUARDAR'});
    assert.equal(equivocada.status,404,JSON.stringify(equivocada.body));
    for(const valor of ['-1','abc','0','999999999']) {
      const invalida=await api('put',ruta).set('X-Integra-Sede-Operacion',valor).send({nombre:'NO GUARDAR'});
      assert.equal(invalida.status,400,JSON.stringify(invalida.body));
    }
    const categoria=await prisma.activoCategoria.findFirst();
    const entrada={codigo:'TEST-PRINCIPAL-'+crypto.randomUUID(),nombre:'ACTIVO PRINCIPAL PRUEBA',categoriaId:categoria.id,zonaId:nueva.body.data.id,sedeId:otraSede.id};
    const altaActivo=await api('post','activos').set('X-Integra-Sede-Operacion',String(sc.id)).send(entrada);
    assert.equal(altaActivo.status,201,JSON.stringify(altaActivo.body));activoPrueba=altaActivo.body.data.activo.id;
    const cambioActivo=await api('put','activos/'+activoPrueba).set('X-Integra-Sede-Operacion',String(sc.id)).send({nombre:'ACTIVO EDITADO PRINCIPAL'});
    assert.equal(cambioActivo.status,200,JSON.stringify(cambioActivo.body));
    assert.equal((await prisma.activoFijo.findUnique({where:{id:activoPrueba}})).sedeId,sc.id);
    const zonaOtra=await prisma.activoZona.findFirst({where:{sedeId:otraSede.id}});
    if(zonaOtra){
      const referenciaAjena=await api('put','activos/'+activoPrueba).set('X-Integra-Sede-Operacion',String(sc.id)).send({zonaId:zonaOtra.id});
      assert.equal(referenciaAjena.status,404,JSON.stringify(referenciaAjena.body));
    }
    const tokenOtra=(await login(usuarios[0],otraSede.id)).body.data.token;
    assert.equal((await api('get','activos/'+activoPrueba,tokenSC)).status,200);
    assert.equal((await api('get','activos/'+activoPrueba,tokenOtra)).status,404);
    const nombreAntes=(await prisma.activoFijo.findUnique({where:{id:activoPrueba}})).nombre;
    const malaSede=await api('put','activos/'+activoPrueba).set('X-Integra-Sede-Operacion',String(otraSede.id)).send({nombre:'NO GUARDAR'});
    assert.equal(malaSede.status,404,JSON.stringify(malaSede.body));
    assert.equal((await prisma.activoFijo.findUnique({where:{id:activoPrueba}})).nombre,nombreAntes);
    const ajena=await prisma.activoZona.create({data:{nombre:'PRUEBA SEDE AJENA '+crypto.randomUUID(),sedeId:otraSede.id}});zonasPrueba.push(ajena.id);
    const forzada=await api('put','activos/zonas/'+ajena.id,tokenSC).set('X-Integra-Sede-Operacion',String(otraSede.id)).send({nombre:'NO GUARDAR'});
    assert.equal(forzada.status,404,JSON.stringify(forzada.body));
    const aunGlobal=await api('get','prueba-conteos').set('X-Integra-Sede-Operacion',String(sc.id));
    assert.equal(aunGlobal.status,200,JSON.stringify(aunGlobal.body));
    assert.equal(aunGlobal.body.data.ActivoZona,await prisma.activoZona.count({where:{sedeId:sc.id}}));
    const filtrado=await api('get','activos').set('X-Integra-Sede-Operacion',String(sc.id));
    assert.equal(filtrado.body.data.total,await prisma.activoFijo.count({where:{sedeId:sc.id}}));
    const personasFiltradas=await api('get','personas').set('X-Integra-Sede-Operacion',String(sc.id));
    assert.equal(personasFiltradas.body.data.total,await prisma.persona.count({where:{establecimientoId:sc.id}}));
    const detalleAjeno=await prisma.activoFijo.findFirst({where:{sedeId:{not:sc.id}}});
    assert.equal((await api('get','activos/'+detalleAjeno.id).set('X-Integra-Sede-Operacion',String(sc.id))).status,404);
    assert.equal((await api('get','activos').set('X-Integra-Sede-Operacion','-1')).status,400);
    const vuelveGlobal=await api('get','activos');
    assert.equal(vuelveGlobal.body.data.total,await prisma.activoFijo.count());
    const normalNoAmplia=await api('get','activos',tokenSC).set('X-Integra-Sede-Operacion',String(otraSede.id));
    assert.equal(normalNoAmplia.body.data.total,await prisma.activoFijo.count({where:{sedeId:sc.id}}));

    const local=await api('get','activos',tokenSC);assert.equal(local.body.data.total,await prisma.activoFijo.count({where:{sedeId:sc.id}}));
    const ajeno=await prisma.activoFijo.findFirst({where:{sedeId:{not:sc.id}}});assert.equal((await api('get','activos/'+ajeno.id,tokenSC)).status,404);
    process.env.SERVIDOR_PRINCIPAL_LOCAL='0';
    assert.equal((await api('get','activos')).status,401);
    assert.equal((await login(usuarios[0],-1)).status,403);
    assert(!(await request(app).get('/api/establecimientos?paraLogin=true')).body.data.some(e=>e.stb_id===-1));
    assert.equal((await api('get','activos',tokenSC)).status,200);
    process.env.SERVIDOR_PRINCIPAL_LOCAL='1';const nodeEnv=process.env.NODE_ENV;process.env.NODE_ENV='production';
    assert.equal((await api('get','activos')).status,401);
    process.env.SERVIDOR_PRINCIPAL_HABILITADO='1';process.env.INTEGRA_PERFIL_SERVIDOR='principal';
    const prod=await login(usuarios[0],-1);assert.equal(prod.status,200,JSON.stringify(prod.body));
    const prodToken=prod.body.data.token;
    const catalogoProd=await request(app).get('/api/establecimientos?paraLogin=true');
    assert(catalogoProd.body.data.some(e=>e.stb_id===-1));
    const globalProd=await api('get','activos',prodToken);assert.equal(globalProd.body.data.total,await prisma.activoFijo.count());
    assert.equal((await login(usuarios[1],-1)).status,403);
    const editarProd=await api('put',ruta,prodToken).set('X-Integra-Sede-Operacion',String(sc.id)).send({nombre:'PRUEBA CENTRAL PRODUCCION '+crypto.randomUUID()});
    assert.equal(editarProd.status,200,JSON.stringify(editarProd.body));
    const filtrarProd=await api('get','activos',prodToken).set('X-Integra-Sede-Operacion',String(sc.id));
    assert.equal(filtrarProd.body.data.total,await prisma.activoFijo.count({where:{sedeId:sc.id}}));
    process.env.INTEGRA_PERFIL_SERVIDOR='sucursal';
    assert.equal((await api('get','activos',prodToken)).status,401);
    assert.equal((await login(usuarios[0],-1)).status,403);
    assert(!(await request(app).get('/api/establecimientos?paraLogin=true')).body.data.some(e=>e.stb_id===-1));
    assert.equal((await api('get','activos',tokenSC)).status,200);
    delete process.env.SERVIDOR_PRINCIPAL_HABILITADO;delete process.env.INTEGRA_PERFIL_SERVIDOR;
    if(nodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=nodeEnv;
    const codigoSql = require('fs').readFileSync(path.join(__dirname,'../../deploy/sedes/06_activar_servidor_principal.sql'),'utf8');
    const principalSql = require('../src/config/servidor-principal-local');
    const revertir = new Error('REVERTIR_PRUEBA_CONFIG_SQL');
    process.env.NODE_ENV='production';process.env.SERVIDOR_PRINCIPAL_LOCAL='0';
    try {
      await prisma.$transaction(async tx => {
        await tx.$executeRawUnsafe(codigoSql.match(/CREATE TABLE[\s\S]*?\);/)[0]);
        await tx.$executeRawUnsafe(codigoSql.match(/INSERT INTO[\s\S]*?actualizado_en = now\(\);/)[0]);
        assert.deepEqual(await principalSql.cargarDesdeBase(tx),{estado:'leida'});
        assert.equal(principalSql.diagnosticar().origen,'sql');
        const catalogoSql=await request(app).get('/api/establecimientos?paraLogin=true');
        assert(catalogoSql.body.data.some(e=>e.stb_id===-1));
        const loginSql=await login(usuarios[0],-1);assert.equal(loginSql.status,200,JSON.stringify(loginSql.body));
        const todosSql=await api('get','activos',loginSql.body.data.token);
        assert.equal(todosSql.body.data.total,await prisma.activoFijo.count());
        assert.equal((await login(usuarios[1],-1)).status,403);
        await tx.$executeRawUnsafe('UPDATE public.integra_configuracion_servidor SET habilitado=false WHERE id=1');
        await principalSql.cargarDesdeBase(tx);
        assert.equal((await api('get','activos',loginSql.body.data.token)).status,401);
        assert(!(await request(app).get('/api/establecimientos?paraLogin=true')).body.data.some(e=>e.stb_id===-1));
        throw revertir;
      },{timeout:15000});
    } catch(error) { if(error!==revertir)throw error; }
    await principalSql.cargarDesdeBase(prisma);
    if(nodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=nodeEnv;
    process.env.SERVIDOR_PRINCIPAL_LOCAL='1';
    assert.equal(await prisma.establecimiento.count(),totalSedes);
    console.log(JSON.stringify({modelosGlobales:Object.keys(conteos.body.data).length,activosPrincipal:global.body.data.total,
      activosSantaCruz:local.body.data.total,restricciones:'Sólo administrador; edición por sucursal validada; deshabilitar o cambiar entorno invalida sesión global; sedes normales siguen aisladas; sin crear sucursal física'},null,2));
  }finally{if(activoPrueba){await prisma.activoAsignacion.deleteMany({where:{activoId:activoPrueba}});await prisma.activoFijo.delete({where:{id:activoPrueba}});}if(zonasPrueba.length)await prisma.activoZona.deleteMany({where:{id:{in:zonasPrueba}}});for(const usuario of usuarios)await prisma.usuario.delete({where:{id:usuario.id}});await prisma.$disconnect();}
}
main().catch(e=>{console.error(e.code==='ERR_ASSERTION'?e.stack:e.message);process.exitCode=1;});
