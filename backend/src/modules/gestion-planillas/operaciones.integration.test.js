const { randomUUID } = require('node:crypto');
const request = require('supertest');
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;

suite('Revisión correlativa y recibo único en PostgreSQL', () => {
  let base, p, app, rutas, gestion, token, empresa = 910100;
  const usuario = { id: 910100 };
  beforeAll(async () => {
    base = await require('./base-pruebas').preparar({ tablasAdicionales: ['sanciones_planilla'] });
    p = base.p;
    await p.rol.create({ data: { id: usuario.id, codigo: 'admin', nombre: 'Revisor QA' } });
    await p.usuario.create({ data: { ...usuario, rolId: usuario.id, usuario: 'qa_operacion', nombre: 'Revisor', apellido: 'QA',
      email: 'qa-operacion@example.invalid', passwordHash: 'NO_LOGIN' } });
    rutas = require('./operaciones');
    gestion = require('./gestion.service');
    const express = require('express');
    app = express();
    app.use(express.json());
    app.use('/gp', require('./gestion.routes'));
    app.use(require('../../middleware/error-handler').errorHandler);
    await p.modulo.create({ data: { id: 45, nombre: 'Cotizaciones QA', ruta: '/cotizaciones' } });
    await p.moduloRol.create({ data: { moduloId: 45, rolId: usuario.id } });
    token = require('jsonwebtoken').sign({ sub: usuario.id, rolId: usuario.id, rolCodigo: 'admin', establecimientoId: 1 }, require('../../config/env').jwtSecret);
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });

  test('ventanilla registra planilla y expediente una sola vez y no aprueba pagos', async () => {
    const empresaId = await crearEmpresa();
    const datos = { empresaId, periodoGestion: 2025, periodoMes: 3, fechaPresentacion: '2025-04-15',
      codigo: 'QA-COT-10001', tipoPlanilla: 'ACTIVO_10',
      lineas: [{ ciTrabajador: 'QA0001', nombreTrabajador: 'Prueba local', totalGanado: 5000, haberBasico: 5000 }] };
    const enviar = body => request(app).post('/gp/recepcion').set('Authorization', 'Bearer ' + token).send(body);
    await enviar({ ...datos, lineas: [...datos.lineas, ...datos.lineas] }).expect(400);
    await enviar({ ...datos, estado: 'APROBADA' }).expect(400);
    const { body } = await enviar(datos).expect(200);
    const expediente = await p.declaracionGestion.findUnique({ where: { id: body.data.declaracionId } });
    expect(expediente).toMatchObject({ estado: 'PENDIENTE', codigo: datos.codigo, empresaId });
    await enviar(datos).expect(409);
    expect(await p.planillaSalarios.count({ where: { empresaId } })).toBe(1);
    expect(await p.matrizControlAportes.count({ where: { empresaId, estadoAporte: 'PENDIENTE' } })).toBe(1);
  });

  async function crearEmpresa(razonSocial = 'Empresa QA') {
    const id = ++empresa;
    await p.empresa.create({ data: { id, razonSocial, nit: 'QA-' + id, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: new Date() } });
    return id;
  }
  async function periodos(empresaId, filas = [[2025, 11], [2025, 12], [2026, 1]]) {
    for (const [gestion, mes] of filas) {
      await p.planillaSalarios.create({ data: { empresaId, periodoGestion: gestion, periodoMes: mes, estado: 'PRESENTADA', codigoTramite: 'COT-01-' + randomUUID().toUpperCase(),
        tipoPlanilla: 'ACTIVO_10', numeroEmpleados: 1, totalAporte: '100.01', fechaPresentacion: new Date(Date.UTC(gestion, mes - 1, 21)) } });
    }
    await require('./recepcion').sincronizarHistorico(usuario);
    return p.declaracionGestion.findMany({ where: { empresaId }, orderBy: { periodo: 'asc' } });
  }
  const ids = ds => ds.map(d => d.id);
  const decidir = (op, tipo, motivo = '', claveOperacion = randomUUID()) => ({ revision: op.revision, tipo, motivo, claveOperacion, confirmado: true });
  const post = (url, data) => request(app).post('/gp' + url).set('Authorization', 'Bearer ' + token).send(data);
  const pago = (op, datos) => rutas.comprobante(op.id, { revision: op.revision, ...datos }, usuario);
  async function agregar(op, numero, monto) {
    op = await pago(op, { accion: 'AGREGAR' });
    return pago(op, { accion: 'ACEPTAR', id: op.comprobantes.at(-1).id, numero, monto, fechaPago: '2025-11-24' });
  }
  async function revisar(op) {
    for (const d of op.periodos) {
      let revision = d.revision;
      for (const r of d.requisitos.filter(r => r.aplica)) {
        const verificada = await gestion.verificar(d.id, { revision, operacionId: op.id, tipo: r.tipo,
          verificado: true, pago: { comprobante: 'GESTORA-' + d.id } }, usuario, true);
        revision = verificada.revision;
      }
    }
    return rutas.detalle(op.id, usuario);
  }

  test('combina filtros y conserva la correlatividad completa al ordenar y ocultar periodos', async () => {
    const beta = await crearEmpresa('FiltroQA Beta');
    const alfa = await crearEmpresa('FiltroQA Alfa');
    const [vieja, reciente] = await periodos(alfa, [[2026, 2], [2025, 11]]);
    const [media] = await periodos(beta, [[2026, 1]]);
    const listar = params => request(app).get('/gp/declaraciones').set('Authorization', 'Bearer ' + token).query(params);
    const base = { ambito: 'seguimiento', q: 'FiLtRoQa', estado: 'PENDIENTE' };
    const asc = await listar(base);
    expect(asc.status).toBe(200);
    expect(ids(asc.body.data.registros)).toEqual([vieja.id, reciente.id, media.id]);
    expect(asc.body.data.resumen).toMatchObject({ registradas: 3, pendientes: 3, enRevision: 0, aprobadas: 0, rechazadas: 0, observadas: 0 });
    const za = await listar({ ...base, orden: 'institucion-desc' });
    expect(ids(za.body.data.registros)).toEqual([media.id, vieja.id, reciente.id]);
    const fechas = await listar({ ...base, orden: 'periodo-desc' });
    expect(ids(fechas.body.data.registros)).toEqual([reciente.id, media.id, vieja.id]);
    const filtrada = await listar({ ...base, ambito: 'revision', empresaId: alfa, gestion: '2026', periodo: '2026-02' });
    expect(filtrada.body.data.registros).toEqual([expect.objectContaining({ id: reciente.id,
      cantidadPendientes: 2,
      primerPendiente: expect.objectContaining({ declaracionId: vieja.id }),
      bloqueo: expect.objectContaining({ anterior: expect.objectContaining({ declaracionId: vieja.id }) }) })]);
    expect((await listar({ ...base, q: String(alfa), estado: 'APROBADA' })).body.data.registros).toEqual([]);
    expect((await listar({ ...base, q: String(alfa) })).body.data.registros.map(d => d.empresaId)).toEqual([alfa, alfa]);
    expect((await post('/seleccion', { empresaId: alfa, ids: [reciente.id] })).body.error.code).toBe('periodo_anterior_pendiente');
    const abierta = await rutas.abrir([vieja.id], usuario);
    const revision = await listar({ ...base, categoria: 'en-revision' });
    expect(revision.body.data.resumen).toMatchObject({ registradas: 3, pendientes: 3, enRevision: 1 });
    expect(ids(revision.body.data.registros)).toEqual([vieja.id]);
    expect(ids((await listar({ ...base, categoria: 'por-revisar' })).body.data.registros)).toEqual([reciente.id, media.id]);
    expect((await post('/operaciones', { ids: [vieja.id, reciente.id] })).body.error.code).toBe('revision_abierta');
    expect((await post('/operaciones', { ids: [vieja.id] })).body.data.id).toBe(abierta.id);
  });

  test('reconstruye el prefijo entre gestiones y bloquea escritura directa o de otra empresa', async () => {
    const idEmpresa = await crearEmpresa();
    const ds = await periodos(idEmpresa);
    const [otro] = await periodos(await crearEmpresa(), [[2025, 11]]);
    expect((await rutas.consultarSeleccion(idEmpresa, [ds[0].id], usuario)).total).toBe('100.01');
    await expect(rutas.abrir([ds[1].id], usuario)).rejects.toMatchObject({ code: 'periodo_anterior_pendiente' });
    await expect(rutas.abrir([ds[0].id, ds[2].id], usuario)).rejects.toMatchObject({ code: 'periodo_anterior_pendiente' });
    await expect(rutas.abrir([ds[0].id, otro.id], usuario)).rejects.toMatchObject({ code: 'empresa_distinta' });
    expect((await post('/' + ds[1].id + '/caso-excepcional', { revision: 0, excepcional: true, justificacion: 'QA' })).status).toBe(409);
    const op = await rutas.abrir(ids(ds).reverse(), usuario);
    expect(op.periodos.map(d => d.periodo)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(op.total).toBe('300.03');
    expect(op.periodos.every(d => !d.excepcional && d.requisitos.every(r => r.estadoRevision !== 'ACEPTADO'))).toBe(true);
    const recortada = await rutas.ajustar(op.id, { revision: op.revision, ids: ids(ds.slice(0, 2)) }, usuario);
    expect(recortada.total).toBe('200.02');
    await expect(rutas.ajustar(op.id, { revision: recortada.revision, ids: [ds[1].id] }, usuario)).rejects.toMatchObject({ code: 'periodo_anterior_pendiente' });
    expect((await post('/' + ds[1].id + '/verificaciones', { revision: 0, tipo: 'COT01', verificado: true })).status).toBe(409);
    expect((await post('/' + ds[1].id + '/verificaciones', { revision: 0, tipo: 'COT01', verificado: true, operacionId: op.id })).status).toBe(200);
    expect((await post('/' + ds[1].id + '/verificaciones', { revision: 1, tipo: 'COT01', verificado: false, operacionId: op.id, accion: 'RETIRAR', instancia: 'principal' })).status).toBe(409);
    expect((await rutas.detalle(op.id, usuario)).periodos.map(d => d.requisitos[0].estadoRevision)).toEqual(['EN_REVISION', 'ACEPTADO']);
  });

  test.each([['único', ['300.03']], ['múltiples', ['100.00', '100.00', '100.03']]])('cierra tres periodos con comprobante %s y recupera un solo recibo', async (_nombre, importes) => {
    const idEmpresa = await crearEmpresa();
    const ds = await periodos(idEmpresa, [[2025, 11], [2025, 12], [2026, 1], [2026, 2]]);
    let op = await rutas.abrir(ids(ds.slice(0, 3)), usuario);
    expect(op.cierre.impedimentos).toContain('Registre y acepte un comprobante de pago.');
    for (const monto of importes) op = await agregar(op, 'OP-' + randomUUID(), monto);
    expect(op.cierre.pendientes).toContain('2025-11 · Formulario COT-01: falta revisar.');
    await expect(rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario)).rejects.toMatchObject({ code: 'documentos_pendientes' });
    op = await revisar(op);
    expect(op.cierre).toEqual({ pendientes: [], impedimentos: [] });
    const revisionPortal = await require('./tiempo-real').revision(idEmpresa);
    const cierre = decidir(op, 'APROBADA');
    const resultados = await Promise.all([rutas.decidir(op.id, cierre, usuario), rutas.decidir(op.id, cierre, usuario)]);
    const numero = resultados[0].recibo.numero;
    expect(resultados[1].recibo.numero).toBe(numero);
    expect((await rutas.detalle(op.id, usuario))).toMatchObject({ cierre: null, recibo: { numero } });
    expect(resultados[0].recibo.datos.periodos.map(d => d.periodo)).toEqual(['2025-11', '2025-12', '2026-01']);
    expect(resultados[0].recibo.datos.pagado).toBe('300.03');
    expect(resultados[0].recibo.datos.pago.pagos).toHaveLength(importes.length);
    expect(await p.reciboGestion.count({ where: { operacionId: op.id } })).toBe(1);
    expect(await p.planillaSalarios.count({ where: { empresaId: idEmpresa, estado: 'APROBADA' } })).toBe(3);
    expect(await p.matrizControlAportes.count({ where: { empresaId: idEmpresa, estadoAporte: 'VIGENTE', montoAdeudado: '0.00' } })).toBe(3);
    for (const d of ds.slice(0, 3)) {
      const det = await gestion.detalle(d.id, usuario);
      expect(det.pagoVerificado).toMatchObject({ monto: '300.03' });
      expect(det.situacion.pago).not.toBe('Pago pendiente de acreditación');
      expect(det.requisitos.every(r => !r.aplica || r.estadoRevision === 'ACEPTADO')).toBe(true);
    }
    expect((await gestion.listar({ ambito: 'seguimiento', empresaId: idEmpresa }, usuario)).resumen)
      .toMatchObject({ registradas: 4, pendientes: 1, enRevision: 0, aprobadas: 3 });
    const pdf = await gestion.recuperarRecibo(ds[2].id, usuario);
    expect(pdf.numero).toBe(numero);
    expect((await require('pdf-lib').PDFDocument.load(pdf.contenido)).getPageCount()).toBe(importes.length > 1 ? 3 : 2);
    expect((await require('./recibos').documentoPropio(ds[2].codigo, idEmpresa)).numero).toBe(numero);
    const historialPortal = await require('./portal-integracion.service').historial(idEmpresa);
    expect(historialPortal.filter(f => f.decision?.recibo?.numero === numero).map(f => f.estado)).toEqual(['APROBADA', 'APROBADA', 'APROBADA']);
    expect(await require('./tiempo-real').revision(idEmpresa)).not.toBe(revisionPortal);
    expect((await rutas.consultarSeleccion(idEmpresa, [], usuario)).filas.map(d => d.declaracionId)).toEqual([ds[3].id]);
    const [{ suma }] = await p.$queryRaw`SELECT sum(total) AS suma FROM gestion_recibos_periodos WHERE numero = ${numero}`;
    expect(suma.toFixed(2)).toBe('300.03');
  });

  test('impide montos inválidos, duplicidad y diferencias de centavo y archiva números al retirar', async () => {
    const [d] = await periodos(await crearEmpresa(), [[2026, 1]]);
    let op = await rutas.abrir([d.id], usuario);
    op = await pago(op, { accion: 'AGREGAR' });
    const id = op.comprobantes[0].id, numero = '001-' + randomUUID();
    const aceptar = monto => pago(op, { accion: 'ACEPTAR', id, numero, monto, fechaPago: '2025-11-24' });
    for (const monto of ['-1.00', '0.00', '']) await expect(aceptar(monto)).rejects.toMatchObject({ status: expect.any(Number) });
    op = await aceptar('100.00');
    expect(op.financiera.diferencia).toBe('0.01');
    await expect(rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario)).rejects.toMatchObject({ code: 'pago_no_conciliado' });
    op = await aceptar('100.02');
    await expect(rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario)).rejects.toMatchObject({ code: 'pago_no_conciliado' });
    op = await pago(op, { accion: 'AGREGAR' });
    const segundo = op.comprobantes.find(c => c.id !== id);
    await expect(rutas.disponibilidad(op.id, { id: segundo.id, numero: numero.toUpperCase() }, usuario)).rejects.toMatchObject({ code: 'comprobante_duplicado' });
    await expect(pago(op, { accion: 'RECHAZAR', id, motivo: ' \t ' })).rejects.toMatchObject({ code: 'motivo_documental_requerido' });
    op = await pago(op, { accion: 'RECHAZAR', id, motivo: 'Fecha inconsistente' });
    expect(op.financiera.monto).toBe('0.00');
    op = await pago(op, { accion: 'RETIRAR', id });
    await expect(rutas.disponibilidad(op.id, { id: segundo.id, numero }, usuario)).rejects.toMatchObject({ code: 'comprobante_duplicado' });
  });

  test('la misma reserva no puede confirmarse en sesiones de empresas diferentes', async () => {
    const [[d1], [d2]] = [await periodos(await crearEmpresa(), [[2026, 1]]), await periodos(await crearEmpresa(), [[2026, 1]])];
    const ops = await Promise.all([d1, d2].map(d => rutas.abrir([d.id], usuario)));
    const listas = await Promise.all(ops.map(op => pago(op, { accion: 'AGREGAR' })));
    const numero = 'GLOBAL-' + randomUUID();
    const resultados = await Promise.allSettled(listas.map(op => pago(op, { accion: 'ACEPTAR', id: op.comprobantes[0].id, numero, monto: '100.01', fechaPago: '2025-11-24' })));
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find(r => r.status === 'rejected').reason.code).toBe('comprobante_duplicado');
    expect(await p.reservaComprobante.count({ where: { numero: numero.toUpperCase() } })).toBe(1);
  });

  test('revierte toda la decisión ante un fallo de emisión y permite confirmar y reimprimir una sola vez', async () => {
    const ds = await periodos(await crearEmpresa());
    let op = await rutas.abrir(ids(ds), usuario);
    op = await agregar(op, 'FALLO-' + randomUUID(), '300.03');
    op = await revisar(op);
    const cuerpo = decidir(op, 'APROBADA');
    const emision = jest.spyOn(require('./recibos'), 'emitirOperacion').mockRejectedValueOnce(new Error('Fallo de impresión simulado'));
    try { await expect(rutas.decidir(op.id, cuerpo, usuario)).rejects.toThrow('Fallo de impresión simulado'); }
    finally { emision.mockRestore(); }
    expect(await p.decisionGestion.count({ where: { operacionId: op.id } })).toBe(0);
    expect(await p.declaracionGestion.count({ where: { id: { in: ids(ds) }, estado: 'PENDIENTE' } })).toBe(3);
    const cierres = await Promise.allSettled([rutas.decidir(op.id, cuerpo, usuario), rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario)]);
    const resuelta = cierres.find(c => c.status === 'fulfilled').value;
    expect(cierres.filter(c => c.status === 'fulfilled')).toHaveLength(1);
    expect(cierres.find(c => c.status === 'rejected').reason.status).toBe(409);
    const excel = await gestion.recuperarRecibo(ds[1].id, usuario, false, 'xlsx');
    expect(excel.numero).toBe(resuelta.recibo.numero);
    expect(excel.contenido.subarray(0, 2).toString()).toBe('PK');
    await expect(rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario)).rejects.toMatchObject({ status: 409 });
    expect(await p.reciboGestion.count({ where: { operacionId: op.id } })).toBe(1);
  });

  test('mantiene el rechazo como obligación pendiente y exige justificación excepcional', async () => {
    const empresaId = await crearEmpresa();
    const ds = await periodos(empresaId, [[2025, 11], [2026, 1]]);
    let op = await rutas.abrir([ds[0].id], usuario);
    op = await revisar(op);
    await gestion.cambiarExcepcional(ds[0].id, { operacionId: op.id, revision: op.periodos[0].revision,
      excepcional: true, justificacion: '' }, usuario, true);
    await expect(rutas.decidir(op.id, decidir(op, 'RECHAZADA', 'Incumplimiento'), usuario)).rejects.toMatchObject({ code: 'explicacion_excepcional_requerida' });
    op = await rutas.detalle(op.id, usuario);
    await gestion.cambiarExcepcional(ds[0].id, { operacionId: op.id, revision: op.periodos[0].revision,
      excepcional: true, justificacion: 'Justificación QA' }, usuario, true);
    let d = (await rutas.detalle(op.id, usuario)).periodos[0];
    const instancia = randomUUID();
    d = await gestion.verificar(d.id, { revision: d.revision, operacionId: op.id, tipo: 'COT01', accion: 'AGREGAR', instancia, verificado: false }, usuario, true);
    await expect(rutas.decidir(op.id, decidir(op, 'RECHAZADA', 'Incumplimiento'), usuario)).rejects.toMatchObject({ code: 'documentos_pendientes' });
    await gestion.verificar(d.id, { revision: d.revision, operacionId: op.id, tipo: 'COT01', accion: 'RETIRAR', instancia, verificado: false }, usuario, true);
    await expect(rutas.decidir(op.id, decidir(op, 'RECHAZADA', ' \t '), usuario)).rejects.toMatchObject({ code: 'motivo_rechazo_requerido' });
    const final = await rutas.decidir(op.id, decidir(op, 'RECHAZADA', 'Inconsistencia bancaria'), usuario);
    expect(final.recibo).toBeNull();
    expect((await rutas.consultarSeleccion(empresaId, [], usuario)).filas[0]).toMatchObject({ estado: 'RECHAZADA', elegible: false });
    await expect(rutas.abrir([ds[1].id], usuario)).rejects.toMatchObject({ code: 'periodo_anterior_pendiente' });
  });

  test('respeta la deuda oficial con meses faltantes y conserva la evidencia del comprobante de su propia operación', async () => {
    const empresaId = await crearEmpresa();
    const [d] = await periodos(empresaId, [[2026, 2]]);
    await p.matrizControlAportes.create({ data: { empresaId, periodoGestion: 2025, periodoMes: 11, estadoAporte: 'EN_MORA',
      fechaVencimiento: new Date('2025-12-31'), montoAdeudado: '25.00' } });
    await expect(rutas.abrir([d.id], usuario)).rejects.toMatchObject({ code: 'periodo_anterior_pendiente',
      detalles: { cantidad: 1, anterior: { periodo: '2025-11', elegible: false } } });
    await p.matrizControlAportes.updateMany({ where: { empresaId }, data: { montoAdeudado: '0.00', estadoAporte: 'VIGENTE', fechaPago: new Date('2026-01-17') } });
    let op = await rutas.abrir([d.id], usuario);
    op = await agregar(op, 'EVID-' + randomUUID(), '100.01');
    const id = op.comprobantes[0].id;
    const url = `/gp/operaciones/${op.id}/comprobantes/${id}/evidencia`;
    const pdf = await require('pdf-lib').PDFDocument.create();
    pdf.addPage();
    const contenido = Buffer.from(await pdf.save());
    const cargar = (endpoint, revision, bytes = contenido) => request(app).post(endpoint).set('Authorization', 'Bearer ' + token)
      .field('revision', String(revision)).attach('archivo', bytes, 'deposito.pdf');
    expect((await cargar(url, op.revision, Buffer.from('%PDF-daño'))).status).toBe(400);
    const carga = await cargar(url, op.revision);
    expect(carga.status).toBe(200);
    expect(carga.body.data.comprobantes[0]).toMatchObject({ estado: 'EN_REVISION', adjunto: { nombre: 'deposito.pdf' } });
    expect(carga.body.data.financiera.monto).toBe('0.00');
    expect((await request(app).get(url).set('Authorization', 'Bearer ' + token)).headers['content-type']).toContain('application/pdf');
    expect((await request(app).get(url.replace(id, randomUUID())).set('Authorization', 'Bearer ' + token)).status).toBe(404);
    expect((await request(app).get(url)).status).toBe(401);
    op = await rutas.detalle(op.id, usuario);
    expect((await cargar(url, op.revision)).body.data.revision).toBe(op.revision);
    expect(await p.evidenciaOperacionGestion.count({ where: { comprobanteId: id } })).toBe(1);
    op = await pago(op, { accion: 'AGREGAR' });
    const segundo = op.comprobantes.find(c => c.id !== id);
    const repetido = await cargar(url.replace(id, segundo.id), op.revision);
    expect(repetido.status).toBe(409);
    expect(repetido.body.error.code).toBe('evidencia_pago_duplicada');
    await expect(pago(op, { accion: 'ACEPTAR', id: segundo.id, numero: 'OTRO-' + randomUUID(), monto: '10.00',
      fechaPago: '2025-11-24', evidencia: op.comprobantes.find(c => c.id === id).evidencia })).rejects.toMatchObject({ status: 422 });
    op = await pago(op, { accion: 'RETIRAR', id: segundo.id });
    const { nombre, mime, sha256, usuarioId } = await p.evidenciaOperacionGestion.findUnique({ where: { id: op.comprobantes[0].evidencia } });
    const averiada = await p.evidenciaOperacionGestion.create({ data: { comprobanteId: id, nombre, mime, sha256, usuarioId,
      contenido: Buffer.from('PDF dañado') } });
    await p.comprobanteOperacionGestion.update({ where: { id }, data: { evidencia: averiada.id } });
    expect((await request(app).get(url).set('Authorization', 'Bearer ' + token)).status).toBe(422);
    await expect(pago(op, { accion: 'ACEPTAR', id, numero: op.comprobantes[0].numero, monto: '100.01', fechaPago: '2025-11-24' }))
      .rejects.toMatchObject({ code: 'evidencia_pago_ilegible' });
    const reparacion = await cargar(url, op.revision);
    expect(reparacion.status).toBe(200);
    op = reparacion.body.data;
    expect(op.comprobantes[0].evidencia).not.toBe(averiada.id);
    op = await pago(op, { accion: 'ACEPTAR', id, numero: op.comprobantes[0].numero, monto: '100.01', fechaPago: '2025-11-24', evidencia: op.comprobantes[0].evidencia });
    op = await revisar(op);
    const cerrada = await rutas.decidir(op.id, decidir(op, 'APROBADA'), usuario);
    expect(cerrada.recibo.datos.periodos).toHaveLength(1);
    expect(await p.reciboGestion.count({ where: { operacionId: op.id } })).toBe(1);
  });
});
