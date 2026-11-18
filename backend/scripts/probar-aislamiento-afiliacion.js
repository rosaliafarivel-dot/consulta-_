/** Pruebas HTTP con PostgreSQL real. Solo admite una copia integra_revision_sedes_. */
const assert = require('assert/strict');
const crypto = require('crypto');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const base = process.argv[2];
if (!/^integra_revision_sedes_[a-z0-9_]+$/.test(base || '')) throw new Error('Indica una base de revisión.');
const url = new URL(process.env.DATABASE_URL);
if (decodeURIComponent(url.pathname.slice(1)) === base) throw new Error('No probar sobre la base origen.');
url.pathname = '/' + base;
process.env.DATABASE_URL = url.toString();

const express = require('express');
const request = require('supertest');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const prisma = require('../src/config/prisma-client');
const { contextoSolicitud } = require('../src/middleware/contexto-solicitud');
const { errorHandler } = require('../src/middleware/error-handler');
const app = express();
app.use(express.json(), contextoSolicitud);
for (const [ruta, modulo] of [
  ['auth', 'auth'], ['personas', 'personas'], ['afiliaciones', 'afiliaciones'],
  ['relaciones-familiares', 'relaciones-familiares'], ['padron', 'padron'],
  ['archivos', 'archivos'], ['lotes', 'lotes'],
]) app.use('/api/' + ruta, require('../src/modules/' + modulo + '/' + modulo + '.routes'));
app.use(errorHandler);

