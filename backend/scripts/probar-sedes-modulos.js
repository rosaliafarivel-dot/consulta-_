/** Verificación real de todos los modelos y rutas representativas. Sólo copias de revisión. */
const path = require('path');
const assert = require('assert/strict');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const base = process.argv[2];
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '')) throw new Error('Indica una base de revisión.');
const url = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(url.pathname.slice(1)) === base) throw new Error('No probar sobre la base origen.');
url.pathname = '/' + base; process.env.DATABASE_URL = url.toString();
const { Prisma } = require('@prisma/client');
const prisma = require('../src/config/prisma-client');
const { campoSede, filtroSede } = require('../src/middleware/sede-afiliacion');
const { contextoSolicitud } = require('../src/middleware/contexto-solicitud');
const { sqlDeRegistro } = require('../src/middleware/sql-sede');
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const app = express();
app.use(express.json(), contextoSolicitud);
for (const [ruta, modulo] of [ ['activos','activos'], ['vehiculos','vehiculos'], ['almacenes','almacenes'],
  ['rrhh','rrhh'], ['farmadoc','farmadoc'], ['asignaciones-vehiculo','asignaciones-vehiculo'] ]) {
  app.use('/api/' + ruta, require('../src/modules/' + modulo + '/' + modulo + '.routes'));
}
app.use(require('../src/middleware/error-handler').errorHandler);
const enSede = (sede, id, fn) => new Promise((resolve,reject) => contextoSolicitud({ usuario: {
  establecimientoId:sede, id, rolCodigo:'admin',
} }, {}, () => Promise.resolve().then(fn).then(resolve,reject)));

