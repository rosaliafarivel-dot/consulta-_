jest.mock('../../services/ufv.service', () => ({ consultarRango: jest.fn().mockResolvedValue({ registros: [], ultimaFechaDisponible: null }) }));
const suite = process.env.GESTION_INTEGRATION === '1' ? describe : describe.skip;
suite('Convalidación pública: API y PostgreSQL aislado', () => {
  let base, p, app, publica, privada, adminToken, ficha;
  const request = require('supertest');
  const periodo = '2026-01';
  const datos = { tipoDocumento: 'CI', numeroDocumento: '990001', complemento: '', nombres: 'Persona', primerApellido: 'Ficticia', segundoApellido: '', diasPagados: 30, haberBasico: 3500 };
  const filas = [{ id: 'registro-qa', hoja: 'QA', fila: 2, celdas: {}, invalidas: [], datos }];
  const cab = token => ({ Authorization: `Bearer ${token}` });
  beforeAll(async () => {
    process.env.DOCUMENTOS_URL_PUBLICA ||= 'http://localhost:4211';
    base = await require('../gestion-planillas/base-pruebas').preparar({ tablasAdicionales: ['portal_planilla_validacion', 'portal_planilla_validacion_evento'] });
    p = base.p;
    await p.rol.create({ data: { id: 970001, codigo: 'admin', nombre: 'Administrador QA' } });
    await p.usuario.create({ data: { id: 970001, nombre: 'Revisor', apellido: 'Ficticio', usuario: 'revisor_qa', email: 'qa@example.invalid', passwordHash: 'NO_LOGIN', rolId: 970001 } });
    adminToken = require('jsonwebtoken').sign({ sub: 970001, rolCodigo: 'admin' }, require('../../config/env').jwtSecret);
    const hash = await require('bcrypt').hash('AccesoFicticio123!', 4);
    for (const [id, tipo] of [[970001, 'PUBLICO'], [970002, 'PRIVADO']]) {
      await p.empresa.create({ data: { id, razonSocial: `Empresa Ficticia ${tipo}`, nit: `QA-${id}`, direccion: 'QA', telefono: 'QA', sector: 'QA', tipoEmpleador: tipo, fechaAfiliacion: new Date('2026-01-01') } });
      await p.accesoPortal.create({ data: { empresaId: id, numeroPatronal: `900-01-${id === 970001 ? '0001' : '0002'}`, passwordHash: hash, debeCambiarPassword: false } });
    }
    await p.persona.create({ data: { id: 970001, ...Object.fromEntries(['tipoDocumento','numeroDocumento','nombres','primerApellido','segundoApellido'].map(c => [c, datos[c]])), fechaNacimiento: new Date('1990-01-01'), sexo: 'V' } });
    await p.afiliacion.create({ data: { personaId: 970001, empleadorId: 970001, enteGestor: 'CSC', condicion: 'TRABAJADOR', numeroPatronal: '900-01-0001', fechaInicio: new Date('2025-01-01'), estado: 'ACTIVA' } });
    app = require('express')(); app.use(require('express').json());
    const routes = require('../cotizaciones/cotizaciones.routes');
    const docRoutes = require('../trazabilidad-documental/documentos.routes');
    app.use('/api/portal-empleador', routes.portalEmpleador);
    app.use('/api/cotizaciones', routes.general);
    app.use('/api/verificar/documento', docRoutes.publica);
    app.use('/api/portal-empleador/trazabilidad-documental', docRoutes.portal);
    app.use(require('../../middleware/error-handler').errorHandler);
    async function login(patronal) {
      const r = await request(app).post('/api/portal-empleador/auth').send({ numeroPatronal: patronal, contrasena: 'AccesoFicticio123!' });
      expect(r.status).toBe(200); return r.body.data.token;
    }
    publica = await login('900-01-0001'); privada = await login('900-01-0002');
  }, 60000);
  afterAll(async () => { if (base) await base.cerrar(); });
  const consultar = token => request(app).get(`/api/portal-empleador/validacion-planillas/periodo/${periodo}`).set(cab(token));
  const verificar = (token, body) => request(app).post('/api/portal-empleador/declarar-en-linea').set(cab(token)).send({ accion: 'verificar', periodo: body, seleccion: [{ gestion: 2026, mes: 1 }], anteriores: [] });
  const payload = () => ({ gestion: 2026, mes: 1, fechaPago: '2026-01-20', versionPortal: 0, convalidacion: { id: ficha.id, version: ficha.version }, trabajadores: require('./convalidacion').trabajadoresDe(filas) });
  test('la pública sin planilla no puede verificar la declaración', async () => {
    expect((await consultar(publica)).body.data.estado).toBe('SIN_PLANILLA');
    const r = await verificar(publica, { gestion: 2026, mes: 1, versionPortal: 0, fechaPago: '2026-01-20', trabajadores: require('./convalidacion').trabajadoresDe(filas) });
    expect(r.status).toBe(422); expect(r.body.error.code).toBe('convalidacion_requerida');
  });
  test('bloquea planilla pública con trabajador no afiliado u observaciones salariales y permite subsanar solo el registro incorrecto', async () => {
    const ExcelJS = require('exceljs');
    const libro = new ExcelJS.Workbook();
    await libro.xlsx.load(await require('./excel').generarExcel());
    const hoja = libro.worksheets[0];
    hoja.spliceRows(2, hoja.rowCount);
    hoja.addRow(['CI', '990001', '', 'Persona', 'Ficticia', '', 45, '', 0, 0, 0, 0, 0, 0]);
    hoja.addRow(['CI', 'NOAFIL99', '', 'Externo', 'SinAfiliacion', '', 30, 3300, 0, 0, 0, 0, 0, 0]);
    const xlsxObservado = Buffer.from(await libro.xlsx.writeBuffer());
    const subida = await request(app).post('/api/portal-empleador/validacion-planillas').set(cab(publica))
      .field('periodo', periodo).attach('archivo', xlsxObservado, 'planilla-observada.xlsx');
    expect(subida.status).toBe(200);
    const borradorId = subida.body.data.id;
    expect(subida.body.data.estado).not.toBe('VALIDADA');
    expect((await consultar(publica)).body.data.estado).not.toBe('VALIDADA');
    expect((await verificar(publica, { gestion: 2026, mes: 1, versionPortal: 0, fechaPago: '2026-01-20', convalidacion: { id: borradorId, version: 1 }, trabajadores: require('./convalidacion').trabajadoresDe(filas) })).status).toBe(422);

    // Retira la fila no afiliada y subsana únicamente el salario del trabajador afiliado
    let obs = (await request(app).get(`/api/portal-empleador/validacion-planillas/${borradorId}/resultados?vista=observaciones`).set(cab(publica))).body.data.items;
    const noAfiliado = obs.find(o => o.documento?.includes('NOAFIL99'));
    expect(noAfiliado).toBeTruthy();
    let r = await request(app).patch(`/api/portal-empleador/validacion-planillas/${borradorId}/registros/${noAfiliado.registroId}`)
      .set(cab(publica)).send({ version: 1, retirar: true, datos: {} });
    expect(r.status).toBe(200);

    obs = (await request(app).get(`/api/portal-empleador/validacion-planillas/${borradorId}/resultados?vista=observaciones`).set(cab(publica))).body.data.items;
    const salarial = obs.find(o => o.documento?.includes('990001'));
    expect(salarial).toBeTruthy();
    r = await request(app).patch(`/api/portal-empleador/validacion-planillas/${borradorId}/registros/${salarial.registroId}`)
      .set(cab(publica)).send({ version: 2, datos: { diasPagados: 30, haberBasico: 3500 } });
    expect(r.status).toBe(200);
    expect(r.body.data.estado).toBe('VALIDADA');
    ficha = r.body.data;
    expect(await p.persona.count()).toBe(1);
  });
  test('recupera la planilla convalidada, bloquea período no correlativo y verifica usando el motor financiero existente', async () => {
    const estadoActual = (await consultar(publica)).body.data;
    expect(estadoActual).toMatchObject({ id: ficha.id, estado: 'VALIDADA', version: ficha.version, totales: { totalTrabajadores: 1, totalHaberBasico: 3500, totalGanadoGlobal: 3500 } });
    expect((await consultar(privada)).body.data.estado).toBe('SIN_PLANILLA');
    // Intento de declarar período no correlativo (2026-03 con 2026-01 pendiente)
    const noCorrelativo = await request(app).post('/api/portal-empleador/declarar-en-linea').set(cab(privada))
      .send({ accion: 'verificar', periodo: { gestion: 2026, mes: 3, versionPortal: 0, fechaPago: '2026-03-20', trabajadores: require('./convalidacion').trabajadoresDe(filas) }, seleccion: [{ gestion: 2026, mes: 3 }], anteriores: [] });
    expect(noCorrelativo.status).toBe(400);
    expect(noCorrelativo.body.error.code).toBe('regla_correlatividad');

    const r = await verificar(publica, payload()); expect(r.status).toBe(201);
    expect(r.body.data.verificacion).toBeTruthy();
  });
  test('rechaza versiones anteriores y salarios adulterados mediante API directa', async () => {
    expect((await verificar(publica, { ...payload(), convalidacion: { id: ficha.id, version: 0 } })).status).toBe(409);
    const body = payload(); body.trabajadores[0].haberBasico = 5000;
    expect((await verificar(publica, body)).status).toBe(422);
  });
  test.each([[970001, 'PUBLICO'], [970002, 'PRIVADO']])('empresa %s (%s): observaci?n, dos rechazos, concurrencia e historial', async (empresaId, tipo) => {
    const servicio = require('../gestion-planillas/gestion.service');
    const usuario = { id: 970001 };
    const token = tipo === 'PUBLICO' ? publica : privada;
    let planillaId;
    for (let version = 1; version <= 4; version++) {
      const actual = await p.planillaSalarios.findFirst({ where: { empresaId } });
      const body = { ...payload(), versionPortal: actual?.versionPortal || 0 };
      const revision = await verificar(token, body); expect(revision.status).toBe(201);
      const envio = { periodos: [{ ...body, verificacion: revision.body.data.verificacion }], conformidad: true,
        claveOperacion: require('crypto').randomUUID(), representantePagador: { tipo: 'OTRO', nombre: 'Pagador Ficticio QA', documento: '970001' } };
      const presentaciones = await Promise.all([1, 2].map(() => request(app).post('/api/portal-empleador/declarar-en-linea').set(cab(token)).send(envio)));
      expect(presentaciones.map(r => r.status)).toEqual([201, 201]);
      expect(await p.planillaSalarios.count({ where: { empresaId } })).toBe(1);
      const d = await p.declaracionGestion.findFirst({ where: { empresaId }, orderBy: { recibidoEn: 'desc' } });
      planillaId ||= d.planillaId; expect(d.planillaId).toBe(planillaId);
      expect(await p.declaracionGestion.count({ where: { empresaId } })).toBe(version);
      const h = await request(app).get(`/api/portal-empleador/empresas/${empresaId}/mis-declaraciones`).set(cab(token));
      expect(h.body.data).toHaveLength(1);
      const documentos = require('../trazabilidad-documental/documentos.service');
      const emisor = require('../trazabilidad-documental/portal');
      const pdf = await emisor.propio(d.codigo, empresaId, 'PLANILLA_SUELDOS');
      const reimpresion = await emisor.propio(d.codigo, empresaId, 'PLANILLA_SUELDOS');
      expect(reimpresion.uuid).toBe(pdf.uuid);
      expect(Buffer.from(reimpresion.contenido).equals(Buffer.from(pdf.contenido))).toBe(true);
      expect((await documentos.verificar(pdf.uuid)).estado).toBe('VIGENTE');
      if (version < 4) {
        let detalle = await servicio.detalle(d.id, usuario);
        for (const r of detalle.requisitos.filter(r => r.aplica)) detalle = await servicio.verificar(d.id, {
          revision: detalle.revision, tipo: r.tipo, verificado: false, inconsistencia: true, observaciones: 'Documento pendiente QA',
        }, usuario);
        const estado = version === 1 ? 'OBSERVADA' : 'RECHAZADA';
        const motivo = `Devoluci?n QA ${version}`;
        const decision = await request(app).post(`/api/cotizaciones/gestion-planillas/${d.id}/decision`).set(cab(adminToken)).send({ revision: detalle.revision, tipo: estado, motivo, confirmado: true, claveOperacion: require('crypto').randomUUID() });
        expect(decision.status).toBe(200);
        expect((await documentos.verificar(pdf.uuid)).estado).toBe('SUSTITUIDO');
        await expect(emisor.propio(d.codigo, empresaId, 'PLANILLA_SUELDOS')).rejects.toMatchObject({ status: 404 });
        expect((await request(app).get(`/api/portal-empleador/trazabilidad-documental/${pdf.uuid}/archivo`).set(cab(token))).status).toBe(404);
        expect((await request(app).get(`/api/verificar/documento/${pdf.uuid}`)).body.data).toMatchObject({ uuid: pdf.uuid, estado: 'SUSTITUIDO' });
        const estadoPortal = (await request(app).get(`/api/portal-empleador/empresas/${empresaId}/mis-declaraciones`).set(cab(token))).body.data[0];
        expect(estadoPortal).toMatchObject({ estado, motivoRechazo: motivo, representantePagador: { nombre: 'Pagador Ficticio QA', documento: '970001' } });
        expect(estadoPortal.documentosAfectados.length).toBeGreaterThan(0);
        if (tipo === 'PUBLICO') {
          expect((await consultar(publica)).body.data.estado).toBe('REVALIDACION_REQUERIDA');
          const reval = await request(app).post(`/api/portal-empleador/validacion-planillas/${ficha.id}/revalidar`).set(cab(publica)).send({ version: ficha.version });
          expect(reval.status).toBe(200);
          ficha = reval.body.data;
          expect((await consultar(publica)).body.data.estado).toBe('VALIDADA');
        }
      } else {
        const historial = await servicio.historialRechazadas(d.id, usuario);
        expect(historial).toHaveLength(2);
        expect(historial.map(v => v.version)).toEqual([2, 3]);
        expect(historial.every(v => v.sustituidaPor && v.versionSustituta && v.representantes.length === 1 && v.datos.original.detalles.length === 1)).toBe(true);
        const tabRechazadas = await request(app).get(`/api/cotizaciones/gestion-planillas/rechazadas?tipoEmpleador=${tipo}`).set(cab(adminToken));
        expect(tabRechazadas.status).toBe(200);
        expect(tabRechazadas.body.data.registros).toHaveLength(2);
      }
    }
  });
  test('cambios en Afiliaciones invalidan la convalidación sin crear personas', async () => {
    await p.persona.update({ where: { id: 970001 }, data: { primerApellido: 'Actualizada' } });
    expect((await consultar(publica)).body.data.estado).not.toBe('VALIDADA');
    await expect(require('./convalidacion').exigir(p, { id: 970001, tipoEmpleador: 'PUBLICO' }, payload())).rejects.toMatchObject({ status: 422 });
    expect((await verificar(publica, payload())).status).toBe(409);
    expect(await p.persona.count()).toBe(1);
  });
  test('impide rectificar declaración de otra empresa, sobrescribir declaración aprobada/pagada o acceder al historial interno desde el Portal', async () => {
    expect((await request(app).post('/api/portal-empleador/empresas/970001/declarar-en-linea').set(cab(privada)).send(payload())).status).toBe(403);
    expect([401, 403]).toContain((await request(app).get('/api/cotizaciones/gestion-planillas/00000000-0000-4000-8000-000000000001/rechazadas').set(cab(publica))).status);
    expect([401, 403]).toContain((await request(app).get('/api/cotizaciones/gestion-planillas/rechazadas').set(cab(publica))).status);

    // Simula período aprobado/pagado para empresa privada e intenta sobrescribirlo
    const dPrivada = await p.declaracionGestion.findFirst({ where: { empresaId: 970002 }, orderBy: { recibidoEn: 'desc' } });
    await p.decisionGestion.create({ data: { declaracionId: dPrivada.id, claveOperacion: require('crypto').randomUUID(), tipo: 'APROBADA', usuarioId: 970001, funcionario: 'Revisor QA', motivo: '', checklist: [] } });
    await p.declaracionGestion.update({ where: { id: dPrivada.id }, data: { estado: 'APROBADA' } });
    await p.planillaSalarios.update({ where: { id: dPrivada.planillaId }, data: { estado: 'APROBADA' } });
    const planillaAprobada = await p.planillaSalarios.findUnique({ where: { id: dPrivada.planillaId } });
    const intentoSobrescritura = await verificar(privada, { gestion: 2026, mes: 1, fechaPago: '2026-01-20', versionPortal: planillaAprobada.versionPortal, trabajadores: require('./convalidacion').trabajadoresDe(filas) });
    expect([400, 409]).toContain(intentoSobrescritura.status);
  });
});
