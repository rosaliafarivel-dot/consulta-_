jest.mock('../../services/ufv.service', () => ({ consultarRango: jest.fn().mockResolvedValue({ registros: [], ultimaFechaDisponible: null }) }));
// Fechas de pago anteriores al vencimiento: el motor real no requiere UFV de prueba.
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;
suite('Portal y Gestión: API autenticada, persistencia y sincronización real', () => {
  let base, p, app, servidor, url, token, tokenOtra, tokenAdmin, servicio, empresa;
  const request = require('supertest'), crypto = require('crypto');
  const clave = () => crypto.randomUUID();
  const cabecera = t => ({ Authorization: `Bearer ${t}` });
  const payload = (mes, extra = {}) => ({ gestion: 2026, mes, fechaPago: `2026-${String(mes).padStart(2, '0')}-20`,
    trabajadores: [{ ciTrabajador: 'QA-1', nombreTrabajador: 'Trabajador de prueba aislada', haberBasico: 2500, totalGanado: 2500, cargo: 'Prueba' }],
    presentar: true, claveOperacion: clave(), ...extra });
  beforeAll(async () => {
    base = await require('./base-pruebas').preparar(); p = base.p;
    await p.rol.create({ data: { id: 920001, codigo: 'admin', nombre: 'QA' } });
    await p.usuario.create({ data: { id: 920001, nombre: 'Revisor', apellido: 'Prueba', usuario: 'portal_qa', email: 'portal-qa@example.invalid', passwordHash: 'NO_LOGIN', rolId: 920001 } });
    const passwordHash = await require('bcrypt').hash('AccesoDePrueba123!', 4);
    for (const id of [920001, 920002]) {
      await p.empresa.create({ data: { id, razonSocial: `Empresa de prueba aislada ${id}`, nit: `QA-${id}`, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: new Date('2026-01-01') } });
      await p.accesoPortal.create({ data: { empresaId: id, numeroPatronal: `QA-${id}`, passwordHash, debeCambiarPassword: false } });
    }
    const express = require('express'); app = express(); app.use(express.json());
    const routers = require('../cotizaciones/cotizaciones.routes');
    app.use('/api/portal-empleador', routers.portalEmpleador); app.use('/api/cotizaciones', routers.general);
    app.use(require('../../middleware/error-handler').notFoundHandler); app.use(require('../../middleware/error-handler').errorHandler);
    servidor = await new Promise(resolve => { const s = app.listen(0, '127.0.0.1', () => resolve(s)); });
    url = `http://127.0.0.1:${servidor.address().port}`;
    const a = await request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: 'QA-920001', contrasena: 'AccesoDePrueba123!' });
    expect(a.status).toBe(200); token = a.body.data.token; empresa = a.body.data.empresa;
    tokenOtra = (await request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: 'QA-920002', contrasena: 'AccesoDePrueba123!' })).body.data.token;
    tokenAdmin = require('jsonwebtoken').sign({ sub: 920001, rolCodigo: 'admin' }, require('../../config/env').jwtSecret);
    servicio = require('./gestion.service');
  }, 60000);
  afterAll(async () => { if (servidor) { servidor.closeAllConnections(); await new Promise(r => servidor.close(r)); } if (base) await base.cerrar(); });
  const declarar = (mes, extra) => request(app).post('/api/portal-empleador/empresas/920001/declarar-en-linea').set(cabecera(token)).send(payload(mes, extra));
  async function completar(id) {
    let d = await servicio.detalle(id, { id: 920001 });
    for (const r of d.requisitos.filter(r => r.aplica)) {
      d = await servicio.verificar(id, { revision: d.revision, tipo: r.tipo, verificado: true,
        pago: { banco: 'Banco de prueba', comprobante: `QA-${d.id}-${r.tipo}`, fechaPago: '2026-01-20', fechaPresencial: '2026-11-12', monto: d.total } }, { id: 920001 });
    }
    return d;
  }
  async function revisarParaRechazo(id) {
    const usuario = { id: 920001 };
    let d = await servicio.detalle(id, usuario);
    for (const r of d.requisitos.filter(requisito => requisito.aplica)) {
      d = await servicio.verificar(id, { revision: d.revision, tipo: r.tipo, verificado: false,
        inconsistencia: true, observaciones: 'La documentación requiere corrección' }, usuario);
    }
    return d;
  }
  test('no hay autenticación ficticia, acceso anónimo ni cruce entre empresas', async () => {
    expect((await request(app).post('/api/portal-empleador/auth').send({ nit: 'desconocido', contrasena: '12345678' })).status).toBe(401);
    expect((await request(app).get('/api/portal-empleador/empresas/920001/mis-declaraciones')).status).toBe(401);
    expect((await request(app).get('/api/portal-empleador/empresas/920001/mis-declaraciones').set(cabecera(tokenOtra))).status).toBe(403);
    expect((await request(app).post('/api/portal-empleador/declarar-en-linea').set(cabecera(token)).send({ empresaId: 920002 })).status).toBe(403);
    expect((await request(app).get('/api/cotizaciones/gestion-planillas/declaraciones').set(cabecera(token))).status).toBe(403);
    expect((await request(app).get('/api/portal-empleador/empresas-demo').set(cabecera(token))).status).toBe(404);
    expect((await request(app).get('/api/portal-empleador/empresas/920001/autogenerar-planilla?gestion=2026&mes=1').set(cabecera(token))).body.data.trabajadores).toEqual([]);
  });
  test('borrador real consultable en historial, excluido del dashboard y sin fecha de recepción inventada', async () => {
    const r = await declarar(1, { presentar: false }); expect(r.status).toBe(201);
    expect(r.body.data.pls_estado).toBe('BORRADOR'); expect(r.body.data.presentadaEn).toBeNull();
    expect(await p.declaracionGestion.count()).toBe(0);
    const h = await servicio.listar({ empresaId: 920001 }, { id: 920001 });
    expect(h.registros).toHaveLength(1); expect(h.registros[0].estado).toBe('BORRADOR'); expect(h.registros[0].recibidoEn).toBeNull();
    expect((await servicio.listar({}, { id: 920001 })).resumen.pendientes).toBe(0);
  });
  test('presentación formal conserva identidad, montos y horas; reintentos no duplican ni sobrescriben', async () => {
    const borrador = await p.planillaSalarios.findFirst({ where: { empresaId: 920001, periodoMes: 1 } });
    const body = payload(1, { versionPortal: borrador.versionPortal });
    const enviar = () => request(app).post('/api/portal-empleador/empresas/920001/declarar-en-linea').set(cabecera(token)).send(body);
    const primero = await enviar(); expect(primero.status).toBe(201);
    const repetido = await enviar(); expect(repetido.status).toBe(201); expect(repetido.body.data.codigoTramite).toBe(primero.body.data.codigoTramite);
    expect(await p.declaracionGestion.count()).toBe(1);
    const d = await servicio.buscar(primero.body.data.codigoTramite, { id: 920001 });
    expect(d.total).toBe(Number(primero.body.data.importeTotalACancelar).toFixed(2));
    expect(d.datos).toMatchObject({ razonSocial: empresa.razonSocial, codigoPatronal: empresa.numeroPatronal, dependientes: 1, horaPresentacionDisponible: true, horaRecepcionDisponible: true });
    expect(d.recibidoEn).toBe(d.datos.presentadoEn); expect(d.estado).toBe('PENDIENTE');
    expect((await declarar(1, { versionPortal: 99 })).status).toBe(409);
    const original = await p.planillaSalarios.findUnique({ where: { id: borrador.id } });
    await expect(p.planillaSalarios.update({ where: { id: original.id }, data: { totalAporte: '1.00' } })).rejects.toThrow('inmutable');
  });
  test('dos presentaciones simultáneas confirman un solo expediente', async () => {
    const body = payload(2);
    const enviar = () => request(app).post('/api/portal-empleador/empresas/920001/declarar-en-linea').set(cabecera(token)).send(body);
    const rs = await Promise.all([enviar(), enviar()]); expect(rs.map(r => r.status)).toEqual([201, 201]);
    expect(rs[0].body.data.codigoTramite).toBe(rs[1].body.data.codigoTramite);
    expect(await p.declaracionGestion.count({ where: { periodo: '2026-02' } })).toBe(1);
  });
  test('aprobación documental llega al portal con recibo y sin auditoría interna', async () => {
    const d0 = await p.declaracionGestion.findFirst({ where: { periodo: '2026-01' } }); const d = await completar(d0.id);
    const r = await request(app).post(`/api/cotizaciones/gestion-planillas/${d.id}/decision`).set(cabecera(tokenAdmin)).send({ revision: d.revision, tipo: 'APROBADA', motivo: '', confirmado: true, claveOperacion: clave() });
    expect(r.status).toBe(200); expect(await p.documentoGestion.count({ where: { declaracionId: d.id } })).toBe(0);
    expect(await p.reciboGestion.count()).toBe(1);
    const h = (await request(app).get('/api/portal-empleador/empresas/920001/mis-declaraciones').set(cabecera(token))).body.data.find(p => p.codigoTramite === d.codigo);
    expect(h.estado).toBe('APROBADA'); expect(h.decision.fecha).toBe(r.body.data.decision.fecha);
    expect(h.decision.funcionario).toBeUndefined(); expect(h.decision.checklist).toBeUndefined();
    expect((await request(app).post(`/api/cotizaciones/gestion-planillas/${d.id}/documentos`).set(cabecera(tokenAdmin)).send({})).status).toBe(404);
    expect((await request(app).post(`/api/cotizaciones/gestion-planillas/${d.id}/recibo`).set(cabecera(tokenAdmin)).send({})).status).toBe(200);
    const recibo = await p.reciboGestion.findFirst({ where: { decision: { declaracionId: d.id } } });
    expect(recibo.datos.af06).toMatchObject({ salario: '2500.00', general: '250.00', nivelacion: '80.00', trabajadores: 1 });
    const excel = await request(app).get(`/api/cotizaciones/gestion-planillas/${d.id}/recibo.xlsx`).set(cabecera(tokenAdmin)).buffer(true).parse((res, cb) => {
      const partes = []; res.on('data', parte => partes.push(parte)); res.on('end', () => cb(null, Buffer.concat(partes)));
    });
    expect(excel.status).toBe(200);
    expect(excel.headers['content-type']).toContain('spreadsheetml.sheet');
    const w = new (require('exceljs').Workbook)(); await w.xlsx.load(excel.body);
    expect(w.worksheets[0].getCell('L13').value).toBe(2500);
    expect((await request(app).get(`/api/cotizaciones/gestion-planillas/${d.id}/recibo.xlsx`).set(cabecera(tokenOtra))).status).toBe(403);
    expect((await request(app).get(`/api/cotizaciones/gestion-planillas/${d.id}/recibo.xlsx`)).status).toBe(401);
  });
  test('rechazo muestra motivo y hora exclusivamente a su empresa, y queda inmutable', async () => {
    const origen = await p.declaracionGestion.findFirst({ where: { periodo: '2026-02' } });
    const d = await revisarParaRechazo(origen.id);
    const motivo = 'Comprobante de pago no presentado.';
    const r = await servicio.decidir(d.id, { revision: d.revision, tipo: 'RECHAZADA', motivo, confirmado: true, claveOperacion: clave() }, { id: 920001 });
    const h = (await request(app).get(`/api/portal-empleador/tramites/${d.codigo}`).set(cabecera(token))).body.data;
    expect(h.estado).toBe('RECHAZADA'); expect(h.decision).toMatchObject({ motivo, fecha: r.decision.fecha });
    expect((await request(app).get(`/api/portal-empleador/tramites/${d.codigo}`).set(cabecera(tokenOtra))).status).toBe(404);
    expect((await request(app).post(`/api/cotizaciones/gestion-planillas/${d.id}/decision`).set(cabecera(token)).send({ tipo: 'APROBADA' })).status).toBe(403);
    const fuente = await p.planillaSalarios.findUnique({ where: { id: d.planillaId } });
    const corregida = await declarar(2, { versionPortal: fuente.versionPortal });
    expect(corregida.status).toBe(201);
    expect(corregida.body.data.codigoTramite).not.toBe(d.codigo);
    expect((await servicio.detalle(d.id, { id: 920001 })).estado).toBe('RECHAZADA');

  });
  test('SSE simultáneo, revisión durable y recuperación tras desconexión', async () => {
    const abrir = async (ruta, t) => {
      const abort = new AbortController(); const r = await fetch(url + ruta, { headers: cabecera(t), signal: abort.signal });
      expect(r.status).toBe(200); const reader = r.body.getReader(); let buffer = '';
      const siguiente = async () => {
        const plazo = setTimeout(() => abort.abort(), 8000);
        try { while (true) {
          const n = buffer.indexOf('\n\n');
          if (n >= 0) { const evento = buffer.slice(0, n); buffer = buffer.slice(n + 2); if (evento.startsWith('event: cambio')) return JSON.parse(evento.split('data: ')[1]).revision; continue; }
          const parte = await reader.read(); if (parte.done) throw Error('Canal cerrado'); buffer += Buffer.from(parte.value).toString();
        } } finally { clearTimeout(plazo); }
      };
      return { siguiente, cerrar: () => abort.abort() };
    };
    const gestion = await abrir('/api/cotizaciones/gestion-planillas/eventos', tokenAdmin);
    const portal = await abrir('/api/portal-empleador/eventos', token);
    const inicial = await gestion.siguiente(); await portal.siguiente();
    try {
      expect((await declarar(3)).status).toBe(201);
      expect(await gestion.siguiente()).not.toBe(inicial);
      const antes = await portal.siguiente(); portal.cerrar();
      const origen = await p.declaracionGestion.findFirst({ where: { periodo: '2026-03' } });
      const d = await revisarParaRechazo(origen.id);
      await servicio.decidir(d.id, { revision: d.revision, tipo: 'RECHAZADA', motivo: 'Documento observado', confirmado: true, claveOperacion: clave() }, { id: 920001 });
      const reconectado = await abrir('/api/portal-empleador/eventos', token);
      try { expect(await reconectado.siguiente()).not.toBe(antes); } finally { reconectado.cerrar(); }
      expect((await request(app).get(`/api/portal-empleador/tramites/${d.codigo}`).set(cabecera(token))).body.data.estado).toBe('RECHAZADA');
      expect(await p.declaracionGestion.count({ where: { periodo: '2026-03' } })).toBe(1);
    } finally { gestion.cerrar(); portal.cerrar(); }
  });
  test('históricos conservan fecha y código, no se duplican ni se verifican automáticamente', async () => {
    await p.planillaSalarios.create({ data: { empresaId: 920002, periodoGestion: 2025, periodoMes: 10, tipoPlanilla: 'ACTIVO_10', fechaPresentacion: new Date('2025-11-12'), numeroEmpleados: 1, totalAporte: 330, estado: 'PRESENTADA', observaciones: 'Trámite: CUT-HISTORICO-QA' } });
    const recepcion = require('./recepcion');
    await recepcion.sincronizarHistorico({ id: 920001 }); await recepcion.sincronizarHistorico({ id: 920001 });
    const d = await servicio.buscar('CUT-HISTORICO-QA', { id: 920001 });
    expect(d.diaPresentacion).toBe('2025-11-12'); expect(d.datos.horaPresentacionDisponible).toBe(false); expect(d.verificaciones).toHaveLength(0);
    expect(await p.declaracionGestion.count({ where: { codigo: d.codigo } })).toBe(1);
    const empresas = await servicio.empresas('QA-920002', { id: 920001 }); expect(empresas.map(e => e.id)).toEqual([920002]);
    expect((await servicio.listar({ empresaId: 920001 }, { id: 920001 })).registros.every(d => d.empresaId === 920001)).toBe(true);
  });
  test('cambio obligatorio persiste la contraseña y revoca la sesión anterior', async () => {
    await p.accesoPortal.update({ where: { empresaId: 920002 }, data: { debeCambiarPassword: true } });
    expect((await request(app).get('/api/portal-empleador/empresas/920002/mis-declaraciones').set(cabecera(tokenOtra))).status).toBe(403);
    const res = await request(app).post('/api/portal-empleador/cambiar-password').set(cabecera(tokenOtra)).send({ empresaId: 920002, passwordActual: 'AccesoDePrueba123!', passwordNuevo: 'OtraClavePrueba123!' });
    expect(res.status).toBe(200);
    expect((await request(app).get('/api/portal-empleador/empresas/920002/mis-declaraciones').set(cabecera(tokenOtra))).status).toBe(401);
    expect((await request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: 'QA-920002', contrasena: 'AccesoDePrueba123!' })).status).toBe(401);
    expect((await request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: 'QA-920002', contrasena: 'OtraClavePrueba123!' })).status).toBe(200);
  });
});