async function main() {
  const sufijo = crypto.randomUUID().replace(/-/g, '');
  const personaIds = [];
  let usuario;
  let archivo;
  let lote;
  try {
    const hospital = await prisma.establecimiento.findFirst({ where: { nombre: { startsWith: 'Hospital de segundo nivel de Obrajes -' }, estado: 'activo' } });
    const tarija = await prisma.establecimiento.findFirst({ where: { nombre: { startsWith: 'Regional Tarija -' }, estado: 'activo' } });
    assert(hospital && tarija, 'Preparar el catálogo principal en la copia antes de probar.');
    const rol = await prisma.rol.findFirst({ where: { codigo: 'admin' } });
    const password = crypto.randomBytes(20).toString('hex');
    usuario = await prisma.usuario.create({ data: {
      nombre: 'Prueba', apellido: 'Sedes', email: sufijo + '@example.invalid', usuario: 'test_sede_' + sufijo,
      passwordHash: await bcrypt.hash(password, 4), rolId: rol.id,
    } });
    const login = async sede => {
      const respuesta = await request(app).post('/api/auth/login').send({ usuario: usuario.usuario, contrasena: password, establecimientoId: sede });
      assert.equal(respuesta.status, 200, JSON.stringify(respuesta.body));
      assert.equal(jwt.verify(respuesta.body.data.token, process.env.JWT_SECRET).establecimientoId, sede);
      return respuesta.body.data.token;
    };
    const [tokenH, tokenT] = await Promise.all([login(hospital.id), login(tarija.id)]);
    const api = (token, metodo, ruta) => request(app)[metodo]('/api/' + ruta).set('Authorization', 'Bearer ' + token);
    const nueva = async (token, nombre, sedeForzada) => {
      const res = await api(token, 'post', 'personas').send({
        nombres: nombre, primerApellido: 'PRUEBASEDE', fechaNacimiento: '1990-01-01', sexo: 'M',
        establecimientoId: sedeForzada,
      });
      assert.equal(res.status, 201, JSON.stringify(res.body));
      personaIds.push(res.body.data.id);
      return res.body.data;
    };
    const manuel = await nueva(tokenH, 'MANUEL', tarija.id);
    const teresa = await nueva(tokenT, 'TERESA', hospital.id);
    const hijo = await nueva(tokenH, 'HIJO', tarija.id);
    assert.equal(manuel.establecimientoId, hospital.id);
    assert.equal(teresa.establecimientoId, tarija.id);
    const [listaH, listaT] = await Promise.all([
      api(tokenH, 'get', 'personas?q=PRUEBASEDE'), api(tokenT, 'get', 'personas?q=PRUEBASEDE'),
    ]);
    assert.equal(listaH.status, 200); assert.equal(listaT.status, 200);
    assert.deepEqual(listaH.body.data.items.map(p => p.id).sort((a,b)=>a-b), [manuel.id, hijo.id].sort((a,b)=>a-b));
    assert.deepEqual(listaT.body.data.items.map(p => p.id), [teresa.id]);
    assert.equal(listaH.body.data.total, 2); assert.equal(listaT.body.data.total, 1);
    assert.equal((await api(tokenT, 'get', 'personas/' + manuel.id)).status, 404);
    assert.equal((await api(tokenT, 'put', 'personas/' + manuel.id).send({ nombres: 'CAMBIADO' })).status, 404);
    assert.equal((await prisma.persona.findUnique({ where: { id: manuel.id } })).nombres, 'MANUEL');
    const forzado = await api(tokenT, 'get', 'personas?q=MANUEL&establecimientoId=' + hospital.id);
    assert(!forzado.body.data.items.some(p => p.id === manuel.id));
    const viejo = jwt.sign({ sub: usuario.id, rolId: rol.id, rolCodigo: 'admin' }, process.env.JWT_SECRET);
    assert.equal((await api(viejo, 'get', 'personas')).status, 401);
    assert.equal((await request(app).post('/api/auth/login').send({ usuario: usuario.usuario, contrasena: password, establecimientoId: -1 })).status, 400);

    const afiliacion = await api(tokenH, 'post', 'afiliaciones').send({
      personaId: manuel.id, enteGestor: 'Caja de Salud de Caminos y R.A.', condicion: 'DERECHOHABIENTE', fechaInicio: '2020-01-01',
    });
    assert.equal(afiliacion.status, 201, JSON.stringify(afiliacion.body));
    assert.deepEqual((await api(tokenT, 'get', 'afiliaciones/persona/' + manuel.id)).body.data, []);
    assert.equal((await api(tokenT, 'get', 'afiliaciones/' + afiliacion.body.data.id + '/auditoria')).status, 404);
    assert.equal((await api(tokenT, 'put', 'afiliaciones/' + afiliacion.body.data.id).send({ cargo: 'AJENO' })).status, 404);
    const cruzada = await api(tokenH, 'post', 'relaciones-familiares').send({
      titularPersonaId: manuel.id, beneficiarioPersonaId: teresa.id, parentesco: 'HIJO', fechaInicio: '2020-01-01',
    });
    assert.equal(cruzada.status, 404);
    const relacion = await api(tokenH, 'post', 'relaciones-familiares').send({
      titularPersonaId: manuel.id, beneficiarioPersonaId: hijo.id, parentesco: 'HIJO', fechaInicio: '2020-01-01',
    });
    assert.equal(relacion.status, 201, JSON.stringify(relacion.body));
    const acreditar = await api(tokenH, 'post', 'relaciones-familiares/' + relacion.body.data.id + '/acreditar')
      .send({ tipoDocumento: 'CI', numeroDocumento: '123456' });
    assert.equal(acreditar.status, 200, JSON.stringify(acreditar.body));
    assert.deepEqual((await api(tokenT, 'get', 'personas/' + manuel.id + '/beneficiarios')).body.data, []);
    assert.equal((await api(tokenH, 'get', 'personas/' + manuel.id + '/beneficiarios')).body.data[0].id, hijo.id);
    assert.equal((await api(tokenT, 'get', 'relaciones-familiares/' + relacion.body.data.id + '/auditoria')).status, 404);
    // Alternar sedes no debe acumular condiciones en los include compartidos.
    assert.equal((await api(tokenH, 'get', 'personas/' + hijo.id)).body.data.rol, 'BENEFICIARIO');
    await api(tokenT, 'get', 'personas/' + teresa.id);
    assert.equal((await api(tokenH, 'get', 'personas/' + hijo.id)).body.data.rol, 'BENEFICIARIO');

    const imagen = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jq3sAAAAASUVORK5CYII=', 'base64');
    const foto = await api(tokenH, 'put', 'personas/' + manuel.id + '/foto').attach('file', imagen, 'foto.png');
    assert.equal(foto.status, 200, JSON.stringify(foto.body));
    assert.equal((await api(tokenT, 'get', 'personas/' + manuel.id + '/foto')).status, 404);
    archivo = await prisma.archivoAdjunto.create({ data: {
      sedeId: hospital.id,
      entidadTipo: 'persona', entidadId: manuel.id, nombre: 'prueba-sede.txt', ruta: sufijo + '.txt', mime: 'text/plain', tamano: 1,
    } });
    assert.equal((await api(tokenH, 'get', 'archivos?entidadTipo=persona&entidadId=' + manuel.id)).body.data[0].id, archivo.id);
    assert.equal((await api(tokenT, 'get', 'archivos?entidadTipo=persona&entidadId=' + manuel.id)).status, 404);
    assert.equal((await api(tokenT, 'get', 'archivos/' + archivo.id)).status, 404);
    assert.equal((await api(tokenT, 'delete', 'archivos/' + archivo.id)).status, 404);
    assert(!(await api(tokenT, 'get', 'archivos')).body.data.some(a => a.id === archivo.id));
    const empresa = await prisma.empresa.findFirst();
    lote = await prisma.loteDesvinculacion.create({ data: { sedeId: hospital.id, numero: 'PRUEBA-' + sufijo, empresaId: empresa.id } });
    for (const personaId of [manuel.id, teresa.id]) await prisma.detalleLoteDesvinculacion.create({ data: {
      sedeId: personaId === manuel.id ? hospital.id : tarija.id,
      loteId: lote.id, personaId, causal: 'RENUNCIA', fechaDesvinculacion: new Date('2026-11-18'),
    } });
    const lotesH = await api(tokenH, 'get', 'lotes');
    assert.equal(lotesH.status, 200, JSON.stringify(lotesH.body));
    assert.deepEqual(lotesH.body.data.find(l => l.id === lote.id).detalles.map(d => d.personaId), [manuel.id]);
    console.log('OK: sesiones firmadas por sede, altas, listados, conteos, IDs, edición, afiliaciones, auditoría, relaciones, acreditación, fotos, adjuntos y listas anidadas.');
  } finally {
    // La copia está aislada; retirar únicamente las filas creadas en esta prueba.
    if (archivo) await prisma.archivoAdjunto.delete({ where: { id: archivo.id } });
    if (lote) {
      await prisma.detalleLoteDesvinculacion.deleteMany({ where: { loteId: lote.id } });
      await prisma.loteDesvinculacion.delete({ where: { id: lote.id } });
    }
    const relaciones = await prisma.relacionFamiliar.findMany({ where: { OR: [{ titularPersonaId: { in: personaIds } }, { beneficiarioPersonaId: { in: personaIds } }] }, select: { id: true } });
    const afiliaciones = await prisma.afiliacion.findMany({ where: { personaId: { in: personaIds } }, select: { id: true } });
    await prisma.auditoriaAfiliacion.deleteMany({ where: { OR: [
      { entidad: 'persona', entidadId: { in: personaIds } },
      { entidad: 'afiliacion', entidadId: { in: afiliaciones.map(a => a.id) } },
      { entidad: 'relacion_familiar', entidadId: { in: relaciones.map(r => r.id) } },
    ] } });
    await prisma.relacionFamiliar.deleteMany({ where: { id: { in: relaciones.map(r => r.id) } } });
    await prisma.documentoRespaldo.deleteMany({ where: { personaId: { in: personaIds } } });
    await prisma.afiliacion.deleteMany({ where: { personaId: { in: personaIds } } });
    await prisma.fotoPersona.deleteMany({ where: { personaId: { in: personaIds } } });
    await prisma.persona.deleteMany({ where: { id: { in: personaIds } } });
    if (usuario) await prisma.usuario.delete({ where: { id: usuario.id } });
    await prisma.$disconnect();
  }
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
