// Opt-in: integración PostgreSQL real en un esquema efímero, nunca sobre expedientes del usuario.
const habilitado = process.env.GESTION_INTEGRATION === '1';
const suite = habilitado ? describe : describe.skip;
suite('Gestión documental: transacciones PostgreSQL y API', () => {
  let p, admin, s, recibirEnvio, app, token, esquema, control;
  const request = require('supertest');
  const { PDFDocument } = require('pdf-lib');
  const crypto = require('crypto');
  const responsable = { id: 910001 };
  const consulta = { id: 910002 };
  let pdf;
  beforeAll(async () => {
    const { PrismaClient } = require('@prisma/client');
    const fs = require('fs'), path = require('path');
    control = new PrismaClient();
    esquema = `gp_test_${crypto.randomBytes(8).toString('hex')}`;
    await control.$executeRawUnsafe(`CREATE SCHEMA "${esquema}"`);
    const url = new URL(process.env.DATABASE_URL); url.searchParams.set('schema', esquema); process.env.DATABASE_URL = url.toString();
    p = require('../../config/prisma-client');
    for (const tabla of ['roles', 'usuarios', 'empresas', 'modulos', 'modulo_rol', 'planillas_salarios', 'detalles_aporte', 'liquidaciones_mora']) {
      await p.$executeRawUnsafe(`CREATE TABLE "${esquema}"."${tabla}" (LIKE public."${tabla}" INCLUDING ALL)`);
    }
    const sql = fs.readFileSync(path.join(__dirname, '../../..', 'prisma/migrations/20261111120000_gestion_planillas_documental/migration.sql'), 'utf8');
    let inicio = 0, bloque = false;
    for (const m of sql.matchAll(/\$\$|;/g)) {
      if (m[0] === '$$') bloque = !bloque;
      else if (!bloque) { await p.$executeRawUnsafe(sql.slice(inicio, m.index + 1)); inicio = m.index + 1; }
    }
    await p.rol.createMany({ data: [{ id: 910001, codigo: 'admin', nombre: 'Admin QA' }, { id: 910002, codigo: 'asuss', nombre: 'Consulta QA' }] });
    await p.usuario.createMany({ data: [
      { id: 910001, nombre: 'Revisor', apellido: 'QA', usuario: 'gp_qa_admin', email: 'gp-admin@example.invalid', passwordHash: 'NO_LOGIN', rolId: 910001 },
      { id: 910002, nombre: 'Consulta', apellido: 'QA', usuario: 'gp_qa_read', email: 'gp-read@example.invalid', passwordHash: 'NO_LOGIN', rolId: 910002 },
    ] });
    await p.modulo.create({ data: { id: 910001, nombre: 'Cotizaciones QA', ruta: '/cotizaciones' } });
    await p.moduloRol.create({ data: { moduloId: 910001, rolId: 910002 } });
    await p.empresa.createMany({ data: [910001, 910002].map(id => ({ id, razonSocial: `Empresa QA ${id}`, nit: `QA-${id}`, direccion: 'QA', telefono: 'QA', sector: 'QA', fechaAfiliacion: new Date() })) });
    s = require('./gestion.service'); recibirEnvio = require('./recepcion').recibirEnvio;
    const express = require('express'); app = express(); app.use(express.json()); app.use('/gp', require('./gestion.routes')); app.use(require('../../middleware/error-handler').errorHandler);
    token = require('jsonwebtoken').sign({ sub: responsable.id }, require('../../config/env').jwtSecret);
    const doc = await PDFDocument.create(); doc.addPage().drawText('DOCUMENTO DE PRUEBA'); pdf = Buffer.from(await doc.save());
    admin = responsable;
  }, 60000);
  afterAll(async () => {
    if (p) await p.$disconnect();
    if (control && /^gp_test_[a-f0-9]{16}$/.test(esquema)) await control.$executeRawUnsafe(`DROP SCHEMA "${esquema}" CASCADE`);
    if (control) await control.$disconnect();
  });
  async function crear(extra = {}) {
    const id = crypto.randomUUID().toUpperCase();
    const envio = { envioId: id, codigo: `COT-01-${id}`, empresaId: 910001, estado: 'PRESENTADA', gestion: 2026, mes: 9,
      presentadoEn: '2026-10-31T18:30:00-04:00', creadoEn: '2026-10-30T10:00:00-04:00', dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00', total: '330.01', ...extra };
    return recibirEnvio(envio, [], { recibidoEn: new Date(envio.presentadoEn) });
  }
  async function completar(id) {
    let d = await s.detalle(id, admin);
    for (const tipo of ['COT01', 'PLANILLAS']) d = await s.adjuntar(id, { revision: d.revision, tipo }, { buffer: pdf, originalname: `${tipo}.pdf` }, admin);
    for (const tipo of ['COT01', 'PLANILLAS', 'PAGO', 'GESTORA', 'PAGO_GESTORA']) {
      d = await s.verificar(id, { revision: d.revision, tipo, verificado: true, pago: { banco: 'Banco QA', comprobante: 'QA-1', fechaPago: '2026-10-31', fechaPresencial: '2026-11-01', monto: '330.01' } }, admin);
    }
    return d;
  }
  const decision = (d, tipo = 'APROBADA', motivo = '') => ({ revision: d.revision, tipo, motivo, confirmado: true, claveOperacion: crypto.randomUUID() });

  test('API exige autenticación y el servidor rechaza permisos insuficientes', async () => {
    expect((await request(app).get('/gp/declaraciones')).status).toBe(401);
    const tokenPortal = require('jsonwebtoken').sign({ sub: 'empleador-910001', rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret);
    expect((await request(app).get('/gp/declaraciones').set('Authorization', `Bearer ${tokenPortal}`)).status).toBe(401);
    expect((await request(app).get('/gp/declaraciones?q[]=invalido').set('Authorization', `Bearer ${token}`)).status).toBe(400);
    const d = await crear();
    const t = require('jsonwebtoken').sign({ sub: consulta.id, rolCodigo: 'admin' }, require('../../config/env').jwtSecret);
    expect((await request(app).post(`/gp/${d.id}/decision`).set('Authorization', `Bearer ${t}`).send(decision(d))).status).toBe(403);
    expect(await p.eventoGestion.count({ where: { operacion: 'ESCRITURA_DENEGADA' } })).toBeGreaterThan(0);
  });
  test('recepción idempotente, sin borradores, sin reemplazar versiones ni comprobantes presenciales', async () => {
    const d = await crear();
    expect(d.estado).toBe('PENDIENTE');
    await expect(crear({ estado: 'BORRADOR' })).rejects.toThrow('efectivamente presentado');
    const { resumen } = await s.listar({}, admin); expect(resumen.pendientes).toBe(resumen.dentro + resumen.mora);
    const codigo = await s.buscar(d.codigo, admin); expect(codigo.id).toBe(d.id);
    await expect(s.buscar(d.codigo.slice(0, -1), admin)).rejects.toMatchObject({ status: 404 });
  });
  test('reintentos del mismo envío no duplican y cambios en el archivo se detectan', async () => {
    const envio = { envioId: crypto.randomUUID(), codigo: `COT-01-${crypto.randomUUID().toUpperCase()}`, empresaId: 910001, estado: 'PRESENTADA', gestion: 2026, mes: 9,
      presentadoEn: '2026-10-31T18:00:00-04:00', creadoEn: '2026-10-30', dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00', total: '330.01' };
    const archivos = [{ tipo: 'COT01', originalname: 'cot.pdf', buffer: pdf }];
    const primero = await recibirEnvio(envio, archivos); const repetido = await recibirEnvio(envio, archivos); expect(repetido.id).toBe(primero.id);
    await expect(recibirEnvio({ ...envio, total: '331.00' }, archivos)).rejects.toMatchObject({ status: 409 });
    await expect(recibirEnvio(envio, [{ ...archivos[0], buffer: Buffer.from('distinto') }])).rejects.toMatchObject({ status: 409 });
    await expect(recibirEnvio({ ...envio, envioId: crypto.randomUUID(), codigo: `COT-01-${crypto.randomUUID().toUpperCase()}` }, [{ ...archivos[0], tipo: 'PAGO' }])).rejects.toThrow('presenciales');
  });
  test('pago tardío activa liquidación obligatoria; importe distinto bloquea', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'PAGO', verificado: true, pago: { banco: 'Banco QA', comprobante: 'QA-2', fechaPago: '2026-11-01', fechaPresencial: '2026-11-01', monto: '300.00' } }, admin);
    expect(d.situacion).toMatchObject({ presentacionTardia: false, pagoTardio: true });
    expect(d.requisitos.find(r => r.tipo === 'LIQUIDACION').aplica).toBe(true);
    expect(d.impedimentos).toContain('El pago verificado no coincide con el total declarado');
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
  });
  test('bloquea expediente incompleto; rechazo justificado se conserva sin recibo', async () => {
    const d = await crear();
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
    await expect(s.decidir(d.id, decision(d, 'RECHAZADA'), admin)).rejects.toThrow('justificación');
    const r = await s.decidir(d.id, decision(d, 'RECHAZADA', 'Falta COT-01'), admin);
    expect(r.estado).toBe('RECHAZADA'); expect(r.decision.funcionario).toBe('Revisor QA'); expect(r.decision.recibo).toBeNull();
    await expect(s.verificar(d.id, { revision: r.revision, tipo: 'GESTORA', verificado: true }, admin)).rejects.toMatchObject({ status: 409 });
    await expect(p.decisionGestion.update({ where: { declaracionId: d.id }, data: { funcionario: 'Otro' } })).rejects.toThrow('inmutable');
  });
  test('aprobación completa conserva centavos, reimpresión y claves de idempotencia', async () => {
    const nuevo = await crear(); const d = await completar(nuevo.id); expect(d.impedimentos).toEqual([]);
    const operacion = decision(d); const r = await s.decidir(d.id, operacion, admin);
    expect(r.estado).toBe('APROBADA'); expect(r.decision.recibo.total).toBe('330.01');
    const a = await s.recuperarRecibo(d.id, admin), b = await s.recuperarRecibo(d.id, admin);
    expect(a.numero).toBe(b.numero); expect(a.fecha).toEqual(b.fecha); expect(a.contenido.equals(b.contenido)).toBe(true);
    expect((await PDFDocument.load(a.contenido)).getPageCount()).toBeGreaterThan(0);
    expect((await s.decidir(d.id, operacion, admin)).decision.recibo.id).toBe(r.decision.recibo.id);
    expect((await s.listar({ q: d.codigo }, admin)).total).toBe(0);
    expect((await s.listar({ empresaId: 910001, estado: 'APROBADA' }, consulta)).registros.some(x => x.id === d.id)).toBe(true);
    await expect(p.reciboGestion.update({ where: { id: a.id }, data: { total: '1.00' } })).rejects.toThrow('original');
  });
  test('dos decisiones simultáneas: sólo una gana y la otra recibe conflicto', async () => {
    const nuevo = await crear(); const d = await completar(nuevo.id);
    const resultados = await Promise.allSettled([s.decidir(d.id, decision(d), admin), s.decidir(d.id, decision(d, 'RECHAZADA', 'Inconsistencia'), admin)]);
    expect(resultados.filter(r => r.status === 'fulfilled')).toHaveLength(1);
    expect(resultados.find(r => r.status === 'rejected').reason.status).toBe(409);
    expect(await p.decisionGestion.count({ where: { declaracionId: d.id } })).toBe(1);
  });
  test('historial sólo de la empresa seleccionada; paginación y filtros de recepción', async () => {
    const otra = await crear({ empresaId: 910002, presentadoEn: '2026-11-01T01:00:00-04:00' });
    const r = await s.listar({ empresaId: 910002 }, consulta); expect(r.registros).toHaveLength(1); expect(r.registros[0].id).toBe(otra.id);
    const mora = await s.listar({ categoria: 'mora', fechas: 'rango', desde: '2026-11-01', hasta: '2026-11-01' }, admin);
    expect(mora.registros.some(d => d.id === otra.id)).toBe(true);
    await expect(s.listar({ desde: '2026-11-02', hasta: '2026-11-01' }, admin)).rejects.toThrow('fecha inicial');
    await expect(s.archivo(otra.id, 'archivo-de-otra-empresa', admin)).rejects.toMatchObject({ status: 404 });
  });
  test('la consulta pagina en servidor y los contadores no se limitan a 25 filas', async () => {
    const base = await crear();
    await p.declaracionGestion.createMany({ data: Array.from({ length: 27 }, (_, i) => ({
      envioId: `PAGINACION-${i}`, codigo: `COT-01-PAGINACION-${String(i).padStart(2, '0')}`, empresaId: 910001,
      periodo: base.periodo, recibidoEn: new Date(`2026-10-${String(i + 1).padStart(2, '0')}T10:00:00-04:00`),
      diaPresentacion: '2026-10-01', fechaLimite: '2026-10-31', total: base.total, datos: base.datos,
    })) });
    const primera = await s.listar({ q: 'COT-01-PAGINACION', pagina: 1 }, admin), segunda = await s.listar({ q: 'COT-01-PAGINACION', pagina: 2 }, admin);
    expect(primera.total).toBe(27); expect(primera.registros).toHaveLength(25); expect(segunda.registros).toHaveLength(2);
    expect(primera.resumen.pendientes).toBe(27); expect(primera.registros[0].codigo).toBe('COT-01-PAGINACION-26');
    expect(primera.registros.some(a => segunda.registros.some(b => a.id === b.id))).toBe(false);
  });
  test('archivo corrupto no se incorpora ni verifica; una inconsistencia bloquea aprobación', async () => {
    const nuevo = await crear(); let d = await completar(nuevo.id);
    await expect(s.adjuntar(d.id, { revision: d.revision, tipo: 'COT01' }, { buffer: Buffer.from('%PDF-invalido'), originalname: 'roto.pdf' }, admin)).rejects.toThrow('corrupto');
    d = await s.verificar(d.id, { revision: d.revision, tipo: 'GESTORA', verificado: false, inconsistencia: true, observaciones: 'No coincide' }, admin);
    await expect(s.decidir(d.id, decision(d), admin)).rejects.toMatchObject({ status: 422 });
  });
  test('fallo PDF recuperable sin duplicar decisión ni modificar emisión', async () => {
    const nuevo = await crear(); const d = await completar(nuevo.id);
    const update = jest.spyOn(p.reciboGestion, 'updateMany').mockRejectedValueOnce(new Error('Falla de almacenamiento simulada'));
    const r = await s.decidir(d.id, decision(d), admin); update.mockRestore();
    expect(r.estado).toBe('APROBADA'); expect(r.avisoRecibo).toContain('pendiente');
    const recuperado = await s.recuperarRecibo(d.id, admin);
    expect(recuperado.numero).toBe(r.decision.recibo.numero); expect(recuperado.fecha.toISOString()).toBe(r.decision.recibo.fecha);
    expect(await p.decisionGestion.count({ where: { declaracionId: d.id } })).toBe(1);
  });
});
