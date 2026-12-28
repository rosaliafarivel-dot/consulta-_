jest.mock('../modulos/modulos.service', () => ({ listarModulos: jest.fn(async ({ rolId }) => rolId === 1 ? [{ mdl_ruta: '/cotizaciones' }] : []) }));
jest.mock('../../services/ufv.service', () => ({ obtenerUfv: jest.fn(), consultarRango: jest.fn() }));
const UfvService = require('../../services/ufv.service');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');

jest.mock('../../config/prisma-client', () => ({
  accesoPortal: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
  declaracionGestion: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({ id: 100, codigo: 'NTC-LP-26-000001', total: '330.00' }),
    findFirst: jest.fn().mockResolvedValue(null),
  },
  eventoGestion: { create: jest.fn().mockResolvedValue({}) },
  representantePagadorGestion: { create: jest.fn().mockResolvedValue({}) },
  $queryRaw: jest.fn().mockResolvedValue([]),
  usuario: { findUnique: jest.fn().mockResolvedValue({ id: 1, srs_usuario: 'admin' }) },
  eventoTrazabilidad: { create: jest.fn().mockResolvedValue({}) },
  empresa: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
  },
  planillaSalarios: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  detalleAporte: { deleteMany: jest.fn() },
  afiliacion: { findMany: jest.fn() },
  matrizControlAportes: {
    findUnique: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
    upsert: jest.fn(),
    count: jest.fn(),
  },
  liquidacionMora: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  periodoCongelamientoMora: { findMany: jest.fn().mockResolvedValue([]) },
  sancionPlanilla: {
    findMany: jest.fn(),
  },
  bloqueoMora: {
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn(),
  },
  convenioPago: {
    create: jest.fn(),
    findFirst: jest.fn().mockResolvedValue(null),
    findMany: jest.fn(),
    findUnique: jest.fn(),
    update: jest.fn(),
  },
  cuotaConvenio: {
    findUnique: jest.fn(),
    update: jest.fn(),
    count: jest.fn(),
  },
  notaAviso: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  notaCargo: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  informeCoactivo: {
    create: jest.fn(),
    findMany: jest.fn(),
  },
  $transaction: jest.fn((cb) => {
    if (typeof cb === 'function') {
      const tx = require('../../config/prisma-client');
      return cb(tx);
    }
    return Promise.all(cb);
  }),
}));

const prisma = require('../../config/prisma-client');
const app = require('../../app');

