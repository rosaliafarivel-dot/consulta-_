jest.mock('../../modulos/modulos.service', () => ({ listarModulos: jest.fn(async ({ rolId }) => rolId === 1 ? [{ mdl_ruta: '/cotizaciones' }] : []) }));
jest.mock('../../../config/prisma-client', () => ({
  empresa: { findMany: jest.fn() },
  notificacionMora: { findUnique: jest.fn(), create: jest.fn(), findMany: jest.fn() },
}));
jest.mock('../detalle-mora.service', () => ({
  formatearPeriodosEnMora: jest.requireActual('../detalle-mora.service').formatearPeriodosEnMora,
  actualizarTodas: jest.fn(), consultarEmpresa: jest.fn(),
}));
const express = require('express');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../../config/env');
const prisma = require('../../../config/prisma-client');
const detalle = require('../detalle-mora.service');
const { general } = require('../cotizaciones.routes');
const servicio = require('./notificaciones-mora.service');
const { construirMensaje } = require('./plantillas-mora');
const whatsapp = require('./canales/whatsapp.canal');
const email = require('./canales/email.canal');
const ciudadania = require('./canales/ciudadania-digital.canal');
const scheduler = require('./notificaciones-mora.scheduler');

const AHORA = new Date('2026-12-02T16:00:00Z'); // día hábil 2 de mora (vence 2026-11-30)
const fila = (extra = {}) => ({
  periodo: '2026-10', gestion: 2026, mes: 10, etapa: 'NOTA_DE_AVISO', total: 1000, vencimiento: '2026-11-30',
  congelado: false, ...extra,
});
const empresa = (extra = {}) => ({
  empresaId: 7, nombreEmpresa: 'ABC Software SRL', numeroPatronal: '730-99-9004', nit: '123',
  correo: 'abc@example.com', celular: '+591 67349403',
  ultimaAccion: 'NOTA_DE_AVISO', etapas: ['NOTA_DE_AVISO'], detallePeriodos: [fila()], ...extra,
});

let almacen;
beforeEach(() => {
  almacen = [];
  delete process.env.WHATSAPP_CLOUD_TOKEN; delete process.env.WHATSAPP_PHONE_NUMBER_ID;
  delete process.env.SMTP_HOST; delete process.env.SMTP_USER; delete process.env.SMTP_PASS;
  prisma.empresa.findMany.mockReset().mockResolvedValue([empresa()]);
  detalle.actualizarTodas.mockImplementation(() => prisma.empresa.findMany());
  detalle.consultarEmpresa.mockImplementation(async id => {
    const lista = await prisma.empresa.findMany();
    const e = lista.find(f => f.empresaId === id);
    if (!e) throw Object.assign(new Error('Empresa no encontrada'), { status: 404 });
    return e;
  });
  prisma.notificacionMora.findUnique.mockReset().mockImplementation(async ({ where }) => almacen.find((n) => n.claveIdempotencia === where.claveIdempotencia) || null);
  prisma.notificacionMora.create.mockReset().mockImplementation(async ({ data }) => {
    if (almacen.some((n) => n.claveIdempotencia === data.claveIdempotencia)) throw Object.assign(new Error('dup'), { code: 'P2002' });
    const n = { id: almacen.length + 1, enviadoEn: new Date(), ...data }; almacen.push(n); return n;
  });
  prisma.notificacionMora.findMany.mockReset().mockImplementation(async () => [...almacen].reverse());
});

describe('plantillas institucionales', () => {
  const datos = { nombreEmpresa: 'ABC Software SRL', numeroPatronal: '730-99-9004', periodosEnMora: 'enero 2026 - octubre 2026 (10 meses)', montoDeuda: 12345.5 };
  test.each([
    ['NOTA_DE_AVISO', 'Nota de Aviso', '10 días hábiles'],
    ['NOTA_DE_CARGO', 'Nota de Cargo', '10 días hábiles'],
  ])('%s incluye empresa, patronal, períodos, monto y plazo', (etapa, titulo, plazo) => {
    const { asunto, mensaje } = construirMensaje({ etapa, ...datos });
    expect(asunto).toContain(datos.nombreEmpresa);
    expect(asunto.toLowerCase()).toContain(titulo.toLowerCase());
    expect(mensaje).toContain('730-99-9004');
    expect(mensaje).toContain('enero 2026 - octubre 2026 (10 meses)');
    expect(mensaje).toContain('Bs 12.345,50');
    expect(mensaje).toContain(plazo);
    expect(mensaje).toContain('Plan de Pagos');
    expect(mensaje).toContain('Caja de Salud de Caminos y R.A.');
  });
  test('rechaza etapas desconocidas', () => { expect(() => construirMensaje({ etapa: 'OTRA', ...datos })).toThrow(); });
  test('no construye comunicaciones externas de Informe Coactivo', () => {
    expect(() => construirMensaje({ etapa: 'PROCESO_COACTIVO', ...datos })).toThrow();
  });
});

