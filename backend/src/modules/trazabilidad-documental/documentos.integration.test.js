const { randomUUID } = require('node:crypto');
const { PDFDocument } = require('pdf-lib');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;

suite('Registro documental con PostgreSQL y autorización HTTP', () => {
  let base, p, app, documentos, admin, empresas;
  const original = async () => {
    const pdf = await PDFDocument.create();
    pdf.addPage([595, 842]).drawText('Documento de prueba');
    pdf.addPage([842, 595]).drawText('Anexo de prueba');
    return Buffer.from(await pdf.save());
  };
  const emision = () => ({
    origen: 'PLANILLA_SALARIOS', referencia: randomUUID(), empresaId: 951001,
    gestion: 2026, periodo: '2026-11', tipo: 'DOCUMENTO_NUEVO_QA', titulo: 'Documento de prueba',
    revision: 'original', nombre: 'Documento QA.pdf', renderizar: original,
  });
  const auth = token => ({ Authorization: 'Bearer ' + token });
  const publica = '/api/verificar/documento/';
  const privada = '/api/cotizaciones/trazabilidad-documental/';
  const portal = '/api/portal-empleador/trazabilidad-documental/';

  beforeAll(async () => {
    process.env.DOCUMENTOS_URL_PUBLICA ||= 'http://localhost:4211';
    base = await require('../gestion-planillas/base-pruebas').preparar({ tablasAdicionales: ['convenios_pago', 'cuotas_convenio'] }); p = base.p;
    const { jwtSecret } = require('../../config/env');
    await p.rol.create({ data: { id: 951001, codigo: 'admin', nombre: 'Administración QA' } });
    await p.usuario.create({ data: {
      id: 951001, rolId: 951001, nombre: 'QA', apellido: 'Emisor',
      usuario: 'qa_documental', email: 'qa-documental@example.invalid', passwordHash: 'NO_LOGIN',
    } });
    admin = jwt.sign({ sub: 951001, rolCodigo: 'admin' }, jwtSecret);
    empresas = [];
    for (const id of [951001, 951002]) {
      await p.empresa.create({ data: { id, razonSocial: 'Empleador QA ' + id,
        nit: 'DOC-QA-' + id, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: new Date('2025-01-01') } });
      await p.accesoPortal.create({ data: { empresaId: id, numeroPatronal: 'DOC-QA-' + id,
        passwordHash: 'NO_LOGIN', debeCambiarPassword: false } });
      empresas.push(jwt.sign({ sub: 'empleador-' + id, empresaId: id, version: 1, rolCodigo: 'PORTAL_EMPLEADOR' },
        jwtSecret, { audience: 'portal-empleador' }));
    }
    const express = require('express');
    app = express();
    app.use(express.json());
    app.use(require('../../middleware/contexto-solicitud').contextoSolicitud);
    const rutas = require('./documentos.routes');
    app.use(publica.slice(0, -1), rutas.publica);
    app.use(privada.slice(0, -1), rutas.interna);
    app.use(portal.slice(0, -1), rutas.portal);
    app.use(require('../../middleware/error-handler').errorHandler);
    documentos = require('./documentos.service');
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });

  test('emite una sola vez bajo concurrencia y sirve los bytes registrados al propietario', async () => {
    const entrada = emision();
    entrada.renderizar = jest.fn(original);
    const docs = await Promise.all(Array.from({ length: 4 }, () => documentos.emitir(entrada)));
    const doc = docs[0];
    expect(entrada.renderizar).toHaveBeenCalledTimes(1);
    expect(new Set(docs.map(d => d.uuid)).size).toBe(1);
    expect(doc.version).toBe(1);
    expect((await PDFDocument.load(doc.contenido)).getPages().map(pagina => pagina.getSize()))
      .toEqual([{ width: 595, height: 842 }, { width: 842, height: 595 }]);
    const consulta = await request(app).get(publica + doc.uuid);
    expect(consulta.status).toBe(200);
    expect(Object.keys(consulta.body.data).sort()).toEqual(
      ['uuid', 'codigo', 'titulo', 'version', 'emitidoEn', 'estado', 'sha256', 'expediente', 'institucion'].sort());
    expect(consulta.body.data).toMatchObject({ estado: 'VIGENTE', sha256: documentos.sha256(doc.contenido) });
    expect((await request(app).get(publica + randomUUID())).status).toBe(404);
    expect((await request(app).get(portal + doc.uuid + '/archivo')).status).toBe(401);
    expect((await request(app).get(portal + doc.uuid + '/archivo').set(auth(empresas[1]))).status).toBe(404);
    expect((await request(app).get(portal + doc.uuid + '/relacionados').set(auth(empresas[1]))).status).toBe(404);
    const archivo = await request(app).get(portal + doc.uuid + '/archivo').set(auth(empresas[0]));
    expect(archivo.status).toBe(200);
    expect(archivo.headers['x-documento-uuid']).toBe(doc.uuid);
    expect(Buffer.compare(archivo.body, doc.contenido)).toBe(0);
    expect(documentos.sha256(Buffer.concat([doc.contenido, Buffer.from('alterado')]))).not.toBe(doc.sha256);
  }, 20000);

  test('conserva versiones, autor de emisión, anulación y archivos inmutables', async () => {
    const entrada = { ...emision(), usuarioId: 951001 };
    const uno = await documentos.emitir(entrada);
    const dos = await documentos.emitir({ ...entrada, revision: 'rectificada' });
    expect(dos).toMatchObject({ version: 2, anteriorId: uno.id, expedienteId: uno.expedienteId });
    expect(dos.uuid).not.toBe(uno.uuid);
    expect(dos.sha256).not.toBe(uno.sha256);
    expect((await documentos.verificar(uno.uuid)).estado).toBe('SUSTITUIDO');
    expect((await documentos.emitir(entrada)).sha256).toBe(uno.sha256);
    const relacionados = await request(app).get(privada + uno.uuid + '/relacionados').set(auth(admin));
    expect(relacionados.body.data.map(d => [d.version, d.estado, d.usuario.nombre]))
      .toEqual([[2, 'VIGENTE', 'QA'], [1, 'SUSTITUIDO', 'QA']]);
    expect((await request(app).patch(privada + dos.uuid + '/anular').set(auth(empresas[0]))
      .send({ motivo: 'Anulación de prueba' })).status).toBe(403);
    const anular = () => request(app).patch(privada + dos.uuid + '/anular').set(auth(admin)).send({ motivo: 'Prueba administrativa' });
    expect((await anular()).status).toBe(200);
    expect((await anular()).status).toBe(200);
    expect(await p.movimientoDocumentoEmitido.count({ where: { documentoId: dos.id, estadoNuevo: 'ANULADO' } })).toBe(1);
    expect((await documentos.verificar(dos.uuid)).estado).toBe('ANULADO');
    const recopia = await request(app).get(privada + dos.uuid + '/archivo').set(auth(admin));
    expect(recopia.status).toBe(200);
    expect(Buffer.compare(recopia.body, dos.contenido)).toBe(0);
    await expect(p.documentoEmitido.update({ where: { id: dos.id }, data: { titulo: 'Cambio externo' } })).rejects.toThrow();
  });

  test('aborta un PDF inválido o un histórico sin archivo y no inscribe vistas previas', async () => {
    for (const opciones of [
      { renderizar: async () => Buffer.from('archivo inválido') },
      { historico: true },
    ]) {
      const entrada = { ...emision(), ...opciones };
      await expect(documentos.emitir(entrada)).rejects.toThrow();
      expect(await p.expedienteDocumental.count({ where: { referencia: entrada.referencia } })).toBe(0);
    }
    const antes = await p.documentoEmitido.count();
    const borrador = await require('./documentos-pdf').marcarBorrador(await original());
    expect((await PDFDocument.load(borrador)).getPageCount()).toBe(2);
    expect(await p.documentoEmitido.count()).toBe(antes);
  });
});