describe('Cotizaciones API Routes End-to-End Express Integration', () => {
  let token, tokenPortal, acceso;

  beforeAll(() => {
    acceso = { empresaId: 1, numeroPatronal: 'QA-1', activo: true, version: 1, debeCambiarPassword: false, passwordHash: require('bcrypt').hashSync('ClaveFixture123!', 4), empresa: { id: 1, estado: 'activo', nit: '1028492024', razonSocial: 'Empresa QA' } };
    tokenPortal = jwt.sign({ sub: 'empleador-1', empresaId: 1, version: 1, rolCodigo: 'PORTAL_EMPLEADOR' }, env.jwtSecret, { audience: 'portal-empleador' });
    token = jwt.sign({ sub: 1, rolId: 1, rolCodigo: 'admin' }, env.jwtSecret, { expiresIn: '1h' });
  });

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.accesoPortal.findUnique.mockResolvedValue(acceso); prisma.accesoPortal.findFirst.mockResolvedValue(acceso);
    UfvService.consultarRango.mockResolvedValue({ registros: [], ultimaFechaDisponible: null });
    prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'MINERA BOLIVIA' });
  });

  test.each([
    ['PUBLICO', 'PUBLICO'],
    ['PRIVADO', 'PRIVADO'],
    ['MICROEMPRESA', null],
    ['', null],
  ])('deriva el contexto patronal de Afiliaciones (%s)', async (tipoEmpleador, contextoEmpresa) => {
    const empresa = { ...acceso.empresa, tipoEmpleador, sector: 'PRIVADO' };
    prisma.accesoPortal.findFirst.mockResolvedValue({ ...acceso, empresa });
    const login = await request(app).post('/api/portal-empleador/auth')
      .send({ numeroPatronal: acceso.numeroPatronal, contrasena: 'ClaveFixture123!', contextoEmpresa: 'PRIVADO' });
    expect(login.status).toBe(200);
    expect(login.body.data.empresa.contextoEmpresa).toBe(contextoEmpresa);
    expect(jwt.decode(login.body.data.token).rolCodigo).toBe('PORTAL_EMPLEADOR');
    expect(jwt.decode(login.body.data.token)).not.toHaveProperty('contextoEmpresa');
  });

  test('recupera el contexto vigente de la empresa vinculada a la sesión', async () => {
    prisma.accesoPortal.findUnique.mockResolvedValue({
      ...acceso, debeCambiarPassword: true, empresa: { ...acceso.empresa, tipoEmpleador: 'PUBLICO' },
    });
    const perfil = await request(app).get('/api/portal-empleador/sesion')
      .set('Authorization', `Bearer ${tokenPortal}`);
    expect(perfil.status).toBe(200);
    expect(perfil.body.data).toMatchObject({ id: 1, contextoEmpresa: 'PUBLICO', debeCambiarPassword: true });
    expect(perfil.body.data).not.toHaveProperty('passwordHash');
    expect(perfil.headers['cache-control']).toBe('no-store');
  });

  test('la sesión patronal carece de acceso a la edición de empresas de Afiliaciones', async () => {
    const respuesta = await request(app).put('/api/empresas/1')
      .set('Authorization', `Bearer ${tokenPortal}`)
      .send({ mpr_tipo_empleador: 'PUBLICO' });
    expect(respuesta.status).toBe(403);
  });

  test('permite validacion-planillas solo a empresas con tipoEmpleador PUBLICO y rechaza PRIVADO/otros con 403', async () => {
    prisma.accesoPortal.findUnique.mockResolvedValue({
      ...acceso,
      empresa: { ...acceso.empresa, tipoEmpleador: 'PUBLICO' },
    });
    const okPublica = await request(app).get('/api/portal-empleador/validacion-planillas/campos')
      .set('Authorization', `Bearer ${tokenPortal}`);
    expect(okPublica.status).toBe(200);

    for (const tipoNoPublico of ['PRIVADO', 'MIXTO', 'MICROEMPRESA', '']) {
      prisma.accesoPortal.findUnique.mockResolvedValue({
        ...acceso,
        empresa: { ...acceso.empresa, tipoEmpleador: tipoNoPublico },
      });
      const rechazo = await request(app).get('/api/portal-empleador/validacion-planillas/campos')
        .set('Authorization', `Bearer ${tokenPortal}`);
      expect(rechazo.status).toBe(403);
    }
  });

  test('POST /api/cotizaciones/calcular-aporte - devuelve simulación SMN por Haber Básico incluso con bonos', async () => {
    const res = await request(app)
      .post('/api/cotizaciones/calcular-aporte')
      .set('Authorization', `Bearer ${token}`)
      .send({
        totalGanado: 3500,
        haberBasico: 2500,
        tipoPlanilla: 'ACTIVO_10',
      });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        esPlanillaDiferencia: true,
        esMenorSmn: true,
        smnVigente: 3300,
        baseCalculo: 800,
        porcentajeAporte: 10,
        aporteBase10: 350,
        diferenciaSmn: 800,
        aporteDiferencia10: 80,
        aporteTotalTrabajador: 430,
        montoAporte: 430,
      })
    );
  });

  test('GET /api/empresas/:empresaId/cotizaciones/planillas - lista planillas de la empresa', async () => {
    prisma.planillaSalarios.findMany.mockResolvedValue([
      {
        id: 1,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 1,
        fechaPresentacion: new Date('2026-02-10'),
        numeroEmpleados: 5,
        tipoPlanilla: 'ACTIVO_10',
        estado: 'PRESENTADA',
        totalAporte: 1500,
        observaciones: null,
        detalles: [],
        liquidaciones: [],
        sancion: null,
      },
    ]);

    const res = await request(app)
      .get('/api/empresas/1/cotizaciones/planillas')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body.data)).toBe(true);
    expect(res.body.data[0].pls_id).toBe(1);
    expect(res.body.data[0].pls_total_aporte).toBe(1500);
  });

  test('POST /api/empresas/:empresaId/cotizaciones/planillas - crea planilla con líneas', async () => {
    prisma.matrizControlAportes.findUnique.mockResolvedValue(null);

    const fakePlanilla = {
      id: 10,
      empresaId: 1,
      periodoGestion: 2026,
      periodoMes: 2,
      fechaPresentacion: new Date('2026-03-10'),
      numeroEmpleados: 1,
      tipoPlanilla: 'ACTIVO_10',
      estado: 'PRESENTADA',
      totalAporte: 500,
      detalles: [],
      liquidaciones: [],
      sancion: null,
    };

    prisma.planillaSalarios.create.mockResolvedValue(fakePlanilla);
    prisma.matrizControlAportes.upsert.mockResolvedValue({});

    const res = await request(app)
      .post('/api/empresas/1/cotizaciones/planillas')
      .set('Authorization', `Bearer ${token}`)
      .send({
        periodoGestion: 2026,
        periodoMes: 2,
        fechaPresentacion: '2026-03-10',
        tipoPlanilla: 'ACTIVO_10',
        lineas: [
          {
            ciTrabajador: '5544332',
            nombreTrabajador: 'CARLOS MAMANI',
            totalGanado: 5000,
            haberBasico: 5000,
          },
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.pls_id).toBe(10);
    expect(res.body.data.pls_total_aporte).toBe(500);
  });

  test('GET /api/empresas/:empresaId/cotizaciones/matriz - obtiene matriz anual de aportes', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      {
        id: 1,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 1,
        estadoAporte: 'VIGENTE',
        fechaVencimiento: new Date('2026-02-28'),
        fechaPago: new Date('2026-02-15'),
        montoAdeudado: 0,
        planillaSalariosId: 1,
      },
    ]);

    const res = await request(app)
      .get('/api/empresas/1/cotizaciones/matriz')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data[0].mca_estado_aporte).toBe('VIGENTE');
    expect(res.body.data[0].mca_monto_adeudado).toBe(0);
  });

  test('POST /api/empresas/:empresaId/cotizaciones/pagos - asienta pago de aporte', async () => {
    prisma.matrizControlAportes.upsert.mockResolvedValue({
      id: 1,
      empresaId: 1,
      periodoGestion: 2026,
      periodoMes: 1,
      estadoAporte: 'VIGENTE',
      fechaVencimiento: new Date('2026-02-28'),
      fechaPago: new Date('2026-02-10'),
      montoAdeudado: 0,
    });
    prisma.matrizControlAportes.count.mockResolvedValue(0);

    const res = await request(app)
      .post('/api/empresas/1/cotizaciones/pagos')
      .set('Authorization', `Bearer ${token}`)
      .send({
        periodoGestion: 2026,
        periodoMes: 1,
        fechaPago: '2026-02-10',
      });

    expect(res.status).toBe(200);
    expect(res.body.data.ok).toBe(true);
  });

  test('POST /api/cotizaciones/planillas/:id/liquidar-mora - genera liquidación DS 25714', async () => {
    UfvService.obtenerUfv.mockResolvedValueOnce(2.4512).mockResolvedValueOnce(2.5184);
    prisma.planillaSalarios.findUnique.mockResolvedValue({
      id: 20,
      empresaId: 1,
      periodoGestion: 2026,
      periodoMes: 1,
      totalAporte: 1000,
      matrizControl: { fechaVencimiento: new Date('2026-02-28') },
    });

    prisma.liquidacionMora.create.mockResolvedValue({
      id: 5,
      planillaSalariosId: 20,
      fechaLiquidacion: new Date('2026-04-15'),
      ufvVencimiento: 2.4512,
      ufvLiquidacion: 2.5184,
      factorUfv: 1.02741514,
      montoOriginal: 1000,
      montoActualizadoUfv: 1027.42,
      diasMora: 46,
      tasaInteresBcb: 4.5,
      interesesMora: 5.83,
      multaSobreIntereses: 0.58,
      totalLiquidado: 1033.83,
      estado: 'CALCULADA',
    });
    prisma.matrizControlAportes.upsert.mockResolvedValue({});
    prisma.bloqueoMora.findFirst.mockResolvedValue(null);
    prisma.bloqueoMora.create.mockResolvedValue({ id: 1, empresaId: 1, estado: 'ACTIVO' });

    const res = await request(app)
      .post('/api/cotizaciones/planillas/20/liquidar-mora')
      .set('Authorization', `Bearer ${token}`)
      .send({
        tasaInteresBcb: 4.5,
      });

    expect(res.status).toBe(201);
    expect(res.body.data.lqm_id).toBe(5);
    expect(res.body.data.lqm_monto_total_deuda).toBe(1033.83);
  });

  test('GET /api/empresas/:empresaId/cotizaciones/bloqueo - devuelve bloqueo activo', async () => {
    prisma.bloqueoMora.findFirst.mockResolvedValue({
      id: 8,
      empresaId: 1,
      fechaInicio: new Date('2026-01-01'),
      estado: 'ACTIVO',
      soloEmergencias: true,
      motivoBloqueo: 'Mora acumulada',
    });

    const res = await request(app)
      .get('/api/empresas/1/cotizaciones/bloqueo')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.blm_estado).toBe('ACTIVO');
    expect(res.body.data.blm_solo_emergencias).toBe(true);
  });

  test('POST /api/empresas/:empresaId/cotizaciones/bloqueo/levantar - levanta bloqueo con motivo', async () => {
    prisma.bloqueoMora.findFirst.mockResolvedValue({ id: 8, empresaId: 1, estado: 'ACTIVO' });
    prisma.bloqueoMora.update.mockResolvedValue({
      id: 8,
      empresaId: 1,
      estado: 'LEVANTADO',
      fechaInicio: new Date('2026-01-01'),
      fechaFin: new Date(),
      motivoLevantamiento: 'Acuerdo suscrito',
      soloEmergencias: true,
    });

    const res = await request(app)
      .post('/api/empresas/1/cotizaciones/bloqueo/levantar')
      .set('Authorization', `Bearer ${token}`)
      .send({ motivoLevantamiento: 'Acuerdo suscrito' });

    expect(res.status).toBe(200);
    expect(res.body.data.blm_estado).toBe('LEVANTADO');
    expect(res.body.data.blm_motivo_levantamiento).toBe('Acuerdo suscrito');
  });

  test('POST /api/cotizaciones/convenios - crea convenio de pago', async () => {
    prisma.convenioPago.create.mockResolvedValue({
      id: 33,
      empresaId: 1,
      numeroConvenio: 'CONV-2026-999',
      fechaSuscripcion: new Date('2026-03-01'),
      montoTotal: 15000,
      cuotaInicial: 4500,
      saldoInsoluto: 10500,
      numeroCuotas: 12,
      tasaInteresMensual: 1,
      estado: 'VIGENTE',
      cuotasIncumplidas: 0,
      aportesCorreientesAlDia: true,
      cuotas: [],
    });
    prisma.matrizControlAportes.updateMany.mockResolvedValue({ count: 1 });

    const res = await request(app)
      .post('/api/cotizaciones/convenios')
      .set('Authorization', `Bearer ${token}`)
      .send({
        empresaId: 1,
        montoTotal: 15000,
        cuotaInicial: 4500,
        numeroCuotas: 12,
        numeroReciboOficial: 'RO-2026-0001',
        fechaReciboOficial: '2026-03-01',
        hojaRuta: 'HR-2026-100',
        fechaHojaRuta: '2026-03-01',
        citeInformeTecnico: 'CSC/COT/IT-001/2026',
        matriculaSeprec: '123456789',
        testimonioPoder: '123/2025',
        testimonioConstitucion: '456/2020',
        requisitosPresentados: [
          'Nota de solicitud',
          'Fotocopia NIT',
          'Matrícula SEPREC',
          'Testimonio de Poder',
          'Escritura de Constitución',
          'Cédula de Identidad Rep. Legal',
          'Planillas adeudadas',
          'Recibo Oficial 30%',
        ],
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cvp_id).toBe(33);
    expect(res.body.data.cvp_saldo_insoluto).toBe(10500);
  });

  // ─── Pruebas del Portal Externo del Empleador ──────────────────────────────
  describe('Portal del Empleador (/api/portal-empleador)', () => {
    test('autentica el patronal de nueve dígitos ingresado sin guiones', async () => {
      const numeroPatronal = '730-88-1001';
      prisma.accesoPortal.findFirst.mockImplementation(async ({ where }) =>
        where.numeroPatronal === numeroPatronal ? { ...acceso, numeroPatronal } : null
      );

      const res = await request(app).post('/api/portal-empleador/auth')
        .send({ numeroPatronal: '730881001', contrasena: 'ClaveFixture123!' });

      expect(res.status).toBe(200);
      expect(res.body.data.empresa.numeroPatronal).toBe(numeroPatronal);
    });

    test('POST /api/portal-empleador/auth - autentica empresa por NIT y genera token', async () => {
      prisma.empresa.findFirst.mockResolvedValue({
        id: 1,
        razonSocial: 'MINERA BOLIVIA S.A.',
        nit: '1028492024',
        tipoEmpleador: 'PRIVADO',
      });

      const res = await request(app)
        .post('/api/portal-empleador/auth').set('Authorization', `Bearer ${tokenPortal}`)
        .send({ nit: '1028492024', contrasena: 'ClaveFixture123!' });

      expect(res.status).toBe(200);
      expect(res.body.data.token).toBeDefined();
      expect(res.body.data.empresa.nit).toBe('1028492024');
      expect(res.body.data.empresa.numeroPatronal).toBeDefined();
    });

    test('GET /api/portal-empleador/empresas-demo - no publica un padrón de demostración', async () => {
      const res = await request(app).get('/api/portal-empleador/empresas-demo').set('Authorization', `Bearer ${tokenPortal}`);
      expect(res.status).toBe(404);
    });

    test('bloquea rutas retiradas de importación y descarga de Excel OVT', async () => {
      for (const [metodo, ruta, auth, esperado] of [
        ['get', '/api/empresas/1/cotizaciones/planillas/plantilla-ovt', token, 400],
        ['post', '/api/empresas/1/cotizaciones/planillas/importar', token, 404],
        ['get', '/api/cotizaciones/planillas/plantilla-ovt', token, 400],
        ['get', '/api/portal-empleador/empresas/1/plantilla-ovt', tokenPortal, 404],
        ['post', '/api/portal-empleador/empresas/1/pre-declarar-excel', tokenPortal, 404],
      ]) {
        const res = await request(app)[metodo](ruta).set('Authorization', `Bearer ${auth}`);
        expect(res.status).toBe(esperado);
        expect(res.headers['content-type']).not.toContain('spreadsheetml.sheet');
      }
    });

    test('GET /api/portal-empleador/empresas/:empresaId/mis-declaraciones - lista planillas de la empresa', async () => {
      prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'MINERA BOLIVIA S.A.' });
      prisma.planillaSalarios.findMany.mockResolvedValue([
        {
          id: 999,
          empresaId: 1,
          periodoGestion: 2026,
          periodoMes: 4,
          tipoPlanilla: 'ACTIVO_10',
          estado: 'BORRADOR',
          totalGanado: 2500,
          montoTotalAporte: 330, totalAporte: 330, declaracionesGestion: [],
          numeroEmpleados: 1,
          fechaPresentacion: new Date('2026-04-10'),
          detalles: [],
        },
      ]);

      const res = await request(app).get('/api/portal-empleador/empresas/1/mis-declaraciones').set('Authorization', `Bearer ${tokenPortal}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data[0].pls_estado).toBe('BORRADOR');
      expect(res.body.data[0].estadoDescripcion).toContain('No presentada');
    });

    test('GET /api/portal-empleador/empresas/:empresaId/autogenerar-planilla - no inventa dependientes si las fuentes están vacías', async () => {
      prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'MINERA BOLIVIA S.A.', nit: '1028492024' });
      prisma.planillaSalarios.findFirst.mockResolvedValue(null);
      prisma.afiliacion.findMany.mockResolvedValue([]);

      const res = await request(app).get('/api/portal-empleador/empresas/1/autogenerar-planilla?gestion=2026&mes=4').set('Authorization', `Bearer ${tokenPortal}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toBeDefined();
      expect(res.body.data.empresa.id).toBe(1);
      expect(res.body.data.trabajadores.length).toBe(0);
      expect(res.body.data.totales.trabajadoresBajoSmn).toBe(0);
      expect(res.body.data.tabla1_planillaGeneral).toBeDefined();
      expect(res.body.data.tabla2_diferenciaSmn).toBeDefined();
      expect(res.body.data.cuadroContable3Renglones).toBeDefined();
    });

    test('GET /api/portal-empleador/empresas/:empresaId/periodos-sugeridos - detecta mora y período sugerido', async () => {
      prisma.empresa.findUnique.mockResolvedValue({
        id: 1,
        razonSocial: 'MINERA BOLIVIA S.A.',
        nit: '1028492024',
        fechaAfiliacion: new Date('2026-09-01'),
      });
      prisma.planillaSalarios.findMany.mockResolvedValue([]);
      prisma.matrizControlAportes.findMany.mockResolvedValue([
        { empresaId: 1, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'EN_MORA' },
      ]);

      const res = await request(app)
        .get('/api/portal-empleador/empresas/1/periodos-sugeridos')
        .set('Authorization', `Bearer ${tokenPortal}`);
      expect(res.status).toBe(200);
      expect(res.body.data.enMoraCount).toBeGreaterThanOrEqual(1);
      expect(res.body.data.periodoSugerido).toEqual(
        expect.objectContaining({ gestion: 2026, mes: 9, estadoPeriodo: 'EN_MORA' })
      );
    });

    test('POST /api/portal-empleador/empresas/:empresaId/declarar-en-linea - guarda planilla en PRESENTADA y genera código de trámite', async () => {
      UfvService.consultarRango.mockResolvedValue({
        registros: [
          { fecha: '2026-05-31', valor: 3.35141 },
          { fecha: '2026-05-27', valor: 3.35141 },
        ],
        ultimaFechaDisponible: '2026-05-27',
      });
      prisma.empresa.findUnique.mockResolvedValue({
        id: 1,
        razonSocial: 'MINERA BOLIVIA S.A.',
        nit: '1028492024',
        fechaAfiliacion: new Date('2026-04-01'),
      });
      prisma.planillaSalarios.findMany.mockResolvedValue([]);
      prisma.matrizControlAportes.findMany.mockResolvedValue([]);
      prisma.matrizControlAportes.findUnique.mockResolvedValue(null);
      prisma.matrizControlAportes.upsert.mockResolvedValue({});
      prisma.planillaSalarios.findUnique.mockResolvedValue(null);
      let mockGuardada = null;
      let mockExpediente = null;
      prisma.declaracionGestion.create.mockImplementation(async ({ data }) => (mockExpediente = { ...data, id: 'expediente-qa' }));
      prisma.declaracionGestion.findUnique.mockImplementation(async ({ where }) => mockExpediente?.envioId === where.envioId ? mockExpediente : null);
      prisma.planillaSalarios.create.mockImplementation(async ({ data }) => {
        mockGuardada = {
          ...data,
          id: 777,
          creadoEn: new Date(),
          estado: 'BORRADOR',
          versionPortal: 1,
          detalles: data.detalles?.create || [],
        };
        return mockGuardada;
      });
      prisma.planillaSalarios.update.mockImplementation(async ({ data }) => {
        mockGuardada = {
          ...mockGuardada,
          ...data,
          versionPortal: (mockGuardada?.versionPortal || 0) + 1,
        };
        return mockGuardada;
      });
      prisma.planillaSalarios.findUnique.mockImplementation(async ({ where }) => {
        if (where?.id === 777) return mockGuardada;
        return null;
      });

      const payload = {
        presentar: true,
        claveOperacion: '11111111-2222-3333-4444-555555555555',
        gestion: 2026,
        mes: 4,
        fechaPago: '2026-05-28',
        trabajadores: [
          {
            ci: '7821940 OR',
            apellidosNombres: 'CONDORI ROJAS LUCIA',
            cargo: 'AUXILIAR DE LIMPIEZA',
            haberBasico: 2500,
            totalGanado: 2500,
            diasPagados: 30,
            sexo: 'M',
          },
        ],
      };

      const verificar = await request(app)
        .post('/api/portal-empleador/empresas/1/declarar-en-linea').set('Authorization', `Bearer ${tokenPortal}`)
        .send({ accion: 'verificar', periodo: payload, seleccion: [{ gestion: 2026, mes: 4 }], anteriores: [] });
      expect(verificar.status).toBe(201);
      const res = await request(app)
        .post('/api/portal-empleador/empresas/1/declarar-en-linea').set('Authorization', `Bearer ${tokenPortal}`)
        .send({ ...payload, conformidad: true, verificacion: verificar.body.data.verificacion,
          representantePagador: { tipo: 'OTRO', nombre: 'Persona QA', documento: '12345' } });

      expect(res.status).toBe(201);
      expect(res.body.data.codigoTramite).toMatch(/^NTC-[A-Z]{2}-\d{2}-\d{6}$/);
      expect(res.body.data.sha256).toBeDefined();
      expect(res.body.data.pls_estado).toBe('PRESENTADA');
      expect(prisma.matrizControlAportes.upsert).toHaveBeenCalled();
      expect(res.body.data.tabla2_diferenciaSmn).toBeDefined();
      expect(res.body.data.importeTotalACancelar).toBe(330);
      const obsGuardada = prisma.planillaSalarios.create.mock.calls[0][0].data.observaciones;
      expect(obsGuardada).toContain('LIQUIDACION_PORTAL:');
      expect(obsGuardada).toContain('"cot01"');
    });
  });
  test('el API rechaza UFV manipulada en previsualización, declaración y liquidación interna', async () => {
    for (const ruta of ['/api/portal-empleador/liquidacion/previsualizar', '/api/portal-empleador/empresas/1/declarar-en-linea', '/api/cotizaciones/planillas/20/liquidar-mora']) {
      const res = await request(app).post(ruta).set('Authorization', `Bearer ${ruta.includes('portal-empleador') ? tokenPortal : token}`).send({ ufvLiquidacion: 999 });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('ufv_no_editable');
    }
    expect(prisma.planillaSalarios.create).not.toHaveBeenCalled();
    expect(prisma.liquidacionMora.create).not.toHaveBeenCalled();
  });

  test('no guarda ni genera CUT si falta UFV requerida, aunque el navegador envíe un total', async () => {
    const res = await request(app).post('/api/portal-empleador/empresas/1/declarar-en-linea').set('Authorization', `Bearer ${tokenPortal}`).send({
      gestion: 2026, mes: 8, fechaPago: '2026-10-29', importeTotalACancelar: 1,
      trabajadores: [{ haberBasico: 4000 }]
    });
    expect(res.status).toBe(422);
    expect(res.body.error.code).toBe('ufv_no_disponible');
    expect(prisma.planillaSalarios.create).not.toHaveBeenCalled();
    expect(prisma.planillaSalarios.update).not.toHaveBeenCalled();
  });

  test('la previsualización respeta la base original del portal y el gráfico', async () => {
    UfvService.consultarRango.mockResolvedValue({ registros: [
      { fecha: '2026-09-30', valor: 3.35141 }, { fecha: '2026-10-28', valor: 3.36481 }
    ], ultimaFechaDisponible: '2026-10-28' });
    const res = await request(app).post('/api/portal-empleador/liquidacion/previsualizar').set('Authorization', `Bearer ${tokenPortal}`).send({
      gestion: 2026, mes: 8, fechaPago: '2026-10-29',
      trabajadores: [{ haberBasico: 4000 }, { haberBasico: 0 }, { haberBasico: 2000, tipoPersonal: 'RENTISTA' }]
    });
    expect(res.status).toBe(200);
    // 400 + nivelación 330 + rentista 60: no aplica nuevamente el 10%.
    expect(res.body.data.resultado.aporteBaseMora).toBe(790);
    expect(res.body.data.puntos.at(-1)).toMatchObject(res.body.data.resultado);
  });

  test('bloquea rutas de recibos oficiales y tesorería retiradas de main', async () => {
    for (const [metodo, ruta] of [
      ['get', '/api/tesoreria/recibos'],
      ['get', '/api/recibos/1'],
      ['post', '/api/cotizaciones/recibo-aportes/generar'],
      ['post', '/api/portal-empleador/recibo-aportes/generar'],
      ['post', '/api/portal-empleador/pago/reportar'],
    ]) {
      const res = await request(app)[metodo](ruta).set('Authorization', `Bearer ${ruta.includes('portal-empleador') ? tokenPortal : token}`);
      expect(res.status).toBe(404);
    }
  });

  test('proceso coactivo activo: devuelve procesoCoactivo en /auth, bloquea declaraciones (423) y permite Mis declaraciones (200)', async () => {
    const informesCoactivosMock = [
      { id: 10, numeroInforme: 'INF-COAC-01', fechaEmision: new Date('2026-07-20T00:00:00Z'), detallePeriodos: '["2026-05"]', notaCargo: { periodoMora: '2026-05' } },
      { id: 11, numeroInforme: 'INF-COAC-02', fechaEmision: new Date('2026-08-18T00:00:00Z'), detallePeriodos: '["2026-06"]', notaCargo: { periodoMora: '2026-06' } },
    ];
    prisma.informeCoactivo.findMany.mockResolvedValueOnce(informesCoactivosMock);
    prisma.matrizControlAportes.findMany.mockResolvedValueOnce([]);
    const authRes = await request(app).post('/api/portal-empleador/auth').send({ nit: '1028492024', contrasena: 'ClaveFixture123!' });
    expect(authRes.status).toBe(200);
    expect(authRes.body.data.procesoCoactivo).toMatchObject({
      activo: true,
      fechaInicioIso: '2026-07-20',
      fechaInicio: '20/07/2026',
      periodos: ['mayo 2026', 'junio 2026'],
      periodosTexto: 'mayo 2026 a junio 2026',
      numeroInforme: 'INF-COAC-01',
    });

    for (const [metodo, ruta, body] of [
      ['post', '/api/portal-empleador/empresas/1/declarar-en-linea', { gestion: 2026, mes: 8, trabajadores: [{ haberBasico: 4000 }] }],
      ['get', '/api/portal-empleador/empresas/1/autogenerar-planilla?gestion=2026&mes=8', null],
      ['post', '/api/portal-empleador/liquidacion/previsualizar', { gestion: 2026, mes: 8, fechaPago: '2026-10-29', trabajadores: [{ haberBasico: 4000 }] }],
    ]) {
      prisma.informeCoactivo.findMany.mockResolvedValueOnce(informesCoactivosMock);
      prisma.matrizControlAportes.findMany.mockResolvedValueOnce([]);
      const req = request(app)[metodo](ruta).set('Authorization', `Bearer ${tokenPortal}`);
      const res = body ? await req.send(body) : await req;
      expect(res.status).toBe(423);
      expect(res.body.error.code).toBe('PROCESO_COACTIVO_PENDIENTE');
    }

    prisma.informeCoactivo.findMany.mockResolvedValueOnce(informesCoactivosMock);
    prisma.matrizControlAportes.findMany.mockResolvedValueOnce([]);
    const histRes = await request(app).get('/api/portal-empleador/empresas/1/mis-declaraciones').set('Authorization', `Bearer ${tokenPortal}`);
    expect(histRes.status).toBe(200);
  });

  test('POST /api/portal-empleador/registro-nuevo activa cuenta por Número Patronal y rechaza si ya existe (409)', async () => {
    const nuevaEmpresa = {
      id: 77,
      razonSocial: 'Nueva Empresa SRL',
      nit: '7788990011',
      numeroPatronal: '730-01-0077',
      tipoEmpleador: 'PRIVADO',
      estado: 'alta',
      accesoPortal: null,
    };
    prisma.empresa.findFirst.mockResolvedValueOnce(nuevaEmpresa);
    prisma.accesoPortal.create.mockResolvedValueOnce({
      empresaId: 77,
      numeroPatronal: '730-01-0077',
      debeCambiarPassword: false,
      activo: true,
      version: 1,
    });

    const okRes = await request(app)
      .post('/api/portal-empleador/registro-nuevo')
      .send({ numeroPatronal: '730010077', contrasena: 'NuevaClave2026!' });
    expect(okRes.status).toBe(201);
    expect(okRes.body.data.token).toBeDefined();
    expect(okRes.body.data.empresa.numeroPatronal).toBe('730-01-0077');

    prisma.empresa.findFirst.mockResolvedValueOnce({
      ...nuevaEmpresa,
      accesoPortal: { empresaId: 77, numeroPatronal: '730-01-0077', activo: true, version: 1 },
    });
    const dupRes = await request(app)
      .post('/api/portal-empleador/registro-nuevo')
      .send({ numeroPatronal: '730-01-0077', contrasena: 'NuevaClave2026!' });
    expect(dupRes.status).toBe(409);
  });

  test('recuperación de contraseña valida correo de Afiliaciones y restablece clave con código', async () => {
    const empConCorreo = {
      id: 88,
      razonSocial: 'Empresa Correo SRL',
      nit: '8899001122',
      numeroPatronal: '730-01-0088',
      tipoEmpleador: 'PRIVADO',
      estado: 'alta',
      correoOficial: 'planillas@empresacorreo.bo',
      correoRepresentante: null,
      correoNotificaciones: null,
      accesoPortal: { empresaId: 88, numeroPatronal: '730-01-0088', activo: true, version: 1 },
    };

    prisma.empresa.findFirst.mockResolvedValueOnce(empConCorreo);
    const badMail = await request(app)
      .post('/api/portal-empleador/recuperar-password/solicitar')
      .send({ numeroPatronal: '730-01-0088', correo: 'otro@ajeno.bo' });
    expect(badMail.status).toBe(403);

    prisma.empresa.findFirst.mockResolvedValueOnce(empConCorreo);
    const solRes = await request(app)
      .post('/api/portal-empleador/recuperar-password/solicitar')
      .send({ numeroPatronal: '730-01-0088', correo: 'PLANILLAS@empresacorreo.bo' });
    expect(solRes.status).toBe(200);
    expect(solRes.body.data.codigoPrueba).toMatch(/^\d{6}$/);

    prisma.empresa.findFirst.mockResolvedValueOnce(empConCorreo);
    prisma.accesoPortal.updateMany.mockResolvedValueOnce({ count: 1 });
    prisma.accesoPortal.findUnique.mockResolvedValueOnce({
      empresaId: 88,
      numeroPatronal: '730-01-0088',
      debeCambiarPassword: false,
      activo: true,
      version: 2,
    });
    const confRes = await request(app)
      .post('/api/portal-empleador/recuperar-password/confirmar')
      .send({
        numeroPatronal: '730-01-0088',
        correo: 'planillas@empresacorreo.bo',
        codigo: solRes.body.data.codigoPrueba,
        passwordNuevo: 'ClaveRecuperada2026!',
      });
    expect(confRes.status).toBe(200);
    expect(confRes.body.data.token).toBeDefined();
  });

});
