// Pruebas contra PostgreSQL local en esquema efímero; no se crean recibos en public.
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;
suite('Estado de Ingresos: PostgreSQL y API autenticada', () => {
  let base, p, servicio, app, token;
  const request = require('supertest');
  const crypto = require('crypto');
  beforeAll(async () => {
    base = await require('./base-pruebas').preparar(); p = base.p;
    await p.rol.create({ data: { id: 910001, codigo: 'admin', nombre: 'QA' } });
    await p.usuario.create({ data: { id: 910001, usuario: 'ingresos_qa', passwordHash: 'no-login-qa', email: 'ingresos-qa@example.invalid', nombre: 'QA', apellido: 'Ingresos', rolId: 910001 } });
    await p.empresa.create({ data: { id: 910001, razonSocial: 'Nombre padrón actual', nit: 'ING-QA', sector: 'SALUD', direccion: 'QA', telefono: 'QA', fechaAfiliacion: new Date() } });
    for (let i = 0; i < 34; i++) {
      const aprobada = i < 33;
      const id = crypto.randomUUID();
      const d = await p.declaracionGestion.create({ data: { envioId: id, codigo: 'CUT-' + i, empresaId: 910001, periodo: '2026-09', recibidoEn: new Date(), diaPresentacion: '2026-11-18', fechaLimite: '2026-10-31', estado: 'PENDIENTE', total: '330.03', datos: { razonSocial: 'Empresa Histórica', codigoPatronal: '730-01-0046' } } });
      if (aprobada) {
        const decision = await p.decisionGestion.create({ data: { declaracionId: d.id, claveOperacion: id, tipo: 'APROBADA', usuarioId: 910001, funcionario: 'QA', motivo: '', checklist: [] } });
        await p.declaracionGestion.update({ where: { id: d.id }, data: { estado: 'APROBADA' } });
        await p.reciboGestion.create({ data: { decisionId: decision.id, numero: 'REC-QA-' + String(i).padStart(3, '0'), fecha: new Date('2026-11-19T02:00:00Z'), total: i < 31 ? '330.03' : i === 31 ? '330.02' : '330.04', datos: { razonSocial: 'Empresa Histórica', patronal: '730-01-0046', pago: { monto: i < 31 ? '330.03' : i === 31 ? '330.02' : '330.04', fechaPago: '2026-11-17', comprobante: 'DEPOSITO-' + i }, af06: { aporte: '330.03', recargos: '0.00' } } } });
      }
    }
    servicio = require('./estado-ingresos');
    const express = require('express'); app = express(); app.use('/ingresos', require('./estado-ingresos.routes')); app.use('/kardex', require('./kardex.routes')); app.use(require('../../middleware/error-handler').errorHandler);
    await p.modulo.create({ data: { id: 45, nombre: 'Cotizaciones QA', ruta: '/cotizaciones' } });
    await p.moduloRol.create({ data: { moduloId: 45, rolId: 910001 } });
    token = require('jsonwebtoken').sign({ sub: 910001, rolId: 910001, rolCodigo: 'admin', establecimientoId: 1 }, require('../../config/env').jwtSecret);
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });
  test('agrega exactamente los cobros aprobados y pagina 20/30 conservando totales', async () => {
    const uno = await servicio.listar({}, { id: 910001 });
    expect(uno.total).toBe(31); expect(uno.registros.length).toBe(20);
    expect(uno.registros.every(r => r.estado === 'Pago total' && r.saldo === '0.00')).toBe(true);
    expect(uno.resumen).toEqual({ cobrado: '10230.93', liquidado: '10230.93', saldo: '0.00' });
    const dos = await servicio.listar({ pagina: '2', tamano: '30' }, { id: 910001 });
    expect(dos.registros.length).toBe(1); expect(dos.resumen).toEqual(uno.resumen);
    expect(dos.registros[0].campos.numero).toBe(31);
  });
  test('filtros diarios respetan Bolivia y diferencian emisión de depósito', async () => {
    expect((await servicio.listar({ desde: '2026-11-18', hasta: '2026-11-18' }, { id: 910001 })).total).toBe(31);
    expect((await servicio.listar({ desde: '2026-11-19', hasta: '2026-11-19' }, { id: 910001 })).total).toBe(0);
    expect((await servicio.listar({ fecha: 'deposito', desde: '2026-11-17', hasta: '2026-11-17' }, { id: 910001 })).total).toBe(31);
  });
  test('busca captura histórica sin depender del nombre actual, y filtra estado/rubro/período', async () => {
    expect((await servicio.listar({ q: 'HISTÓRICA', rubro: 'SALUD', periodo: '2026-09', estado: 'parcial' }, { id: 910001 })).total).toBe(0);
    expect((await servicio.listar({ q: '%_\'' }, { id: 910001 })).total).toBe(0);
    expect((await servicio.listar({ estado: 'total' }, { id: 910001 })).total).toBe(31);
  });
  test('API protege acceso global y valida filtros; PDF incluye el filtro completo', async () => {
    expect((await request(app).get('/ingresos')).status).toBe(401);
    const portal = require('jsonwebtoken').sign({ sub: 'empleador-910001', rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret);
    expect((await request(app).get('/ingresos').set('Authorization', 'Bearer ' + portal)).status).toBe(403);
    expect((await request(app).get('/ingresos?tamano=1000').set('Authorization', 'Bearer ' + token)).status).toBe(400);
    const r = await request(app).get('/ingresos?q=histórica').set('Authorization', 'Bearer ' + token);
    expect(r.status).toBe(200); expect(r.body.data.total).toBe(31);
    const pdf = await request(app).get('/ingresos/imprimir?estado=total').set('Authorization', 'Bearer ' + token);
    expect(pdf.status).toBe(200); expect(pdf.headers['content-type']).toContain('application/pdf');
  });
  test('Kardex selecciona exclusivamente la empresa y gestión consultadas y conserva los totales de Ingresos', async () => {
    const s = require('./kardex');
    const uno = await s.listar({ empresaId: '910001', gestion: '2026' }, { id: 910001 });
    expect(uno.total).toBe(31); expect(uno.registros.length).toBe(20);
    expect(uno.registros.every(r => r.estado === 'Pago total' && r.saldo === '0.00')).toBe(true); expect(uno.columnas).toHaveLength(19);
    expect(uno.empresa).toMatchObject({ nombre: 'Nombre padrón actual', gestion: 2026, correo: null, zona: null });
    expect(uno.resumen.cobrado).toBe((await servicio.listar({}, { id: 910001 })).resumen.cobrado);
    expect(uno.registros[0].campos).toMatchObject({ mesConcepto: 'Septiembre 2026', fechaPresentacion: '2026-11-18', fechaDeposito: '2026-11-17' });
    expect((await s.listar({ empresaId: '910001', gestion: '2025' }, { id: 910001 })).total).toBe(0);
    expect((await s.listar({ empresaId: '910001', gestion: '2026', mes: '10' }, { id: 910001 })).total).toBe(0);
    expect((await s.listar({ empresaId: '910001', gestion: '2026', pagina: '2', tamano: '30' }, { id: 910001 })).registros).toHaveLength(1);
  });
  test('API y PDF de Kardex exigen sesión institucional y rechazan empresa/gestión inválidas', async () => {
    expect((await request(app).get('/kardex?empresaId=910001&gestion=2026')).status).toBe(401);
    expect((await request(app).get('/kardex?empresaId=910001&gestion=2300').set('Authorization', 'Bearer ' + token)).status).toBe(400);
    const portal = require('jsonwebtoken').sign({ sub: 'empleador-910001', rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret);
    expect((await request(app).get('/kardex?empresaId=910001&gestion=2026').set('Authorization', 'Bearer ' + portal)).status).toBe(403);
    const pdf = await request(app).get('/kardex/imprimir?empresaId=910001&gestion=2026').set('Authorization', 'Bearer ' + token);
    expect(pdf.status).toBe(200); expect(pdf.headers['content-type']).toContain('application/pdf');
  }, 20000);
});
