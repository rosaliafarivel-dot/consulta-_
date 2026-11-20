const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const request = require('supertest');
const { PDFDocument } = require('pdf-lib');
const u = require('./demo-base-util.cjs');
require('dotenv').config({path:path.join(u.root,'backend/.env')});
assert(['localhost','127.0.0.1'].includes(new URL(process.env.DATABASE_URL).hostname),'La validación requiere una base local.');
const manifiesto=require('../demo/base-compartida.manifest.json');
const credenciales=require('../demo/accesos-demo.json');
const p=require('../src/config/prisma-client');
(async()=>{
  const sha=crypto.createHash('sha256').update(fs.readFileSync(path.join(u.root,manifiesto.archivo))).digest('hex');
  assert.equal(sha,manifiesto.sha256,'El respaldo difiere del manifiesto.');
  assert.deepEqual(await u.contarTablas(p),manifiesto.tablas,'La restauración no conserva todos los registros.');
  const recibos=await p.reciboGestion.findMany({include:{decision:{select:{declaracionId:true}}}});
  for(const r of recibos){
    require('../src/modules/gestion-planillas/recibos').verificarSello(r);
    assert((await PDFDocument.load(r.contenido)).getPageCount()>0);
    if(r.complementaria) assert((await PDFDocument.load(r.complementaria)).getPageCount()>0);
  }
  const app=require('../src/app');let tokenInterno;
  for(const c of credenciales.integra.filter(c=>c.contrasena&&c.estado==='activo')){
    const r=await request(app).post('/api/auth/login').send({usuario:c.usuario,contrasena:c.contrasena});
    assert.equal(r.status,200,`No autentica ${c.usuario}`);
    if(c.rol==='admin') tokenInterno=r.body.data.token;
  }
  assert(tokenInterno,'Falta el acceso administrativo verificado.');
  let cuentas=0;
  for(const c of credenciales.portal.filter(c=>c.contrasena&&c.activo)){
    const r=await request(app).post('/api/portal-empleador/auth').send({numeroPatronal:c.numeroPatronal,contrasena:c.contrasena});
    assert.equal(r.status,200,`No autentica ${c.numeroPatronal}`);cuentas++;
    const historial=await request(app).get(`/api/portal-empleador/empresas/${r.body.data.empresa.id}/mis-declaraciones`).set('Authorization',`Bearer ${r.body.data.token}`);
    assert.equal(historial.status,200);
  }
  for(const r of recibos){
    const pdf=await request(app).post(`/api/cotizaciones/gestion-planillas/${r.decision.declaracionId}/recibo`).set('Authorization',`Bearer ${tokenInterno}`).send({});
    assert.equal(pdf.status,200,'No se pudo recuperar un recibo con su sello demo.');
  }
  const matriz=await request(app).get('/api/cotizaciones/matriz-general?gestion=2026').set('Authorization',`Bearer ${tokenInterno}`);
  assert.equal(matriz.status,200);assert.equal(matriz.body.data.total,manifiesto.tablas.empresas);
  console.log(JSON.stringify({restauracion:'verificada',tablas:Object.keys(manifiesto.tablas).length,usuariosAutenticados:credenciales.integra.filter(c=>c.contrasena&&c.estado==='activo').length,cuentasPortalAutenticadas:cuentas,recibosVerificados:recibos.length,matriz:'operativa'}));
})().catch(e=>{console.error(e.stack||e.message);process.exitCode=1}).finally(async()=>{await new Promise(resolve=>setTimeout(resolve,100));await p.$disconnect();});
