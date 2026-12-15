jest.mock('../../services/ufv.service', () => ({ consultarRango: jest.fn() }));
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;
suite('Regresión conjunta: seguridad, dinero, documentos y concurrencia', () => {
  const request = require('supertest');
  const crypto = require('crypto');
  const { PDFDocument } = require('pdf-lib');
  const ufv = require('../../services/ufv.service');
  let base, p, app, admin, seq = 940100;
  const hoy = require('./reglas').diaBolivia();
  const anterior = new Date(`${hoy.slice(0, 7)}-01T12:00:00Z`); anterior.setUTCMonth(anterior.getUTCMonth() - 1);
  const gestion = anterior.getUTCFullYear(), mes = anterior.getUTCMonth() + 1;
  const worker = { ci: 'QA-001', apellidosNombres: 'Trabajadora de prueba', sexo: 'F', fechaNacimiento: '1990-01-01', fechaIngreso: '2020-01-02',
    paisNacionalidad: 'Bolivia', cargo: 'QA', tipoPersonal: 'PERMANENTE', horasDia: 4, diasPagados: 30, haberBasico: 2500, bonoAntiguedad: 100, bonoProduccion: 500, trabajoExtraordinario: 100, totalGanado: 3200 };
  const body = (extra = {}) => ({ gestion, mes, fechaPago: hoy, regionalMora: 'REGIONAL LA PAZ', presentar: true,
    claveOperacion: crypto.randomUUID(), trabajadores: [{ ...worker }],
    representantePagador: { tipo: 'OTRO', nombre: 'Responsable Ficticio QA', documento: '940001' }, ...extra });
  const cab = t => ({ Authorization: `Bearer ${t}` });
  beforeAll(async () => {
    base = await require('./base-pruebas').preparar({ tablasAdicionales: ['sanciones_planilla'] }); p = base.p;
    await p.rol.create({ data: { id: 940001, codigo: 'admin', nombre: 'QA' } });
    await p.usuario.create({ data: { id: 940001, nombre: 'Revisor', apellido: 'QA', usuario: 'seguridad_qa', email: 'seguridad@example.invalid', passwordHash: 'NO_LOGIN', rolId: 940001 } });
    admin = require('jsonwebtoken').sign({ sub: 940001, rolCodigo: 'admin' }, require('../../config/env').jwtSecret);
    app = require('express')(); app.use(require('express').json());
    const routes = require('../cotizaciones/cotizaciones.routes');
    app.use('/api/portal-empleador', routes.portalEmpleador); app.use('/api/cotizaciones', routes.general);
    app.use(require('../../middleware/error-handler').errorHandler);
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });
  beforeEach(() => ufv.consultarRango.mockImplementation(async (desde, hasta) => {
    const registros = [];
    for (let f = new Date(desde); f <= new Date(hasta); f.setUTCDate(f.getUTCDate() + 1)) registros.push({ fecha: f.toISOString().slice(0, 10), valor: 3 });
    return { registros, ultimaFechaDisponible: hasta };
  }));
  async function empresa() {
    const id = ++seq;
    await p.empresa.create({ data: { id, razonSocial: `Empresa QA ${id}`, nit: `NIT-QA-${id}`, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: anterior } });
    await p.accesoPortal.create({ data: { empresaId: id, numeroPatronal: `PATRONAL-${id}`, passwordHash: await require('bcrypt').hash('ClaveUnicaDeQA!', 4), debeCambiarPassword: false } });
    return { id, token: require('jsonwebtoken').sign({ sub: `empleador-${id}`, empresaId: id, version: 1, rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret, { audience: 'portal-empleador' }) };
  }
  const login = (id, contrasena, extra = {}) => request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: `PATRONAL-${id}`, contrasena, ...extra });
  const portal = (e, method, ruta, datos) => request(app)[method](`/api/portal-empleador${ruta}`).set(cab(e.token)).send(datos);
  const verificaciones = new Map();
  async function declarar(e, datos = body()) {
    const ruta = `/empresas/${e.id}/declarar-en-linea`;
    if (!datos.presentar) return portal(e, 'post', ruta, datos);
    if (!verificaciones.has(datos.claveOperacion)) verificaciones.set(datos.claveOperacion, portal(e, 'post', ruta, {
      accion: 'verificar', periodo: datos, seleccion: [{ gestion: datos.gestion, mes: datos.mes }], anteriores: [],
    }));
    const verificacion = await verificaciones.get(datos.claveOperacion);
    if (verificacion.status !== 201) return verificacion;
    return portal(e, 'post', ruta, { ...datos, conformidad: true, verificacion: verificacion.body.data.verificacion });
  }
  const interno = (method, ruta, datos) => request(app)[method](`/api/cotizaciones/gestion-planillas${ruta}`).set(cab(admin)).send(datos);
  async function expediente(e, datos = body()) {
    const res = await declarar(e, datos); expect(res.status).toBe(201);
    const d = await interno('get', `/buscar?codigo=${res.body.data.codigoTramite}`); expect(d.status).toBe(200);
    return d.body.data;
  }
  async function verificar(d) {
    const baseOperacion = (await interno('post', '/operaciones', { ids: [d.id] })).body.data;
    for (const requisito of baseOperacion.periodos[0].requisitos.filter(r => r.aplica)) {
      const res = await interno('post', `/${d.id}/verificaciones`, { revision: d.revision, operacionId: baseOperacion.id,
        tipo: requisito.tipo, verificado: true, pago: { comprobante: `GESTORA-${d.id}` } });
      expect(res.status).toBe(200); d = res.body.data;
    }
    const ruta = `/operaciones/${baseOperacion.id}`;
    const inicial = (await interno('post', ruta + '/comprobantes', { revision: baseOperacion.revision, accion: 'AGREGAR' })).body.data;
    const pagada = await interno('post', ruta + '/comprobantes', { revision: inicial.revision, accion: 'ACEPTAR',
      id: inicial.comprobantes[0].id, numero: `QA-${d.id}`, fechaPago: hoy, monto: d.total });
    expect(pagada.status).toBe(200);
    const op = pagada.body.data;
    const preliminar = await interno('post', ruta + '/recibos/vista-previa', { revision: op.revision });
    expect(preliminar.body).toHaveProperty('data.confirmacion');
    return { op, ruta, confirmacion: preliminar.body.data.confirmacion };
  }
  const aprobar = ({ op, ruta, confirmacion }, claveOperacion, motivo = '') => interno('post', ruta + '/decision', {
    revision: op.revision, tipo: 'APROBADA', motivo, confirmado: true, claveOperacion, revisionRecibos: confirmacion,
  });
  const decidir = (d, tipo = 'APROBADA', claveOperacion = crypto.randomUUID()) => interno('post', `/${d.id}/decision`, { revision: d.revision, tipo, motivo: tipo === 'RECHAZADA' ? 'Corregir nómina' : '', confirmado: true, claveOperacion });

  test('rechaza claves universales, NIT parcial, contraseña vacía y cambios falsos', async () => {
    const e = await empresa();
    expect((await login(e.id, 'ClaveUnicaDeQA!')).status).toBe(200);
    for (const clave of ['', '123456', '12345678', 'Csc2026*']) expect((await login(e.id, clave)).status).toBe(401);
    expect((await login(e.id, '', { numeroPatronal: '', nit: `NIT-QA-${e.id}` })).status).toBe(401);
    expect((await login(e.id, 'ClaveUnicaDeQA!', { numeroPatronal: '', nit: 'NIT-QA-' })).status).toBe(401);
    const bad = await portal(e, 'post', '/cambiar-password', { passwordActual: 'Incorrecta!', passwordNuevo: 'ClaveNuevaDeQA!' });
    expect(bad.status).toBe(403); expect((await login(e.id, 'ClaveNuevaDeQA!')).status).toBe(401);
    const ok = await portal(e, 'post', '/cambiar-password', { passwordActual: 'ClaveUnicaDeQA!', passwordNuevo: 'ClaveNuevaDeQA!' });
    expect(ok.status).toBe(200); expect(ok.body.data.token).toBeTruthy();
    expect((await portal(e, 'get', `/empresas/${e.id}/mis-declaraciones`)).status).toBe(401);
    expect((await login(e.id, '12345678')).status).toBe(401);
    expect((await login(e.id, 'ClaveNuevaDeQA!')).status).toBe(200);
  });

  test('doce empresas declaran simultáneamente sin colisiones de NTC', async () => {
    // Las sesiones de fixture no consumen intentos del endpoint de autenticación.
    const empresas = [];
    for (let n = 0; n < 12; n++) empresas.push(await empresa());
    const respuestas = await Promise.all(empresas.map(e => declarar(e)));
    expect(respuestas.map(r => r.status)).toEqual(Array(12).fill(201));
    expect(new Set(respuestas.map(r => r.body.data.codigoTramite)).size).toBe(12);
  }, 30000);

  test('reintento devuelve el original incluso si UFV deja de responder; contenido distinto se rechaza', async () => {
    const e = await empresa(), datos = body();
    const primero = await declarar(e, datos); expect(primero.status).toBe(201);
    ufv.consultarRango.mockRejectedValue(new Error('Proveedor fuera de servicio'));
    const repetido = await declarar(e, datos); expect(repetido.status).toBe(201);
    expect(repetido.body.data).toEqual(primero.body.data);
    expect((await declarar(e, { ...datos, trabajadores: [{ ...worker, haberBasico: 5000 }] })).status).toBe(409);
    expect(await p.declaracionGestion.count({ where: { empresaId: e.id } })).toBe(1);
  });

  test('doble envío simultáneo del portal devuelve el mismo expediente sin duplicarlo', async () => {
    const e = await empresa(), datos = body();
    const respuestas = await Promise.all([declarar(e, datos), declarar(e, datos)]);
    expect(respuestas.map(r => r.status)).toEqual([201, 201]);
    expect(respuestas[0].body.data).toEqual(respuestas[1].body.data);
    expect(await p.declaracionGestion.count({ where: { empresaId: e.id } })).toBe(1);
  });

  test('doble decisión simultánea recupera el mismo recibo y rechaza cambios de contenido', async () => {
    const e = await empresa(), d = await expediente(e), operacion = await verificar(d), clave = crypto.randomUUID();
    const respuestas = await Promise.all([aprobar(operacion, clave), aprobar(operacion, clave)]);
    expect(respuestas.map(r => r.status)).toEqual([200, 200]);
    expect(respuestas[0].body.data.recibo.numero).toBe(respuestas[1].body.data.recibo.numero);
    expect(await p.reciboGestion.count({ where: { decision: { declaracionId: d.id } } })).toBe(1);
    const alterada = await aprobar(operacion, clave, 'Otro contenido');
    expect(alterada.status).toBe(409);
  });

  test('rechazo permite rectificar sin modificar original; un reintento antiguo conserva su NTC', async () => {
    const e = await empresa(), datos = body(); let d = await expediente(e, datos);
    for (const r of d.requisitos.filter(requisito => requisito.aplica)) {
      const respuesta = await interno('post', `/${d.id}/verificaciones`, { revision: d.revision, tipo: r.tipo,
        verificado: false, inconsistencia: true, observaciones: 'La documentación requiere corrección' });
      expect(respuesta.status).toBe(200);
      d = respuesta.body.data;
    }
    expect((await decidir(d, 'RECHAZADA')).status).toBe(200);
    const periodos = (await portal(e, 'get', `/empresas/${e.id}/periodos-sugeridos`)).body.data;
    expect(periodos.periodoSugerido.estadoPeriodo).toBe('RECHAZADA');
    const fuente = await p.planillaSalarios.findFirst({ where: { empresaId: e.id } });
    const nueva = await declarar(e, body({ versionPortal: fuente.versionPortal, trabajadores: [{ ...worker, bonoProduccion: 600, totalGanado: 3300 }] }));
    expect(nueva.status).toBe(201); expect(nueva.body.data.codigoTramite).not.toBe(d.codigo);
    const original = (await interno('get', `/${d.id}`)).body.data;
    expect(original.estado).toBe('RECHAZADA'); expect(original.datos.portal.trabajadores[0].bonoProduccion).toBe(500);
    const documentos = await interno('get', `/${d.id}/documentos-portal`);
    expect(documentos.status).toBe(200);
    expect(documentos.body.data).toMatchObject({ codigo: d.codigo, gestion, mes, portal: { empresa: { id: e.id }, trabajadores: [{ bonoProduccion: 500 }] } });
    expect((await request(app).get(`/api/cotizaciones/gestion-planillas/${d.id}/documentos-portal`).set(cab(e.token))).status).toBe(403);
    const historial = (await portal(e, 'get', `/empresas/${e.id}/mis-declaraciones`)).body.data;
    expect(historial).toHaveLength(2); expect(historial.filter(x => x.editableEnPortal)).toHaveLength(0);
    expect((await declarar(e, datos)).body.data.codigoTramite).toBe(d.codigo);
    await expect(p.decisionGestion.update({ where: { declaracionId: d.id }, data: { motivo: 'Alterado' } })).rejects.toThrow('inmutable');
  });

  test('solo el pago exacto permite aprobar y emitir recibo; rechaza diferencias de un centavo y pago cero', async () => {
    const e = await empresa(); const inicial = await expediente(e);
    for (const monto of ['329.99', '330.01', '0.00']) {
      const respuesta = await interno('post', '/'+inicial.id+'/verificaciones', {
        revision: inicial.revision, tipo: 'PAGO', verificado: true, pago: { comprobante: 'QA', fechaPago: hoy, monto },
      });
      expect(respuesta.status).toBe(422);
    }
    expect((await decidir(inicial)).status).toBe(422);
    expect(await p.decisionGestion.findUnique({ where: { declaracionId: inicial.id } })).toBeNull();
    const d = inicial, operacion = await verificar(inicial);
    const clave = crypto.randomUUID();
    const aprobada = await aprobar(operacion, clave);
    expect(aprobada.status).toBe(200);
    expect(aprobada.body.data.recibo.datos.saldo).toBe('0.00');
    expect(aprobada.body.data.recibo.numeroComplementaria).toBeNull();
    expect((await aprobar(operacion, clave)).body.data.recibo.numero).toBe(aprobada.body.data.recibo.numero);
    expect((await portal(e, 'get', '/tramites/'+d.codigo+'/recibo')).status).toBe(200);
    expect((await portal(e, 'get', '/tramites/'+d.codigo+'/complementaria')).status).toBe(404);
    const ajena = await empresa();
    expect((await portal(ajena, 'get', '/tramites/'+d.codigo+'/recibo')).status).toBe(404);
    const registro = await p.reciboGestion.findFirst({ where: { decision: { declaracionId: d.id } } });
    expect((await PDFDocument.load(registro.contenido)).getPageCount()).toBeGreaterThan(0);
    require('./recibos').verificarSello(registro);
    expect(() => require('./recibos').verificarSello({ ...registro, datos: { ...registro.datos, saldo: '1.00' } })).toThrow('integridad');
    await expect(p.reciboGestion.update({ where: { id: registro.id }, data: { total: 1 } })).rejects.toThrow('original');
    expect((await p.planillaSalarios.findFirst({ where: { empresaId: e.id } })).estado).toBe('APROBADA');
    const m = await p.matrizControlAportes.findFirst({ where: { empresaId: e.id } }); expect(m.estadoAporte).toBe('VIGENTE'); expect(Number(m.montoAdeudado)).toBe(0);
    expect((await portal(e, 'get', `/empresas/${e.id}/mis-declaraciones`)).body.data[0].estado).toBe('APROBADA');
  });

  test('la ruta anterior de ventanilla comparte la reserva de Gestión de Planillas', async () => {
    const e = await empresa(), otra = await empresa();
    const d = await expediente(e);
    const codigo = '000-VENTANILLA-QA';
    expect((await interno('post', `/${d.id}/verificaciones`, { revision: d.revision, tipo: 'PAGO', verificado: true,
      pago: { comprobante: codigo, fechaPago: hoy, monto: d.total } })).status).toBe(200);
    const legada = await p.planillaSalarios.create({ data: { empresaId: otra.id, periodoGestion: gestion, periodoMes: mes,
      fechaPresentacion: new Date(hoy), numeroEmpleados: 1, tipoPlanilla: 'ACTIVO_10', estado: 'PRESENTADA', totalAporte: '330.00',
      detalles: { create: { ciTrabajador: 'QA-LEGADO', nombreTrabajador: 'Persona QA', totalGanado: '3300.00', haberBasico: '3300.00',
        montoAporte: '330.00', porcentajeAporte: '10.00', baseCalculo: '3300.00' } } } });
    const intentar = comprobante => request(app).post(`/api/cotizaciones/planillas/${legada.id}/aprobar-ventanilla`).set(cab(admin))
      .send({ montoDepositado: '330.00', nroComprobante: comprobante });
    const repetido = await intentar(' 000-ventanilla-qa ');
    expect(repetido.status).toBe(409);
    expect(repetido.body.error.code).toBe('comprobante_duplicado');
    expect((await p.planillaSalarios.findUnique({ where: { id: legada.id } })).estado).toBe('PRESENTADA');
    expect((await intentar('001-VENTANILLA-QA')).status).toBe(200);
    expect(await p.reservaComprobante.count({ where: { numero: '001-VENTANILLA-QA' } })).toBe(1);
  });

  test('clonación conserva identidad y todos los conceptos salariales; nivelación correcta', async () => {
    const e = await empresa(); const r = await declarar(e); expect(r.body.data.totales.totalConsolidadoAporte).toBe(400);
    const next = new Date(anterior); next.setUTCMonth(next.getUTCMonth() + 1);
    const clone = await portal(e, 'get', `/empresas/${e.id}/autogenerar-planilla?gestion=${next.getUTCFullYear()}&mes=${next.getUTCMonth() + 1}`);
    expect(clone.status).toBe(200); expect(clone.body.data.trabajadores[0]).toMatchObject({ ...worker, fechaNacimiento: '01/01/1990', fechaIngreso: '02/01/2020' });
  });

  test('navegador no reduce recargos ni sustituye parámetros institucionales', async () => {
    const e = await empresa(); const prev = new Date(anterior); prev.setUTCMonth(prev.getUTCMonth() - 2);
    const datos = body({ gestion: prev.getUTCFullYear(), mes: prev.getUTCMonth() + 1 });
    const normal = await portal(e, 'post', '/liquidacion/previsualizar', datos);
    const alterada = await portal(e, 'post', '/liquidacion/previsualizar', { ...datos, salarioCotizableUltimaPlanilla: 0, tasaInteresAnualMora: 0.0000001, gastosJudicialesMora: 999 });
    expect(normal.status).toBe(200); expect(alterada.status).toBe(200);
    expect(alterada.body.data.resultado).toEqual(normal.body.data.resultado);
  });
});