describe('canales', () => {
  test('normaliza celulares bolivianos a E.164', () => {
    expect(whatsapp.normalizarCelular('+591 67349403')).toBe('59167349403');
    expect(whatsapp.normalizarCelular('67349403')).toBe('59167349403');
    expect(whatsapp.normalizarCelular('00591-7734-9403')).toBe('59177349403');
    expect(whatsapp.normalizarCelular('22000000')).toBeNull();
    expect(whatsapp.normalizarCelular('')).toBeNull();
  });
  test('sin credenciales de Meta queda SIMULADO con enlace wa.me prellenado', async () => {
    const r = await whatsapp.enviar({ payload: { destinatario: '59167349403', mensaje: 'Hola mundo ñ' } });
    expect(r).toMatchObject({ estado: 'SIMULADO', proveedor: 'WHATSAPP_DEMO_LINK' });
    expect(r.respuestaExterna.whatsappUrl).toBe(`https://wa.me/59167349403?text=${encodeURIComponent('Hola mundo ñ')}`);
  });
  test('con credenciales de Meta usa Cloud API', async () => {
    process.env.WHATSAPP_CLOUD_TOKEN = 't'; process.env.WHATSAPP_PHONE_NUMBER_ID = '999';
    const f = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ messages: [{ id: 'wamid' }] }) });
    const r = await whatsapp.enviar({ payload: { destinatario: '59167349403', mensaje: 'x' } });
    expect(f.mock.calls[0][0]).toContain('/999/messages');
    expect(JSON.parse(f.mock.calls[0][1].body)).toMatchObject({ to: '59167349403', type: 'text' });
    expect(r).toMatchObject({ estado: 'ENVIADO', proveedor: 'META_WHATSAPP_CLOUD' });
    f.mockResolvedValue({ ok: false, status: 400, json: async () => ({ error: { message: 'mala' } }) });
    expect(await whatsapp.enviar({ payload: { destinatario: '59167349403', mensaje: 'x' } })).toMatchObject({ estado: 'FALLIDO', errorDetalle: 'mala' });
    f.mockRestore();
  });
  test('correo sin SMTP guarda el mensaje completo como SIMULADO; valida direcciones', async () => {
    const r = await email.enviar({ payload: { destinatario: 'a@b.co', asunto: 'As', mensaje: 'Cuerpo' } });
    expect(r).toMatchObject({ estado: 'SIMULADO', proveedor: 'DEMO_LOG', respuestaExterna: { to: 'a@b.co', subject: 'As', text: 'Cuerpo' } });
    expect(email.obtenerDestinatario({ correo: 'no-es-correo' })).toBeNull();
  });
  test('Ciudadanía Digital queda pendiente de integración', async () => {
    expect(await ciudadania.enviar({})).toMatchObject({ estado: 'PENDIENTE_INTEGRACION', proveedor: 'AGETIC_PENDIENTE' });
  });
});

