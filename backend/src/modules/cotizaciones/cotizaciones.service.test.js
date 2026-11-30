jest.mock('../../services/ufv.service', () => ({ obtenerUfv: jest.fn(), consultarRango: jest.fn() }));
const UfvService = require('../../services/ufv.service');
jest.mock('../../config/prisma-client', () => ({
  empresa: { findUnique: jest.fn() },
  declaracionGestion: { findFirst: jest.fn(), findMany: jest.fn() },
  accesoPortal: { findUnique: jest.fn().mockResolvedValue(null) },
  planillaSalarios: {
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    delete: jest.fn(),
  },
  afiliacion: {
    findMany: jest.fn(),
  },
  detalleAporte: { deleteMany: jest.fn() },
  matrizControlAportes: {
    findUnique: jest.fn(),
    findMany: jest.fn(),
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
  $queryRaw: jest.fn(),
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

const XLSX = require('xlsx');
const prisma = require('../../config/prisma-client');
const service = require('./cotizaciones.service');

describe('Módulo de Cotizaciones y Control de Mora (CSC / ASUSS / DS 25714)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'MINERA BOLIVIA S.A.' });
    prisma.declaracionGestion.findMany.mockResolvedValue([]);
    prisma.planillaSalarios.findMany.mockResolvedValue([]);
    prisma.matrizControlAportes.findMany.mockResolvedValue([]);
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Cálculo y Simulación de Aportes Patronales', () => {
    test('Calcula aporte regular del 10 % para sector activo cuando TG >= SMN', () => {
      const res = service.calcularAporteIndividual({
        totalGanado: 5000,
        haberBasico: 5000,
        tipoPlanilla: 'ACTIVO_10',
        smnVigente: 3300,
      });

      expect(res.esPlanillaDiferencia).toBe(false);
      expect(res.porcentajeAporte).toBe(10);
      expect(res.baseCalculo).toBe(5000);
      expect(res.montoAporte).toBe(500.0);
    });

    test('Calcula aporte del 3 % para sector pasivo / rentistas', () => {
      const res = service.calcularAporteIndividual({
        totalGanado: 4000,
        haberBasico: 4000,
        tipoPlanilla: 'PASIVO_3',
        smnVigente: 3300,
      });

      expect(res.esPlanillaDiferencia).toBe(false);
      expect(res.porcentajeAporte).toBe(3);
      expect(res.baseCalculo).toBe(4000);
      expect(res.montoAporte).toBe(120.0);
    });

    test('Aplica automáticamente Planilla por Diferencia cuando TG < SMN (DS 25714)', () => {
      // Si un trabajador gana 2500 Bs y el SMN es 3300 Bs:
      // La base de cálculo debe ser la diferencia: (3300 - 2500) = 800 Bs.
      // El 10 % sobre 800 Bs = 80 Bs.
      const res = service.calcularAporteIndividual({
        totalGanado: 2500,
        haberBasico: 2500,
        tipoPlanilla: 'ACTIVO_10',
        smnVigente: 3300,
      });

      expect(res.esPlanillaDiferencia).toBe(true);
      expect(res.baseCalculo).toBe(800.0);
      expect(res.porcentajeAporte).toBe(10);
      expect(res.montoAporte).toBe(80.0);
    });

    test('Aplica cálculo de Planilla por Diferencia cuando tipoPlanilla es DIFERENCIA_SMN explícito', () => {
      const res = service.calcularAporteIndividual({
        totalGanado: 3000,
        haberBasico: 3000,
        tipoPlanilla: 'DIFERENCIA_SMN',
        smnVigente: 3300,
      });

      expect(res.esPlanillaDiferencia).toBe(true);
      expect(res.baseCalculo).toBe(300.0);
      expect(res.montoAporte).toBe(30.0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Planillas de Salarios y Regla de Correlatividad', () => {
    test('Rechaza creación si la empresa no existe', async () => {
      prisma.empresa.findUnique.mockResolvedValue(null);

      await expect(
        service.crearPlanilla(999, {
          periodoGestion: 2026,
          periodoMes: 5,
          tipoPlanilla: 'ACTIVO_10',
          lineas: [{ totalGanado: 4000, haberBasico: 4000 }],
        })
      ).rejects.toMatchObject({ status: 404, code: 'empresa_no_encontrada' });
    });

    test('Aplica la Regla de Correlatividad: impide registrar período si el mes anterior está PENDIENTE', async () => {
      // Período a registrar: 6/2026. Mes anterior: 5/2026.
      prisma.matrizControlAportes.findUnique.mockResolvedValue({
        id: 10,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 5,
        estadoAporte: 'PENDIENTE',
      });

      await expect(
        service.crearPlanilla(1, {
          periodoGestion: 2026,
          periodoMes: 6,
          tipoPlanilla: 'ACTIVO_10',
          lineas: [{ totalGanado: 4000, haberBasico: 4000 }],
        })
      ).rejects.toMatchObject({
        status: 400,
        code: 'regla_correlatividad',
      });
    });

    test('Aplica la Regla de Correlatividad: impide registrar período si el mes anterior está EN_MORA', async () => {
      prisma.matrizControlAportes.findUnique.mockResolvedValue({
        id: 11,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 5,
        estadoAporte: 'EN_MORA',
      });

      await expect(
        service.crearPlanilla(1, {
          periodoGestion: 2026,
          periodoMes: 6,
          tipoPlanilla: 'ACTIVO_10',
          lineas: [{ totalGanado: 4000, haberBasico: 4000 }],
        })
      ).rejects.toMatchObject({
        status: 400,
        code: 'regla_correlatividad',
      });
    });

    test('Permite registrar planilla si el mes anterior está VIGENTE y genera matriz y totales', async () => {
      prisma.matrizControlAportes.findUnique.mockResolvedValue({
        id: 12,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 5,
        estadoAporte: 'VIGENTE',
      });

      const fakeCreada = {
        id: 101,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 6,
        fechaPresentacion: new Date('2026-07-10'),
        numeroEmpleados: 2,
        tipoPlanilla: 'ACTIVO_10',
        estado: 'PRESENTADA',
        totalAporte: 800.0,
        observaciones: null,
        detalles: [
          {
            id: 1,
            planillaId: 101,
            ciTrabajador: '1234567',
            nombreTrabajador: 'JUAN PEREZ',
            cargo: 'OPERARIO',
            totalGanado: '4000.00',
            haberBasico: '4000.00',
            smnVigente: '3300.00',
            esPlanillaDiferencia: false,
            baseCalculo: '4000.00',
            porcentajeAporte: '10.00',
            montoAporte: '400.00',
            observacion: null,
          },
          {
            id: 2,
            planillaId: 101,
            ciTrabajador: '7654321',
            nombreTrabajador: 'ANA GOMEZ',
            cargo: 'ANALISTA',
            totalGanado: '4000.00',
            haberBasico: '4000.00',
            smnVigente: '3300.00',
            esPlanillaDiferencia: false,
            baseCalculo: '4000.00',
            porcentajeAporte: '10.00',
            montoAporte: '400.00',
            observacion: null,
          },
        ],
        sancion: null,
        liquidaciones: [],
        matrizControl: null,
      };

      prisma.planillaSalarios.create.mockResolvedValue(fakeCreada);
      prisma.matrizControlAportes.upsert.mockResolvedValue({});

      const resultado = await service.crearPlanilla(1, {
        periodoGestion: 2026,
        periodoMes: 6,
        fechaPresentacion: '2026-07-10',
        tipoPlanilla: 'ACTIVO_10',
        lineas: [
          { ciTrabajador: '1234567', nombreTrabajador: 'JUAN PEREZ', cargo: 'OPERARIO', totalGanado: 4000, haberBasico: 4000 },
          { ciTrabajador: '7654321', nombreTrabajador: 'ANA GOMEZ', cargo: 'ANALISTA', totalGanado: 4000, haberBasico: 4000 },
        ],
      });

      expect(resultado.pls_id).toBe(101);
      expect(resultado.pls_total_aporte).toBe(800.0);
      expect(resultado.detalles.length).toBe(2);
      expect(prisma.matrizControlAportes.upsert).toHaveBeenCalled();
    });

    test('Genera automáticamente SancionPlanilla por presentación fuera de plazo (DS 25714)', async () => {
      // Período 1/2026. Límite: 28/02/2026. Presentada: 15/04/2026 (2 meses tarde).
      prisma.matrizControlAportes.findUnique.mockResolvedValue(null);

      const fakeSancion = {
        id: 5,
        planillaSalariosId: 102,
        fechaLimitePresentacion: new Date('2026-02-28'),
        fechaPresentacion: new Date('2026-04-15'),
        mesesAtraso: 2,
        montoBase: '1000.00',
        montoMulta: '20.00', // 1000 * 1% * 2 = 20
        estado: 'PENDIENTE',
        observaciones: 'Multa por presentación tardía',
      };

      const fakePlanilla = {
        id: 102,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 1,
        fechaPresentacion: new Date('2026-04-15'),
        numeroEmpleados: 1,
        tipoPlanilla: 'ACTIVO_10',
        estado: 'PRESENTADA',
        totalAporte: 1000.0,
        detalles: [],
        sancion: fakeSancion,
        liquidaciones: [],
      };

      prisma.planillaSalarios.create.mockResolvedValue(fakePlanilla);
      prisma.matrizControlAportes.upsert.mockResolvedValue({});

      const res = await service.crearPlanilla(1, {
        periodoGestion: 2026,
        periodoMes: 1,
        fechaPresentacion: '2026-04-15',
        tipoPlanilla: 'ACTIVO_10',
        lineas: [{ totalGanado: 10000, haberBasico: 10000 }],
      });

      expect(res.sancion).not.toBeNull();
      expect(res.sancion.spl_meses_atraso).toBe(2);
      expect(res.sancion.spl_monto_multa).toBe(20.0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Matriz de Control y Asentamiento de Pagos', () => {
    test('Registra pago, actualiza estado a VIGENTE y levanta bloqueo si no hay mora pendiente', async () => {
      const fakeMatriz = {
        id: 30,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 3,
        estadoAporte: 'VIGENTE',
        fechaVencimiento: new Date('2026-04-30'),
        fechaPago: new Date('2026-04-20'),
        montoAdeudado: '0.00',
        observaciones: 'Pago verificado',
      };

      prisma.matrizControlAportes.upsert.mockResolvedValue(fakeMatriz);
      prisma.planillaSalarios.findUnique.mockResolvedValue(null);
      prisma.matrizControlAportes.count.mockResolvedValue(0); // 0 meses en mora
      prisma.bloqueoMora.updateMany.mockResolvedValue({ count: 1 });

      const res = await service.registrarPago(1, {
        periodoGestion: 2026,
        periodoMes: 3,
        fechaPago: '2026-04-20',
      });

      expect(res.ok).toBe(true);
      expect(res.registro.mca_estado_aporte).toBe('VIGENTE');
      expect(res.registro.mca_monto_adeudado).toBe(0);
      expect(prisma.bloqueoMora.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { empresaId: 1, estado: 'ACTIVO' },
          data: expect.objectContaining({ estado: 'LEVANTADO' }),
        })
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Liquidación de Mora (DS 25714 / Ley 2434)', () => {
    test('Calcula UFV, intereses y multa del 10 % sobre intereses, y activa BloqueoMora', async () => {
      const fakePlanilla = {
        id: 50,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 2,
        totalAporte: '5000.00',
        matrizControl: {
          fechaVencimiento: new Date('2026-03-31'),
        },
      };

      prisma.planillaSalarios.findUnique.mockResolvedValue(fakePlanilla);

      UfvService.obtenerUfv.mockResolvedValueOnce(2.4512).mockResolvedValueOnce(2.5184);
      // Simulación de valores UFV oficiales desde el proveedor y tasa
      const params = {
        fechaLiquidacion: '2026-05-15',
        tasaInteresBcb: 4.5,
      };

      const factorEsperado = Number((2.5184 / 2.4512).toFixed(8));
      const montoActEsperado = Number((5000 * factorEsperado).toFixed(2));

      const fakeLiq = {
        id: 77,
        planillaSalariosId: 50,
        fechaLiquidacion: new Date('2026-05-15'),
        ufvVencimiento: '2.451200',
        ufvLiquidacion: '2.518400',
        factorUfv: String(factorEsperado),
        montoOriginal: '5000.00',
        montoActualizadoUfv: String(montoActEsperado),
        diasMora: 45,
        tasaInteresBcb: '4.5000',
        interesesMora: '28.00',
        multaSobreIntereses: '2.80',
        totalLiquidado: String(montoActEsperado + 28.0 + 2.8),
        estado: 'CALCULADA',
      };

      prisma.liquidacionMora.create.mockResolvedValue(fakeLiq);
      prisma.matrizControlAportes.upsert.mockResolvedValue({});
      prisma.bloqueoMora.findFirst.mockResolvedValue(null);
      prisma.bloqueoMora.create.mockResolvedValue({ id: 99, empresaId: 1, estado: 'ACTIVO' });

      const res = await service.liquidarMora(50, params);

      expect(res.lqm_id).toBe(77);
      expect(res.lqm_monto_capital_original).toBe(5000.0);
      expect(res.lqm_monto_actualizado_ufv).toBe(montoActEsperado);
      expect(res.lqm_monto_multa_mora).toBe(2.8);
      expect(prisma.bloqueoMora.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            empresaId: 1,
            estado: 'ACTIVO',
            soloEmergencias: true,
          }),
        })
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Bloqueo Preventivo de Prestaciones', () => {
    test('Consulta estado de bloqueo activo', async () => {
      prisma.bloqueoMora.findFirst.mockResolvedValue({
        id: 1,
        empresaId: 1,
        fechaInicio: new Date('2026-01-01'),
        fechaFin: null,
        estado: 'ACTIVO',
        soloEmergencias: true,
        motivoBloqueo: 'Mora acumulada',
      });

      const res = await service.consultarBloqueo(1);
      expect(res).not.toBeNull();
      expect(res.blm_estado).toBe('ACTIVO');
      expect(res.blm_solo_emergencias).toBe(true);
    });

    test('Levanta bloqueo activo cuando se provee motivo válido', async () => {
      prisma.bloqueoMora.findFirst.mockResolvedValue({
        id: 1,
        empresaId: 1,
        estado: 'ACTIVO',
      });

      prisma.bloqueoMora.update.mockResolvedValue({
        id: 1,
        empresaId: 1,
        fechaInicio: new Date('2026-01-01'),
        fechaFin: new Date(),
        estado: 'LEVANTADO',
        soloEmergencias: true,
        motivoLevantamiento: 'Acuerdo administrativo de regularización',
      });

      const res = await service.levantarBloqueo(1, 'Acuerdo administrativo de regularización');
      expect(res.blm_estado).toBe('LEVANTADO');
      expect(res.blm_motivo_levantamiento).toBe('Acuerdo administrativo de regularización');
    });

    test('Rechaza levantar bloqueo sin motivo', async () => {
      await expect(service.levantarBloqueo(1, '')).rejects.toMatchObject({
        status: 400,
        code: 'datos_invalidos',
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Convenios de Pago (CSC / DS 25714)', () => {
    test('Rechaza convenio si la cuota inicial es menor al 30 % del monto adeudado', async () => {
      await expect(
        service.crearConvenio({
          empresaId: 1,
          montoTotal: 10000,
          cuotaInicial: 2000, // Menos de 3000 Bs (30 %)
          numeroCuotas: 12,
        })
      ).rejects.toMatchObject({
        status: 400,
        code: 'cuota_inicial_insuficiente',
      });
    });

    test('Rechaza convenio si el número de cuotas excede el plazo máximo legal de 60 meses', async () => {
      await expect(
        service.crearConvenio({
          empresaId: 1,
          montoTotal: 10000,
          cuotaInicial: 3000,
          numeroCuotas: 72, // Más de 60
        })
      ).rejects.toMatchObject({
        status: 400,
        code: 'plazo_excedido',
      });
    });

    test('Crea convenio válido con generación de cuotas y actualiza matriz a EN_CONVENIO', async () => {
      const fakeConv = {
        id: 200,
        empresaId: 1,
        numeroConvenio: 'CONV-2026-001',
        fechaSuscripcion: new Date('2026-05-01'),
        montoTotal: '10000.00',
        cuotaInicial: '3000.00',
        saldoInsoluto: '7000.00',
        numeroCuotas: 6,
        tasaInteresMensual: '1.00',
        estado: 'VIGENTE',
        cuotasIncumplidas: 0,
        aportesCorreientesAlDia: true,
        cuotas: [
          {
            id: 1,
            convenioId: 200,
            numeroCuota: 1,
            fechaVencimiento: new Date('2026-06-01'),
            saldoInicialCuota: '7000.00',
            interesCuota: '70.00',
            capitalCuota: '1138.00',
            totalCuota: '1208.00',
            estado: 'PENDIENTE',
          },
        ],
      };

      prisma.convenioPago.create.mockResolvedValue(fakeConv);
      prisma.matrizControlAportes.updateMany.mockResolvedValue({ count: 2 });

      const res = await service.crearConvenio({
        empresaId: 1,
        montoTotal: 10000,
        cuotaInicial: 3000,
        numeroCuotas: 6,
        tasaInteresMensual: 1.0,
      });

      expect(res.cvp_id).toBe(200);
      expect(res.cvp_monto_total).toBe(10000.0);
      expect(res.cvp_cuota_inicial).toBe(3000.0);
      expect(res.cvp_saldo_insoluto).toBe(7000.0);
      expect(res.cuotas.length).toBe(1);
      expect(prisma.matrizControlAportes.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { empresaId: 1, estadoAporte: 'EN_MORA' },
          data: expect.objectContaining({ estadoAporte: 'EN_CONVENIO' }),
        })
      );
    });

    test('Pagar cuota actualiza estado y marca CUMPLIDO cuando es la última cuota', async () => {
      prisma.cuotaConvenio.findUnique.mockResolvedValue({
        id: 15,
        convenioId: 200,
        totalCuota: '1208.00',
        capitalCuota: '1200.00',
        convenio: {
          id: 200,
          saldoInsoluto: '1200.00',
        },
      });

      prisma.cuotaConvenio.update.mockResolvedValue({
        id: 15,
        convenioId: 200,
        numeroCuota: 6,
        fechaVencimiento: new Date('2026-11-01'),
        saldoInicialCuota: '1200.00',
        interesCuota: '8.00',
        capitalCuota: '1200.00',
        totalCuota: '1208.00',
        estado: 'PAGADA',
        fechaPago: new Date('2026-11-02'),
        montoPagado: '1208.00',
      });

      prisma.cuotaConvenio.count.mockResolvedValue(0); // 0 cuotas pendientes
      prisma.convenioPago.update.mockResolvedValue({});

      const res = await service.pagarCuota(15, { montoPagado: 1208.0 });

      expect(res.ok).toBe(true);
      expect(res.cuota.estado).toBe('PAGADA');
      expect(prisma.convenioPago.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: 200 },
          data: expect.objectContaining({ estado: 'CUMPLIDO', saldoInsoluto: 0 }),
        })
      );
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Cobranza Coactiva (Notas de Aviso, Notas de Cargo e Informes)', () => {
    afterEach(() => jest.restoreAllMocks());

    test('Delega la Nota de Aviso por período y conserva su formato institucional', async () => {
      const fakeNav = {
        id: 1,
        empresaId: 1,
        numeroNota: 'NAV-2026-100',
        fechaEmision: new Date('2026-05-10'),
        fechaVencimiento: new Date('2026-05-20'),
        montoNotificado: '5500.00',
        estado: 'EMITIDA',
      };
      const emitir = jest.spyOn(require('./detalle-mora.service'), 'emitirDocumento').mockResolvedValue({ documento: fakeNav });

      const res = await service.crearNotaAviso({
        empresaId: 1,
        periodo: '2026-03',
        montoNotificado: 5500,
        fechaEmision: '2026-05-10',
      }, { usuario: { id: 2 } });

      expect(res.nav_id).toBe(1);
      expect(res.nav_monto_notificado).toBe(5500.0);
      expect(res.nav_estado).toBe('EMITIDA');
      expect(emitir).toHaveBeenCalledWith(1, '2026-03', 'aviso', 2, expect.any(Object));
    });

    test('La Nota de Cargo comunica el recargo calculado por el expediente', async () => {
      // Base: 10,000 Bs -> 3% = 300 Bs -> Total: 10,300 Bs
      const fakeCargo = {
        id: 2,
        empresaId: 1,
        numeroNota: 'NCAR-2026-200',
        fechaEmision: new Date('2026-05-25'),
        montoBase: '10000.00',
        recargo3Pct: '300.00',
        totalConRecargo: '10300.00',
        estado: 'EMITIDA',
      };
      const emitir = jest.spyOn(require('./detalle-mora.service'), 'emitirDocumento').mockResolvedValue({ documento: fakeCargo });

      const res = await service.crearNotaCargo({
        empresaId: 1,
        periodo: '2026-03',
        montoBase: 10000,
        fechaEmision: '2026-05-25',
      }, { usuario: { id: 2 } });

      expect(res.nca_id).toBe(2);
      expect(res.nca_monto_base).toBe(10000.0);
      expect(res.nca_recargo_3pct).toBe(300.0);
      expect(res.nca_total_con_recargo).toBe(10300.0);
      expect(emitir).toHaveBeenCalledWith(1, '2026-03', 'cargo', 2, expect.any(Object));
    });

    test('Crea Informe Coactivo para derivación judicial', async () => {
      const fakeInf = {
        id: 3,
        empresaId: 1,
        numeroInforme: 'INF-COAC-2026-01',
        fechaEmision: new Date('2026-06-01'),
        montoCoactivo: '10300.00',
        estadoProceso: 'EN_PROCESO',
      };
      const emitir = jest.spyOn(require('./detalle-mora.service'), 'emitirDocumento').mockResolvedValue({ documento: fakeInf });

      const res = await service.crearInformeCoactivo({
        empresaId: 1,
        periodo: '2026-03',
        montoCoactivo: 10300,
        fechaEmision: '2026-06-01',
      }, { usuario: { id: 2 } });

      expect(res.ipc_id).toBe(3);
      expect(res.ipc_monto_coactivo).toBe(10300.0);
      expect(res.ipc_estado_proceso).toBe('EN_PROCESO');
      expect(emitir).toHaveBeenCalledWith(1, '2026-03', 'informe', 2, expect.any(Object));
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  describe('Importación de Planillas Excel/OVT y Grilla Matriz 12 Meses', () => {
    test('importarPlanillaExcel procesa archivo OVT, valida SMN y persiste en transacción atómica', async () => {
      // Crear libro Excel en memoria simulando planilla OVT
      const dataOvt = [
        {
          'Nro Documento': '4567890',
          'Nombres y Apellidos': 'MARIO CONDE',
          'Cargo u Ocupación': 'MENSAJERO',
          'Haber Básico': '2500.00',
          'Total Ganado': '2500.00', // Menor a 3.300 Bs -> Diferencia SMN: 800 Bs -> 10% = 80 Bs
        },
        {
          'Nro Documento': '9876543',
          'Nombres y Apellidos': 'ELENA ROCHA',
          'Cargo u Ocupación': 'DIRECTORA',
          'Haber Básico': '6000.00',
          'Total Ganado': '6000.00', // >= 3.300 Bs -> 10% = 600 Bs
        },
      ];

      const ws = XLSX.utils.json_to_sheet(dataOvt);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Planilla OVT');
      const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });

      prisma.matrizControlAportes.findUnique.mockResolvedValue(null);

      const fakePlanillaImportada = {
        id: 301,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 3,
        fechaPresentacion: new Date('2026-03-15'),
        numeroEmpleados: 2,
        tipoPlanilla: 'ACTIVO_10',
        estado: 'PRESENTADA',
        totalAporte: 680.0, // 80 + 600
        detalles: [
          {
            id: 1,
            planillaId: 301,
            ciTrabajador: '4567890',
            nombreTrabajador: 'MARIO CONDE',
            cargo: 'MENSAJERO',
            totalGanado: '2500.00',
            haberBasico: '2500.00',
            smnVigente: '3300.00',
            esPlanillaDiferencia: true,
            baseCalculo: '800.00',
            porcentajeAporte: '10.00',
            montoAporte: '80.00',
          },
          {
            id: 2,
            planillaId: 301,
            ciTrabajador: '9876543',
            nombreTrabajador: 'ELENA ROCHA',
            cargo: 'DIRECTORA',
            totalGanado: '6000.00',
            haberBasico: '6000.00',
            smnVigente: '3300.00',
            esPlanillaDiferencia: false,
            baseCalculo: '6000.00',
            porcentajeAporte: '10.00',
            montoAporte: '600.00',
          },
        ],
        sancion: null,
        liquidaciones: [],
      };

      prisma.planillaSalarios.create.mockResolvedValue(fakePlanillaImportada);
      prisma.matrizControlAportes.upsert.mockResolvedValue({});

      const res = await service.importarPlanillaExcel(1, 2026, 3, buffer);

      expect(res.pls_id).toBe(301);
      expect(res.numeroEmpleados).toBe(2);
      expect(res.totalAporte).toBe(680.0);
      expect(res.detalles[0].dap_es_planilla_diferencia).toBe(true);
      expect(res.detalles[0].dap_monto_aporte).toBe(80.0);
      expect(res.detalles[1].dap_es_planilla_diferencia).toBe(false);
      expect(res.detalles[1].dap_monto_aporte).toBe(600.0);
    });

    test('generarPlantillaOvtExcel e importarPlanillaExcel con formato oficial del Ministerio de Trabajo (24 columnas)', async () => {
      // 1. Generar la plantilla oficial en memoria
      const buffer = await service.generarPlantillaOvtExcel(1, 2026, 5);
      expect(buffer).toBeInstanceOf(Buffer);
      expect(buffer.length).toBeGreaterThan(1000);

      // Verificar que el libro generado tenga la hoja y cabeceras oficiales
      const wb = XLSX.read(buffer, { type: 'buffer' });
      expect(wb.SheetNames.length).toBeGreaterThan(0);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(ws, { header: 1 });
      const flatText = rows.map((r) => (Array.isArray(r) ? r.join(' ') : '')).join(' ');
      expect(flatText).toContain('PLANILLA DE SUELDOS Y SALARIOS');
      expect(flatText).toContain('Documento de identidad');
      expect(flatText).toContain('TOTALES');
      expect(flatText).toContain('Personas con discapacidad');

      // 2. Importar la plantilla generada simulando la persistencia en base de datos
      prisma.matrizControlAportes.findUnique.mockResolvedValue(null);
      prisma.planillaSalarios.create.mockImplementation(async ({ data }) => {
        return {
          id: 401,
          empresaId: data.empresaId,
          periodoGestion: data.periodoGestion,
          periodoMes: data.periodoMes,
          fechaPresentacion: data.fechaPresentacion,
          numeroEmpleados: data.numeroEmpleados,
          tipoPlanilla: data.tipoPlanilla,
          estado: data.estado,
          totalAporte: data.totalAporte,
          detalles: data.detalles.create.map((d, idx) => ({
            id: idx + 1,
            planillaId: 401,
            ...d,
          })),
          sancion: null,
          liquidaciones: [],
        };
      });
      prisma.matrizControlAportes.upsert.mockResolvedValue({});

      const importada = await service.importarPlanillaExcel(1, 2026, 5, buffer);

      expect(importada.pls_id).toBe(401);
      expect(importada.numeroEmpleados).toBe(4);
      // El trabajador 4 tiene Total Ganado de 2.500 Bs (< 3.300 Bs) -> Planilla por Diferencia
      const trabajadorDiferencia = importada.detalles.find(
        (d) => d.dap_ci_trabajador === '7821940 OR' || d.dap_nombre_trabajador.includes('LUCIA')
      );
      expect(trabajadorDiferencia).toBeDefined();
      expect(trabajadorDiferencia.dap_total_ganado).toBe(2500);
      expect(trabajadorDiferencia.dap_es_planilla_diferencia).toBe(true);
      expect(trabajadorDiferencia.dap_base_calculo).toBe(800); // 3300 - 2500
      expect(trabajadorDiferencia.dap_monto_aporte).toBe(80); // 10% de 800
    });

    test('obtenerMatriz genera la grilla de 12 meses cronológicos con sus estados', async () => {
      // Supongamos que en la base de datos sólo existen aportes para Enero y Febrero
      prisma.matrizControlAportes.findMany.mockResolvedValue([
        {
          id: 1,
          empresaId: 1,
          periodoGestion: 2026,
          periodoMes: 1,
          estadoAporte: 'VIGENTE',
          fechaVencimiento: new Date('2026-02-28'),
          fechaPago: new Date('2026-02-15'),
          montoAdeudado: '0.00',
        },
        {
          id: 2,
          empresaId: 1,
          periodoGestion: 2026,
          periodoMes: 2,
          estadoAporte: 'EN_MORA',
          fechaVencimiento: new Date('2026-03-31'),
          fechaPago: null,
          montoAdeudado: '3300.00',
        },
      ]);

      const grilla = await service.obtenerMatriz(1, 2026);

      expect(grilla.length).toBe(12);
      expect(grilla[0].nombreMes).toBe('Enero');
      expect(grilla[0].estadoAporte).toBe('VIGENTE');
      expect(grilla[1].nombreMes).toBe('Febrero');
      expect(grilla[1].estadoAporte).toBe('EN_MORA');
      expect(grilla[2].nombreMes).toBe('Marzo');
      expect(grilla[2].estadoAporte).toBe('PENDIENTE');
      expect(grilla[11].nombreMes).toBe('Diciembre');
    });
  });

  describe('Autogeneración desde Módulo de Afiliaciones (Portal del Empleador)', () => {
    test('Filtra derechohabientes, asigna Rentistas al 3% y enriquece salarios previos sin inflar totales', async () => {
      prisma.empresa.findUnique.mockResolvedValue({
        id: 1,
        razonSocial: 'MINERA NACIONAL S.A.',
        nit: '1023456789',
        sector: 'MINERIA',
      });

      prisma.afiliacion.findMany.mockResolvedValue([
        {
          id: 10,
          condicion: 'TRABAJADOR',
          cargo: 'OPERADOR',
          totalGanado: '4500.00',
          fechaInicio: new Date('2024-01-10'),
          persona: {
            numeroDocumento: '4829102',
            lugarExpedicion: 'LP',
            primerApellido: 'MAMANI',
            segundoApellido: 'CHOQUE',
            nombres: 'JUAN CARLOS',
            nacionalidad: 'BOLIVIANA',
            fechaNacimiento: new Date('1985-03-15'),
            sexo: 'M',
          },
        },
        {
          id: 11,
          condicion: 'RENTISTA',
          cargo: 'CONSULTOR PASIVO',
          totalGanado: '3000.00',
          fechaInicio: new Date('2025-03-01'),
          persona: {
            numeroDocumento: '3948192',
            lugarExpedicion: 'SC',
            primerApellido: 'RODRIGUEZ',
            nombres: 'CARLOS',
            sexo: 'M',
          },
        },
      ]);

      prisma.planillaSalarios.findFirst.mockResolvedValue({
        periodoGestion: 2026,
        periodoMes: 9,
        detalles: [
          {
            ciTrabajador: '4829102 LP',
            cargo: 'JEFE DE OPERACIONES',
            totalGanado: '6000.00',
            haberBasico: '5200.00',
            porcentajeAporte: '10.00',
          },
        ],
      });

      const res = await service.autogenerarBorradorPlanilla(1, 2026, 10);

      expect(prisma.afiliacion.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            empleadorId: 1,
            condicion: { in: ['TRABAJADOR', 'RENTISTA', 'OTROS'] },
          }),
        })
      );
      expect(res.origenDatos).toBe('PADRON_AFILIADOS');
      expect(res.trabajadores.length).toBe(2);
      expect(res.trabajadores[0]).toMatchObject({
        ci: '4829102 LP',
        paisNacionalidad: 'BOLIVIANA',
        fechaNacimiento: '15/03/1985',
        sexo: 'V',
        fechaIngreso: '10/01/2024',
        cargo: 'JEFE DE OPERACIONES',
        tipoPersonal: 'PERMANENTE',
        haberBasico: 5200,
        bonoAntiguedad: 800,
        totalGanado: 6000,
      });
      expect(res.trabajadores[1]).toMatchObject({
        ci: '3948192 SC',
        tipoPersonal: 'RENTISTA',
        totalGanado: 3000,
      });
      // Rentista 3% sobre 3000 (90 Bs, sin nivelación SMN) + Permanente 10% sobre 6000 (600 Bs) = 690 Bs
      expect(res.totales.totalConsolidadoAporte).toBe(690);
    });
  });
});