async function main() {
  let zonaNueva, activoNuevo, empleadoNuevo;
  try {
    const usuario = await prisma.usuario.findFirst({ where: { rol: { codigo: 'admin' }, estado: 'activo' } });
    const sedes = await prisma.establecimiento.findMany({ where: { estado: 'activo' } });
    const sc = sedes.find(s=>s.nombre.startsWith('Regional Santa Cruz -'));
    const lp = sedes.find(s=>s.nombre.startsWith('Regional La Paz / Sopocachi -'));
    const nacional = sedes.find(s=>s.nombre.startsWith('Oficina Nacional -'));
    assert(usuario && sc && lp && nacional);
    let comprobados=0, inaccesibles=0;
    for (const m of Prisma.dmmf.datamodel.models) {
      const campo = campoSede(m.name);
      if (!campo) continue;
      assert(m.fields.some(f=>f.name===campo), m.name+' no tiene sede');
      const delegado=m.name[0].toLowerCase()+m.name.slice(1);
      const db=prisma[delegado];
      const compartido=['ActivoCustodio','ActivoArea'].includes(m.name);
      for (const sede of [sc,lp]) {
        const propia=await db.count({where:compartido?filtroSede(m.name,sede.id):{[campo]:sede.id}});
        await enSede(sede.id,usuario.id,async()=>{
          assert((await db.count())<=propia, 'Conteo global en '+m.name);
          const filas=await db.findMany({take:3,select:{[campo]:true}});
          if(!compartido)assert(filas.every(f=>f[campo]===sede.id), 'Fuga en '+m.name);
        });
      }
      const claves=m.fields.filter(f=>f.isId && f.kind==='scalar').map(f=>f.name);
      if (!claves.length) claves.push(...(m.primaryKey?.fields||[]));
      const ajena=await db.findFirst({where:{[campo]:{not:sc.id},...(compartido?{NOT:filtroSede(m.name,sc.id)}:{})}, select:Object.fromEntries([...claves,campo].map(k=>[k,true]))});
      if (ajena && claves.length) {
        const valores=Object.fromEntries(claves.map(k=>[k,ajena[k]]));
        const where=claves.length===1?valores:{[m.primaryKey.name||claves.join('_')]:valores};
        assert.equal(await enSede(sc.id,usuario.id,()=>db.findUnique({where})),null,'Acceso ajeno por ID en '+m.name);
        inaccesibles++;
      }
      comprobados++;
    }
    const token = sede=>jwt.sign({sub:usuario.id,rolId:usuario.rolId,rolCodigo:'admin',establecimientoId:sede.id},process.env.JWT_SECRET);
    const api=(sede,metodo,ruta)=>request(app)[metodo]('/api/'+ruta).set('Authorization','Bearer '+token(sede));
    const [listaSC,listaLP]=await Promise.all([api(sc,'get','activos'),api(lp,'get','activos')]);
    assert.equal(listaSC.status,200,JSON.stringify(listaSC.body)); assert.equal(listaLP.status,200,JSON.stringify(listaLP.body));
    assert(listaLP.body.data.items.some(a=>a.custodio), 'Se deben conservar los custodios de los activos locales');
    const activoLP=await prisma.activoFijo.findFirst({where:{sedeId:lp.id}});
    assert(activoLP,'Se requiere un activo de La Paz en la copia');
    assert.equal((await api(sc,'get','activos/'+activoLP.id)).status,404);
    assert.equal((await api(sc,'put','activos/'+activoLP.id).send({nombre:'NO CAMBIAR'})).status,404);
    assert.equal((await api(sc,'post','activos/'+activoLP.id+'/asignar').send({custodioId:1})).status,404);
    assert.equal((await api(sc,'get','activos/'+activoLP.id+'/fotos')).status,404);
    const resumenSC=await api(sc,'get','activos/resumen'); assert.equal(resumenSC.status,200,JSON.stringify(resumenSC.body));
    const falsoFiltro=await api(sc,'get','activos?zonaId='+activoLP.zonaId+'&sedeId='+lp.id);
    assert.equal(falsoFiltro.status,200); assert.equal(falsoFiltro.body.data.total,0);
    assert.equal((await api(sc,'get','almacenes')).status,200);
    assert.equal((await api(sc,'get','rrhh/empleados')).status,200);
    const permisos=await api(sc,'get','farmadoc/permisos/mis');
    assert.equal(permisos.status,200,JSON.stringify(permisos.body));
    const suc=await prisma.farmadocSucursal.findFirst({where:{sedeId:sc.id,activo:true}});
    assert.equal(permisos.body.data.sucursal_id,suc.id);
    const sufijo=crypto.randomUUID();
    const altaZona=await api(sc,'post','activos/zonas').send({nombre:'PRUEBA SC '+sufijo,sedeId:lp.id});
    assert.equal(altaZona.status,201,JSON.stringify(altaZona.body)); zonaNueva=altaZona.body.data.id;
    assert.equal((await prisma.activoZona.findUnique({where:{id:zonaNueva}})).sedeId,sc.id);
    const categoria=await prisma.activoCategoria.findFirst();
    const entrada={codigo:'PRUEBA-'+sufijo,nombre:'ACTIVO DE PRUEBA SC',zonaId:zonaNueva,categoriaId:categoria.id,sedeId:lp.id};
    const ajena=await api(sc,'post','activos').send({...entrada,zonaId:activoLP.zonaId});
    assert.equal(ajena.status,404,JSON.stringify(ajena.body));
    const alta=await api(sc,'post','activos').send(entrada);
    assert.equal(alta.status,201,JSON.stringify(alta.body)); activoNuevo=alta.body.data.activo.id;
    assert.equal((await prisma.activoFijo.findUnique({where:{id:activoNuevo}})).sedeId,sc.id);
    assert.equal((await api(lp,'get','activos/'+activoNuevo)).status,404);
    assert.equal((await api(sc,'get','activos/'+activoNuevo)).status,200);
    const altaEmpleado=await api(sc,'post','rrhh/empleados').send({codigo:'TEST-'+sufijo,nombres:'PRUEBA',apellidos:'SEDE SC',
      ci:'TEST-'+sufijo,cargo:'PRUEBA',servicio:'PRUEBA',fechaIngreso:'2026-11-18',sedeId:lp.id});
    assert.equal(altaEmpleado.status,201,JSON.stringify(altaEmpleado.body)); empleadoNuevo=altaEmpleado.body.data.id;
    assert.equal((await prisma.personalEmpleado.findUnique({where:{id:empleadoNuevo}})).sedeId,sc.id);
    assert((await prisma.saldoVacacionPersonal.findMany({where:{empleadoId:empleadoNuevo}})).every(s=>s.sedeId===sc.id));
    assert.equal((await api(lp,'get','rrhh/empleados/'+empleadoNuevo)).status,404);
    await assert.rejects(enSede(sc.id,usuario.id,()=>prisma.$queryRaw`SELECT 1`),e=>e.code==='sql_sin_alcance');
    const vehiculo=await prisma.vehiculo.findFirst({where:{sedeId:nacional.id}});
    if(vehiculo){
      await assert.rejects(enSede(sc.id,usuario.id,()=>sqlDeRegistro(prisma,'vehiculo',{id:vehiculo.id},()=>prisma.$queryRaw`SELECT 1`)),e=>e.status===404);
      const resultado=await enSede(nacional.id,usuario.id,()=>sqlDeRegistro(prisma,'vehiculo',{id:vehiculo.id},()=>prisma.$queryRaw`SELECT veh_id FROM vehiculos WHERE veh_id=${vehiculo.id}`));
      assert.equal(resultado[0].veh_id,vehiculo.id);
    }
    console.log(JSON.stringify({modelosOperativosComprobados:comprobados,modelosConIDsAjenosBloqueados:inaccesibles,
      activosSantaCruz:listaSC.body.data.total,activosLaPaz:listaLP.body.data.total,
      rutas:'Listados, detalles, edición, asignación, fotos, resumen, almacenes, RRHH y sucursal de Farmacia',SQL:'Sin validar: bloqueado; registro ajeno: 404; registro propio: permitido'},null,2));
  } finally {
    if(activoNuevo){await prisma.activoAsignacion.deleteMany({where:{activoId:activoNuevo}});await prisma.activoFijo.delete({where:{id:activoNuevo}});}
    if(zonaNueva)await prisma.activoZona.delete({where:{id:zonaNueva}});
    if(empleadoNuevo){
      await prisma.rrhhAuditoria.deleteMany({where:{entidad:'empleado',entidadId:empleadoNuevo}});
      await prisma.saldoVacacionPersonal.deleteMany({where:{empleadoId:empleadoNuevo}});
      await prisma.personalEmpleado.delete({where:{id:empleadoNuevo}});
    }
    await prisma.$disconnect();
  }
}
main().catch(error=>{console.error(error.code==='ERR_ASSERTION'?error.stack:error.message);process.exitCode=1;});