describe('proceso automático', () => {
  test('notifica por correo y WhatsApp una sola vez (idempotencia)', async () => {
    const primera = await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA, usuarioId: 3 });
    expect(primera).toMatchObject({ evaluadas: 1, enviadas: 0, simuladas: 2, omitidasPorDuplicado: 0, fallidas: 0 });
    expect(almacen).toHaveLength(2);
    expect(almacen.map((n) => n.canal).sort()).toEqual(['EMAIL', 'WHATSAPP']);
    expect(almacen.find((n) => n.canal === 'WHATSAPP')).toMatchObject({ destinatario: '59167349403', etapaAccion: 'NOTA_DE_AVISO', esAutomatico: true, usuarioId: 3 });
    const segunda = await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA });
    expect(segunda).toMatchObject({ evaluadas: 1, simuladas: 0, omitidasPorDuplicado: 2 });
    expect(almacen).toHaveLength(2);
  });
  test('una nueva etapa sí genera una nueva notificación', async () => {
    await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA });
    prisma.empresa.findMany.mockResolvedValue([empresa({ etapas: ['NOTA_DE_CARGO'], detallePeriodos: [fila({ etapa: 'NOTA_DE_CARGO' })] })]);
    const r = await servicio.ejecutarNotificacionesAutomaticas({ ahora: new Date('2026-12-15T16:00:00Z') }); // día hábil 11
    expect(r.simuladas).toBe(2);
    expect(almacen.filter((n) => n.etapaAccion === 'NOTA_DE_CARGO')).toHaveLength(2);
  });
  test('empresas en Plan de Pagos no reciben notificaciones automáticas', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa({ etapas: ['PLAN_DE_PAGOS'] })]);
    const r = await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA });
    expect(r).toMatchObject({ evaluadas: 0, simuladas: 0 });
    expect(almacen).toHaveLength(0);
  });
  test('sin contacto no envía y soloSimulacion no registra nada', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa({ correo: null })]);
    const seco = await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA, soloSimulacion: true });
    expect(seco.simuladas).toBe(1);
    expect(seco.detalles.find((d) => d.canal === 'EMAIL').resultado).toBe('SIN_CONTACTO');
    expect(almacen).toHaveLength(0);
  });
  test('un fallo de canal se cuenta como fallida y no detiene el barrido', async () => {
    process.env.SMTP_HOST = 'h'; process.env.SMTP_USER = 'u'; process.env.SMTP_PASS = 'p';
    jest.spyOn(require('nodemailer'), 'createTransport').mockReturnValue({ sendMail: jest.fn().mockRejectedValue(new Error('smtp caído')) });
    const r = await servicio.ejecutarNotificacionesAutomaticas({ ahora: AHORA });
    expect(r).toMatchObject({ fallidas: 1, simuladas: 1 });
    expect(almacen.find((n) => n.canal === 'EMAIL')).toMatchObject({ estado: 'FALLIDO', errorDetalle: 'smtp caído' });
    require('nodemailer').createTransport.mockRestore();
  });
});

describe('notificación manual, vista previa e historial', () => {
  test('envía por WhatsApp devolviendo whatsappUrl; segundo envío se omite salvo forzarReenvio', async () => {
    const a = await servicio.notificarEmpresaManual(7, { canales: ['WHATSAPP'], ahora: AHORA, usuarioId: 9 });
    expect(a.whatsappUrl).toContain('https://wa.me/59167349403?text=');
    expect(a.resultados[0]).toMatchObject({ canal: 'WHATSAPP', resultado: 'SIMULADO' });
    expect(almacen[0]).toMatchObject({ esAutomatico: false, usuarioId: 9 });
    const b = await servicio.notificarEmpresaManual(7, { canales: ['WHATSAPP'], ahora: AHORA });
    expect(b.resultados[0].resultado).toBe('OMITIDA_DUPLICADO');
    const c = await servicio.notificarEmpresaManual(7, { canales: ['WHATSAPP'], forzarReenvio: true, ahora: AHORA });
    expect(c.resultados[0].resultado).toBe('SIMULADO');
    expect(almacen).toHaveLength(2);
    expect(new Set(almacen.map((n) => n.claveIdempotencia)).size).toBe(2);
  });
  test('Ciudadanía Digital se registra como pendiente y la empresa en convenio se rechaza', async () => {
    const r = await servicio.notificarEmpresaManual(7, { canales: ['CIUDADANIA_DIGITAL'], ahora: AHORA });
    expect(r.resultados[0]).toMatchObject({ resultado: 'PENDIENTE_INTEGRACION' });
    prisma.empresa.findMany.mockResolvedValue([empresa({ etapas: ['PLAN_DE_PAGOS'] })]);
    await expect(servicio.notificarEmpresaManual(7, { canales: ['EMAIL'], ahora: AHORA })).rejects.toMatchObject({ status: 409 });
    await expect(servicio.notificarEmpresaManual(99, { canales: ['EMAIL'], ahora: AHORA })).rejects.toMatchObject({ status: 404 });
    prisma.empresa.findMany.mockResolvedValue([empresa()]);
    await expect(servicio.notificarEmpresaManual(7, { canales: [], ahora: AHORA })).rejects.toMatchObject({ status: 400 });
  });
  test('vista previa y canales habilitados; historial cronológico inverso', async () => {
    const v = await servicio.vistaPreviaEmpresa(7, { ahora: AHORA });
    expect(v).toMatchObject({ etapaAccion: 'NOTA_DE_AVISO', notificable: true });
    expect(v.mensaje).toContain('Plan de Pagos');
    expect(v.canales.find((c) => c.canal === 'WHATSAPP')).toMatchObject({ habilitado: true, destinatario: '59167349403' });
    expect(v.canales.find((c) => c.canal === 'CIUDADANIA_DIGITAL')).toMatchObject({ habilitado: false, proximamente: true });
    await servicio.notificarEmpresaManual(7, { canales: ['EMAIL', 'WHATSAPP'], ahora: AHORA });
    expect((await servicio.listarHistorialNotificaciones(7)).map((h) => h.canal)).toEqual(['WHATSAPP', 'EMAIL']);
  });
});

