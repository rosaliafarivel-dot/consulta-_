const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;
suite('Matriz general: fuentes oficiales y API', () => {
  let base, p, servicio, app, token;
  const request = require('supertest');
  beforeAll(async () => {
    base = await require('./base-pruebas').preparar(); p = base.p;
    // Tablas de consulta adicionales en el esquema efímero; nunca se modifica public.
    for (const tabla of ['notas_aviso', 'notas_cargo', 'sanciones_planilla', 'mora_congelamientos_periodos']) {
      await p.$executeRawUnsafe(`CREATE TABLE "${base.esquema}"."${tabla}" (LIKE public."${tabla}" INCLUDING ALL)`);
    }
    await p.rol.create({ data: { id: 910001, codigo: 'admin', nombre: 'QA Matriz' } });
    await p.usuario.create({ data: { id: 910001, usuario: 'matriz_qa', passwordHash: 'no-login', email: 'matriz@example.invalid', nombre: 'QA', apellido: 'Matriz', rolId: 910001 } });
    for (let i = 1; i <= 25; i++) await p.empresa.create({ data: { id: i, razonSocial: i === 1 ? 'Árbol%_ SALUD' : `Empresa ${String(i).padStart(2,'0')}`, nit: `MATRIZ-QA-${i}`, sector: 'SALUD', direccion: 'QA', telefono: '000', fechaAfiliacion: new Date('2025-01-01') } });
    await p.accesoPortal.create({ data: { empresaId: 1, numeroPatronal: '730-01-0046', passwordHash: 'no-login' } });
    for (let i = 1; i <= 3; i++) {
      const d = await p.declaracionGestion.create({ data: { envioId: `envio-${i}`, empresaId: i, periodo: '2026-09', recibidoEn: new Date(), diaPresentacion: '2026-10-20', fechaLimite: '2026-10-31', estado: 'PENDIENTE', total: '330.03', datos: {} } });
      if (i !== 3) {
        const de = await p.decisionGestion.create({ data: { declaracionId: d.id, claveOperacion: `decision-${i}`, tipo: 'APROBADA', usuarioId: 910001, funcionario: 'QA', motivo: '', checklist: [] } });
        await p.declaracionGestion.update({ where: { id: d.id }, data: { estado: 'APROBADA' } });
        await p.reciboGestion.create({ data: { decisionId: de.id, numero: 'REC-MATRIZ-' + i, total: i === 1 ? '100.01' : '330.03', datos: { af06: { trabajadores: 1, salario: '3300.30', aporte: '330.03', actualizacion: '0.00' } } } });
      }
    }
    await p.matrizControlAportes.create({ data: { id: 30, empresaId: 1, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'PENDIENTE', fechaVencimiento: new Date('2026-10-31'), fechaPago: new Date('2026-10-30'), montoAdeudado: '230.02', observaciones: 'Recibo REC-MATRIZ-1 | Saldo: COMP-1' } });
    await p.matrizControlAportes.create({ data: { id: 1, empresaId: 2, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'VIGENTE', fechaVencimiento: new Date('2026-10-31'), montoAdeudado: '50.00' } });
    await p.matrizControlAportes.create({ data: { id: 2, empresaId: 3, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'EN_MORA', fechaVencimiento: new Date('2026-10-31'), montoAdeudado: '333.33' } });
    await p.notaAviso.create({ data: { id: 1, empresaId: 1, numeroNota: 'AV-MATRIZ-2026', fechaEmision: new Date('2026-11-20'), fechaVencimiento: new Date('2026-11-30'), montoNotificado: '230.02', periodosDeudores: 'Septiembre 2026' } });
    servicio = require('./matriz-general');
    app = require('express')(); app.use('/matriz', require('./matriz-general.routes')); app.use(require('../../middleware/error-handler').errorHandler);
    await p.modulo.create({ data: { id: 45, nombre: 'Cotizaciones QA', ruta: '/cotizaciones' } });
    await p.moduloRol.create({ data: { moduloId: 45, rolId: 910001 } });
    token = require('jsonwebtoken').sign({ sub: 910001, rolId: 910001, rolCodigo: 'admin', establecimientoId: 1 }, require('../../config/env').jwtSecret);
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });
  test('totales globales, decimales y páginas 20/30, sin multiplicar recibos por meses', async () => {
    const r = await servicio.listar({ gestion: 2026 }, { id: 910001 });
    expect(r.total).toBe(25); expect(r.registros).toHaveLength(20);
    expect(r.resumen).toMatchObject({ cobrado: '330.03', liquidado: '330.03', saldo: '383.33', diferencias: 1 });
    const dos = await servicio.listar({ gestion: 2026, pagina: 2 }, { id: 910001 });
    expect(dos.registros).toHaveLength(5); expect(dos.resumen).toEqual(r.resumen);
    expect((await servicio.listar({ gestion: 2026, tamano: 30 }, { id: 910001 })).registros).toHaveLength(25);
  });
  test('consulta literal con tildes y patronal oficial; filtros por deuda, estado y gestión', async () => {
    expect((await servicio.listar({ gestion: 2026, q: 'Arbol%_' }, { id: 910001 })).total).toBe(1);
    expect((await servicio.listar({ gestion: 2026, q: '730-01-0046' }, { id: 910001 })).registros[0].id).toBe(1);
    expect((await servicio.listar({ gestion: 2026, estado: 'REVISAR' }, { id: 910001 })).registros[0].id).toBe(2);
    expect((await servicio.listar({ gestion: 2026, vista: 'deuda' }, { id: 910001 })).total).toBe(2);
    expect((await servicio.listar({ gestion: 2025, vista: 'notificaciones' }, { id: 910001 })).total).toBe(0);
  });
  test('no infiere mora por ausencia de recibo ni cobra declaraciones pendientes', async () => {
    const r = await servicio.listar({ gestion: 2026, q: 'Empresa 04' }, { id: 910001 });
    expect(r.registros[0]).toMatchObject({ estado: 'SIN_DATO', saldo: null, cobrado: null, mesesSinImporte: 12 });
    const d = await servicio.obtenerDetalle(3, { gestion: 2026, mes: 9 }, { id: 910001 });
    expect(d.meses[0]).toMatchObject({ estado: 'EN_MORA', saldo: '333.33', cobrado: null, recibos: [] });
  });
  test('detalle conserva los campos originales, notas y discrepancias sin doble descuento', async () => {
    const d = await servicio.obtenerDetalle(1, { gestion: 2026 }, { id: 910001 });
    expect(d.camposReferencia).toHaveLength(179); expect(d.meses).toHaveLength(12);
    expect(d.meses[8]).toMatchObject({ cobrado: null, saldo: null, deudaMatriz: null, saldoRecibos: null, fechaPago: null, observaciones: null, recibos: [] });
    expect(d.notificaciones[0]).toMatchObject({ numero: 'AV-MATRIZ-2026', monto: '230.02', entrega: null });
    const b = await servicio.obtenerDetalle(2, { gestion: 2026, mes: 9 }, { id: 910001 });
    expect(b.meses[0]).toMatchObject({ estado: 'REVISAR', deudaMatriz: '50.00', saldoRecibos: '0.00', saldo: '50.00' });
  });
  test('API exige sesión institucional y valida entrada; PDF completo del filtro', async () => {
    expect((await request(app).get('/matriz?gestion=2026')).status).toBe(401);
    const portal = require('jsonwebtoken').sign({ sub: 1, rolCodigo: 'PORTAL_EMPLEADOR' }, require('../../config/env').jwtSecret);
    expect((await request(app).get('/matriz?gestion=2026').set('Authorization', `Bearer ${portal}`)).status).toBe(403);
    expect((await request(app).get('/matriz?gestion=2300').set('Authorization', `Bearer ${token}`)).status).toBe(400);
    const pdf = await request(app).get('/matriz/imprimir?gestion=2026&q=730-01-0046').set('Authorization', `Bearer ${token}`);
    expect(pdf.status).toBe(200); expect(pdf.headers['content-type']).toContain('application/pdf');
  }, 30000);
});
