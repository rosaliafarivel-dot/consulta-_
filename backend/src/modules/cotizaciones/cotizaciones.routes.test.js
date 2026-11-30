jest.mock('../../services/ufv.service', () => ({ obtenerUfv: jest.fn(), consultarRango: jest.fn() }));
const UfvService = require('../../services/ufv.service');
const request = require('supertest');
const jwt = require('jsonwebtoken');
const XLSX = require('xlsx');
const env = require('../../config/env');

jest.mock('../../config/prisma-client', () => ({
  accesoPortal: { findUnique: jest.fn(), findFirst: jest.fn() },
  declaracionGestion: {
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(null),
    count: jest.fn().mockResolvedValue(0),
    create: jest.fn().mockResolvedValue({ id: 100, codigo: 'NTC-LP-26-000001', total: '330.00' }),
    findFirst: jest.fn().mockResolvedValue(null),
  },
  eventoGestion: { create: jest.fn().mockResolvedValue({}) },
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

  test('POST /api/cotizaciones/calcular-aporte - devuelve simulación SMN exacta', async () => {
    const res = await request(app)
      .post('/api/cotizaciones/calcular-aporte')
      .set('Authorization', `Bearer ${token}`)
      .send({
        totalGanado: 2500,
        haberBasico: 2500,
        tipoPlanilla: 'ACTIVO_10',
      });

    expect(res.status).toBe(200);
    expect(res.body.data).toEqual(
      expect.objectContaining({
        esPlanillaDiferencia: true,
        smnVigente: 3300,
        baseCalculo: 800,
        porcentajeAporte: 10,
        montoAporte: 80,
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
      });

    expect(res.status).toBe(201);
    expect(res.body.data.cvp_id).toBe(33);
    expect(res.body.data.cvp_saldo_insoluto).toBe(10500);
  });

  test('POST /api/empresas/:empresaId/cotizaciones/planillas/importar - procesa archivo Excel subido por Multer', async () => {
    const dataOvt = [
      {
        'CI': '1234567',
        'Nombre': 'CARLOS FLORES',
        'Cargo': 'CONTADOR',
        'Total Ganado': '5000.00',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(dataOvt);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Planilla');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

    prisma.matrizControlAportes.findUnique.mockResolvedValue(null);
    prisma.planillaSalarios.create.mockResolvedValue({
      id: 501,
      empresaId: 1,
      periodoGestion: 2026,
      periodoMes: 4,
      fechaPresentacion: new Date('2026-04-10'),
      numeroEmpleados: 1,
      tipoPlanilla: 'ACTIVO_10',
      estado: 'PRESENTADA',
      totalAporte: 500,
      detalles: [],
      liquidaciones: [],
      sancion: null,
    });
    prisma.matrizControlAportes.upsert.mockResolvedValue({});

    const res = await request(app)
      .post('/api/empresas/1/cotizaciones/planillas/importar')
      .set('Authorization', `Bearer ${token}`)
      .field('gestion', '2026')
      .field('mes', '4')
      .attach('archivo', buffer, 'planilla_abril.xlsx');

    expect(res.status).toBe(201);
    expect(res.body.data.pls_id).toBe(501);
    expect(res.body.data.pls_total_aporte).toBe(500);
  });

  test('GET /api/empresas/:empresaId/cotizaciones/planillas/plantilla-ovt - descarga archivo Excel oficial OVT', async () => {
    prisma.empresa.findUnique.mockResolvedValue({
      id: 1,
      razonSocial: 'EMPRESA INDUSTRIAL MINERA S.A.',
      nit: '1028492024',
      nroResolucionAsuss: 'ROE-MTEPS-49201',
      representanteLegal: 'LIC. MARCELO QUISBERT FLORES',
    });

    const res = await request(app)
      .get('/api/empresas/1/cotizaciones/planillas/plantilla-ovt?gestion=2026&mes=5')
      .set('Authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((r, cb) => {
        let data = Buffer.alloc(0);
        r.on('data', (chunk) => {
          data = Buffer.concat([data, chunk]);
        });
        r.on('end', () => {
          cb(null, data);
        });
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(res.headers['content-disposition']).toContain('Planilla_Sueldos_Ministerio_Trabajo_OVT.xlsx');
    expect(res.body.length).toBeGreaterThan(1000);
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

    test('GET /api/portal-empleador/empresas/:empresaId/plantilla-ovt - descarga plantilla oficial para el empleador', async () => {
      prisma.empresa.findUnique.mockResolvedValue({
        id: 1,
        razonSocial: 'MINERA BOLIVIA S.A.',
        nit: '1028492024',
      });

      const res = await request(app)
        .get('/api/portal-empleador/empresas/1/plantilla-ovt?gestion=2026&mes=4').set('Authorization', `Bearer ${tokenPortal}`)
        .buffer(true)
        .parse((r, cb) => {
          let data = Buffer.alloc(0);
          r.on('data', (chunk) => {
            data = Buffer.concat([data, chunk]);
          });
          r.on('end', () => {
            cb(null, data);
          });
        });

      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      expect(res.body.length).toBeGreaterThan(1000);
    });

    test('POST /api/portal-empleador/empresas/:empresaId/pre-declarar-excel - pre-declara planilla en BORRADOR con código y hash', async () => {
      prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'MINERA BOLIVIA S.A.', nit: '1028492024' });

      const workbook = XLSX.utils.book_new();
      const worksheetData = [
        ['MINISTERIO DE TRABAJO - LIBRO DE SUELDOS'],
        ['N°', 'Documento de Identidad', 'Apellidos y Nombres', 'Cargo', 'Total Ganado', 'Haber Basico'],
        [1, '1234567 LP', 'GUTIERREZ CARLOS', 'OPERARIO', 2500, 2500],
        ['TOTALES', '', '', '', 2500, 2500],
      ];
      const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
      XLSX.utils.book_append_sheet(workbook, worksheet, 'Sueldos');
      const buffer = XLSX.write(workbook, { type: 'buffer', bookType: 'xlsx' });

      prisma.planillaSalarios.findFirst.mockResolvedValue(null);
      prisma.planillaSalarios.create.mockResolvedValue({
        id: 999,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 4,
        tipoPlanilla: 'ACTIVO_10',
        estado: 'BORRADOR',
        totalGanado: 2500,
        montoTotalAporte: 330,
        numeroEmpleados: 1,
        fechaPresentacion: new Date('2026-04-10'),
        observaciones: 'Pre-declaración Portal Empleador',
        detalles: [
          {
            id: 1,
            ciTrabajador: '1234567 LP',
            nombreTrabajador: 'GUTIERREZ CARLOS',
            cargo: 'OPERARIO',
            totalGanado: 2500,
            haberBasico: 2500,
            montoAporte: 330,
          },
        ],
      });
      prisma.matrizControlAportes.upsert.mockResolvedValue({});

      const res = await request(app)
        .post('/api/portal-empleador/empresas/1/pre-declarar-excel').set('Authorization', `Bearer ${tokenPortal}`)
        .field('gestion', '2026')
        .field('mes', '4')
        .attach('archivo', buffer, 'planilla_predeclaracion.xlsx');

      expect(res.status).toBe(201);
      expect(res.body.data.pls_id).toBe(999);
      expect(res.body.data.pls_estado).toBe('BORRADOR');
      expect(res.body.data.codigoTramite).toBeDefined();
      expect(res.body.data.sha256).toBeDefined();
      expect(res.body.data.mensajeVentanilla).toContain('PRE-DECLARACIÓN REGISTRADA EN ESTADO BORRADOR');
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
        .send({ ...payload, conformidad: true, verificacion: verificar.body.data.verificacion });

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

});