describe('programador', () => {
  test('está desactivado en NODE_ENV=test aunque NOTIFICACIONES_MORA_AUTO=true', () => {
    process.env.NOTIFICACIONES_MORA_AUTO = 'true';
    expect(scheduler.habilitado()).toBe(false);
    expect(scheduler.iniciar()).toBeNull();
    delete process.env.NOTIFICACIONES_MORA_AUTO;
  });
});

describe('endpoints', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/cotizaciones', general);
  app.use((err, req, res, next) => res.status(err.status || 500).json({ message: err.message }));
  const token = jwt.sign({ sub: 1, rolId: 1, rolCodigo: 'admin' }, env.jwtSecret);
  const base = '/api/cotizaciones/reportes/detalle-mora';
  const auth = (r) => r.set('Authorization', `Bearer ${token}`);
  test('bloquea coactivo en barrido, vista previa y envío forzado, y conserva otros períodos', async () => {
    const ic = fila({ etapa: 'PROCESO_COACTIVO' });
    prisma.empresa.findMany.mockResolvedValue([empresa({ etapas: ['PROCESO_COACTIVO'], ultimaAccion: 'PROCESO_COACTIVO', detallePeriodos: [ic] })]);
    expect((await servicio.ejecutarNotificacionesAutomaticas()).evaluadas).toBe(0);
    expect((await auth(request(app).get(`${base}/7/vista-previa`))).body.data.notificable).toBe(false);
    expect((await auth(request(app).post(`${base}/7/notificar`)).send({ etapa: 'PROCESO_COACTIVO', canales: ['WHATSAPP'], forzarReenvio: true })).status).toBe(409);
    expect(almacen).toHaveLength(0);
    const aviso = fila({ periodo: '2026-11', mes: 11, vencimiento: '2026-12-31' });
    prisma.empresa.findMany.mockResolvedValue([empresa({ etapas: ['PROCESO_COACTIVO', 'NOTA_DE_AVISO'], detallePeriodos: [ic, aviso] })]);
    await servicio.ejecutarNotificacionesAutomaticas();
    expect(almacen.every(n => n.etapaAccion === 'NOTA_DE_AVISO' && !n.periodosReferencia.includes('octubre'))).toBe(true);
    expect(almacen).toHaveLength(2);
  });

  test('requieren autenticación', async () => {
    expect((await request(app).post(`${base}/notificar-automatico`)).status).toBe(401);
    expect((await request(app).post(`${base}/7/notificar`)).status).toBe(401);
    expect((await request(app).get(`${base}/7/notificaciones`)).status).toBe(401);
  });
  test('barrido, envío manual e historial responden { success, data }', async () => {
    const auto = await auth(request(app).post(`${base}/notificar-automatico`)).send({});
    expect(auto.status).toBe(200);
    expect(auto.body).toMatchObject({ success: true, data: { evaluadas: expect.any(Number) } });
    const manual = await auth(request(app).post(`${base}/7/notificar`)).send({ canales: ['WHATSAPP'], forzarReenvio: true });
    expect(manual.body.success).toBe(true);
    expect(manual.body.data.whatsappUrl).toContain('wa.me/59167349403');
    const hist = await auth(request(app).get(`${base}/7/notificaciones`));
    expect(hist.body.data.length).toBeGreaterThanOrEqual(1);
    expect((await auth(request(app).get(`${base}/7/vista-previa`))).body.data.etapaAccion).toBeDefined();
  });
});
