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
    base = await require('../gestion-planillas/base-pruebas').preparar({
      tablasAdicionales: ['portal_planilla_validacion', 'portal_planilla_validacion_evento', 'notas_aviso', 'notas_cargo'],
    });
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
    expect((await consultar(privada)).status).toBe(403);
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
  test.each([[970001, 'PUBLICO'], [970002, 'PRIVADO']])('empresa %s (%s): observación, dos rechazos, concurrencia e historial', async (empresaId, tipo) => {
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
  }, 30000);
  test('flujo integral SIGEP para empresa pública: plantilla, carga, verificación financiera, Ventanilla original/convalidada y bloqueo privado', async () => {
    // 1. Bloqueo de empresa privada en rutas SIGEP / validacion-planillas
    const privPlantilla = await request(app).get('/api/portal-empleador/validacion-planillas/plantilla?periodo=2026-01').set(cab(privada));
    expect(privPlantilla.status).toBe(403);
    expect(privPlantilla.body.error.code).toBe('solo_empresa_publica');

    // 2. Descarga de plantilla SIGEP por la empresa pública (incluye afiliado vigente del padrón)
    const pubPlantilla = await request(app)
      .get('/api/portal-empleador/validacion-planillas/plantilla?periodo=2026-02')
      .set(cab(publica))
      .buffer(true).parse((res, fn) => { const chunks = []; res.on('data', d => chunks.push(d)); res.on('end', () => fn(null, Buffer.concat(chunks))); });
    expect(pubPlantilla.status).toBe(200);
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(pubPlantilla.body);
    const ws = wb.getWorksheet('Planilla de Sueldos');
    expect(ws).toBeTruthy();
    // Completa salario real bajo SMN (HB=2500 + BonoAnt=1000 -> TG=3500 -> AFP=444.85)
    ws.getRow(10).getCell(9).value = 2500;
    ws.getRow(10).getCell(10).value = 1000;
    ws.getRow(10).getCell(11).value = 0;
    ws.getRow(10).getCell(13).value = 0;
    ws.getRow(10).getCell(14).value = 444.85;
    ws.getRow(10).getCell(15).value = 0;
    const sigepBuffer = Buffer.from(await wb.xlsx.writeBuffer());

    // 3. Carga y validación del borrador SIGEP
    const subidaSigep = await request(app).post('/api/portal-empleador/validacion-planillas').set(cab(publica))
      .field('periodo', '2026-02').attach('archivo', sigepBuffer, 'sigep-feb-2026.xlsx');
    expect(subidaSigep.status).toBe(200);
    expect(subidaSigep.body.data.formato).toBe('SIGEP');
    expect(subidaSigep.body.data.estado).toBe('VALIDADA');

    // Aprobación simulada de enero con recibo y matriz regularizada antes de declarar febrero
    const enePub = await p.declaracionGestion.findFirst({ where: { empresaId: 970001, periodo: '2026-01' }, orderBy: { recibidoEn: 'desc' } });
    if (enePub && enePub.estado === 'PENDIENTE') {
      await p.decisionGestion.create({
        data: {
          declaracionId: enePub.id,
          claveOperacion: require('crypto').randomUUID(),
          tipo: 'APROBADA',
          usuarioId: 970001,
          funcionario: 'Revisor QA',
          motivo: '',
          checklist: [],
          recibo: {
            create: {
              numero: 'REC-QA-0001',
              total: enePub.total,
              fecha: new Date('2026-01-25'),
              datos: {},
              sello: 'QA',
              contenido: Buffer.from('%PDF-1.4\n%%EOF'),
            },
          },
        },
      });
      await p.declaracionGestion.update({ where: { id: enePub.id }, data: { estado: 'APROBADA' } });
      await p.planillaSalarios.update({ where: { id: enePub.planillaId }, data: { estado: 'APROBADA' } });
      await p.matrizControlAportes.upsert({
        where: { empresaId_periodoGestion_periodoMes: { empresaId: 970001, periodoGestion: 2026, periodoMes: 1 } },
        create: { empresaId: 970001, periodoGestion: 2026, periodoMes: 1, planillaSalariosId: enePub.planillaId, estadoAporte: 'VIGENTE', fechaPago: new Date('2026-01-25'), fechaVencimiento: new Date('2026-02-28'), montoAdeudado: 0 },
        update: { estadoAporte: 'VIGENTE', fechaPago: new Date('2026-01-25'), montoAdeudado: 0 },
      });
    }

    // 4. Consulta y declaración en línea conservando formato SIGEP, AFP origen y nivelación SMN
    const fichaFeb = (await request(app).get('/api/portal-empleador/validacion-planillas/periodo/2026-02').set(cab(publica))).body.data;
    expect(fichaFeb.formato).toBe('SIGEP');
    expect(fichaFeb.trabajadores[0]).toMatchObject({ ci: '990001', haberBasico: 2500, bonoAntiguedad: 1000, afp: 444.85, origenSigep: true });

    const reqFeb = { gestion: 2026, mes: 2, fechaPago: '2026-02-20', versionPortal: 0, convalidacion: { id: fichaFeb.id, version: fichaFeb.version }, trabajadores: fichaFeb.trabajadores };
    const revFeb = await request(app).post('/api/portal-empleador/declarar-en-linea').set(cab(publica))
      .send({ accion: 'verificar', periodo: reqFeb, seleccion: [{ gestion: 2026, mes: 2 }], anteriores: [] });
    expect(revFeb.status).toBe(201);
    const presFeb = await request(app).post('/api/portal-empleador/declarar-en-linea').set(cab(publica)).send({
      periodos: [{ ...reqFeb, verificacion: revFeb.body.data.verificacion }],
      conformidad: true,
      claveOperacion: require('crypto').randomUUID(),
      representantePagador: { tipo: 'OTRO', nombre: 'Pagador SIGEP QA', documento: '970001' },
    });
    expect(presFeb.status).toBe(201);
    expect(presFeb.body.data.declaraciones[0].totales).toMatchObject({
      totalGanadoGlobal: 3500,
      subtotalPlanillaGeneral: 350,
      subtotalPlanillaDiferencia: 80,
      totalConsolidadoAporte: 430,
      totalAfp1271: 444.85,
      totalLiquidoPagable: 3055.15,
    });

    // 5. Ventanilla: descarga Excel original, Excel convalidado y PDF trazable SIGEP
    const decFeb = await p.declaracionGestion.findFirst({ where: { empresaId: 970001, periodo: '2026-02' }, orderBy: { recibidoEn: 'desc' } });
    const origResp = await request(app)
      .get(`/api/cotizaciones/gestion-planillas/${decFeb.id}/sigep/original`).set(cab(adminToken))
      .buffer(true).parse((res, fn) => { const chunks = []; res.on('data', d => chunks.push(d)); res.on('end', () => fn(null, Buffer.concat(chunks))); });
    expect(origResp.status).toBe(200);
    expect(Buffer.compare(origResp.body, sigepBuffer)).toBe(0);

    const convResp = await request(app)
      .get(`/api/cotizaciones/gestion-planillas/${decFeb.id}/sigep/convalidada`).set(cab(adminToken))
      .buffer(true).parse((res, fn) => { const chunks = []; res.on('data', d => chunks.push(d)); res.on('end', () => fn(null, Buffer.concat(chunks))); });
    expect(convResp.status).toBe(200);
    expect(convResp.body.length).toBeGreaterThan(2000);

    const pdfSigep = await request(app).post(`/api/cotizaciones/gestion-planillas/${decFeb.id}/documentos-portal/PLANILLA_SUELDOS`).set(cab(adminToken));
    expect(pdfSigep.status).toBe(200);

    // 6. Control IDOR y aislamiento de rol: privada/empresa ajena bloqueada en exportación SIGEP y rutas de Ventanilla
    expect((await request(app).get(`/api/portal-empleador/validacion-planillas/${fichaFeb.id}/excel`).set(cab(privada))).status).toBe(403);
    expect([401, 403]).toContain((await request(app).get(`/api/cotizaciones/gestion-planillas/${decFeb.id}/sigep/original`).set(cab(publica))).status);
  }, 30000);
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
