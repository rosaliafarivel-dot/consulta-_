jest.mock('../../config/prisma-client', () => ({
  empresa: {
    findUnique: jest.fn(),
  },
  planillaSalarios: {
    findMany: jest.fn(),
  },
  matrizControlAportes: {
    findMany: jest.fn(),
    findUnique: jest.fn(),
    upsert: jest.fn(),
  },
}));

const prisma = require('../../config/prisma-client');
const {
  obtenerPeriodosSugeridos,
  validarPeriodoDeclarablePortal,
  extraerCodigoCut,
  extraerMotivoRechazo,
} = require('./portal-empleador-periodos.service');

describe('Portal del Empleador - Detector de Períodos, Mora y Correlatividad', () => {
  const ahora = new Date('2026-11-12T15:00:00Z'); // 12/11/2026 11:00 America/La_Paz

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.empresa.findUnique.mockResolvedValue({
      id: 1,
      razonSocial: 'EMPRESA MINERA S.A.',
      nit: '1023456789',
      fechaAfiliacion: new Date('2025-01-01T00:00:00Z'),
    });
    prisma.planillaSalarios.findMany.mockResolvedValue([]);
    prisma.matrizControlAportes.findMany.mockResolvedValue([]);
  });

  test('detecta múltiples meses en mora y sugiere obligatoriamente el más antiguo', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 7, estadoAporte: 'VIGENTE' },
      { empresaId: 1, periodoGestion: 2026, periodoMes: 8, estadoAporte: 'EN_MORA' },
      { empresaId: 1, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'EN_MORA' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 10, empresaId: 1, periodoGestion: 2026, periodoMes: 7, estado: 'APROBADA' },
    ]);

    const res = await obtenerPeriodosSugeridos(1, ahora);

    expect(res.alDia).toBe(false);
    expect(res.enMoraCount).toBe(2); // Agosto (vence 30/09) y Septiembre (vence 31/10)
    expect(res.pendientesCount).toBe(2); // Octubre (vence 30/11) y Noviembre (en curso)
    expect(res.motivoSugerencia).toBe('MORA_MAS_ANTIGUA');
    expect(res.periodoSugerido).toEqual(
      expect.objectContaining({
        gestion: 2026,
        mes: 8,
        estadoPeriodo: 'EN_MORA',
      })
    );

    const agosto = res.periodos.find((p) => p.gestion === 2026 && p.mes === 8);
    const septiembre = res.periodos.find((p) => p.gestion === 2026 && p.mes === 9);
    const noviembre = res.periodos.find((p) => p.gestion === 2026 && p.mes === 11);

    expect(agosto.habilitado).toBe(true);
    expect(agosto.esSugerido).toBe(true);
    expect(septiembre.habilitado).toBe(false);
    expect(noviembre.habilitado).toBe(false);
  });

  test('cuando el mes anterior ya fue PRESENTADO en revisión, desbloquea el mes correlativo siguiente', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 8, estadoAporte: 'VIGENTE' },
      { empresaId: 1, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'EN_MORA' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 10, empresaId: 1, periodoGestion: 2026, periodoMes: 8, estado: 'APROBADA' },
      {
        id: 11,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 9,
        estado: 'PRESENTADA',
        observaciones: 'Trámite: CUT-2026-09-5511',
      },
    ]);

    const res = await obtenerPeriodosSugeridos(1, ahora);

    expect(res.periodoSugerido).toEqual(
      expect.objectContaining({
        gestion: 2026,
        mes: 10,
        estadoPeriodo: 'PENDIENTE',
      })
    );
    const sep = res.periodos.find((p) => p.mes === 9);
    const oct = res.periodos.find((p) => p.mes === 10);
    expect(sep.habilitado).toBe(false);
    expect(sep.motivoBloqueo).toContain('revisión');
    expect(oct.habilitado).toBe(true);
  });

  test('prioriza corregir un período OBSERVADA / RECHAZADA antes de declarar meses posteriores', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 8, estadoAporte: 'VIGENTE' },
      { empresaId: 1, periodoGestion: 2026, periodoMes: 9, estadoAporte: 'PENDIENTE' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 10, empresaId: 1, periodoGestion: 2026, periodoMes: 8, estado: 'APROBADA' },
      {
        id: 11,
        empresaId: 1,
        periodoGestion: 2026,
        periodoMes: 9,
        estado: 'OBSERVADA',
        motivoRechazo: 'Falta comprobante de pago bancario verificado.',
      },
    ]);

    const res = await obtenerPeriodosSugeridos(1, ahora);

    expect(res.tieneRechazos).toBe(true);
    expect(res.motivoSugerencia).toBe('RECHAZO_PRIORITARIO');
    expect(res.periodoSugerido).toEqual(
      expect.objectContaining({
        gestion: 2026,
        mes: 9,
        estadoPeriodo: 'OBSERVADA',
        motivoRechazo: 'Falta comprobante de pago bancario verificado.',
      })
    );
    const oct = res.periodos.find((p) => p.mes === 10);
    expect(oct.habilitado).toBe(false);
    expect(oct.motivoBloqueo).toContain('rechazado/observado');
  });

  test('empresa al día habilita el período en curso y bloquea meses futuros', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 10, estadoAporte: 'VIGENTE' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 12, empresaId: 1, periodoGestion: 2026, periodoMes: 10, estado: 'APROBADA' },
    ]);

    const res = await obtenerPeriodosSugeridos(1, ahora);

    expect(res.alDia).toBe(true);
    expect(res.sinPendientes).toBe(false);
    expect(res.motivoSugerencia).toBe('PERIODO_EN_CURSO');
    expect(res.periodoSugerido).toEqual(
      expect.objectContaining({ gestion: 2026, mes: 11, estadoPeriodo: 'EN_CURSO' })
    );

    await expect(validarPeriodoDeclarablePortal(1, 2026, 12, ahora)).rejects.toMatchObject({
      code: 'periodo_futuro',
    });
  });

  test('empresa 100% al día hasta el mes actual no tiene pendientes', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 11, estadoAporte: 'VIGENTE' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 13, empresaId: 1, periodoGestion: 2026, periodoMes: 11, estado: 'APROBADA' },
    ]);

    const res = await obtenerPeriodosSugeridos(1, ahora);

    expect(res.alDia).toBe(true);
    expect(res.sinPendientes).toBe(true);
    expect(res.periodoSugerido).toBeNull();
    expect(res.motivoSugerencia).toBe('AL_DIA_SIN_PENDIENTES');
  });

  test('empresa nueva sin declaraciones arranca desde su fechaAfiliacion', async () => {
    prisma.empresa.findUnique.mockResolvedValue({
      id: 2,
      razonSocial: 'NUEVA S.R.L.',
      nit: '999888777',
      fechaAfiliacion: new Date('2026-10-15T00:00:00Z'),
    });

    const res = await obtenerPeriodosSugeridos(2, ahora);

    expect(res.periodoSugerido).toEqual(
      expect.objectContaining({ gestion: 2026, mes: 10, estadoPeriodo: 'PENDIENTE' })
    );
  });

  test('validarPeriodoDeclarablePortal bloquea saltarse un mes en mora o re-declarar PRESENTADA', async () => {
    prisma.matrizControlAportes.findMany.mockResolvedValue([
      { empresaId: 1, periodoGestion: 2026, periodoMes: 8, estadoAporte: 'EN_MORA' },
    ]);
    prisma.planillaSalarios.findMany.mockResolvedValue([
      { id: 10, empresaId: 1, periodoGestion: 2026, periodoMes: 7, estado: 'PRESENTADA' },
    ]);

    await expect(validarPeriodoDeclarablePortal(1, 2026, 9, ahora)).rejects.toMatchObject({
      code: 'regla_correlatividad',
    });
    await expect(validarPeriodoDeclarablePortal(1, 2026, 7, ahora)).rejects.toMatchObject({
      code: 'planilla_en_revision',
    });
  });

  test('extrae código CUT y oculta metadata técnica interna al leer motivo de rechazo', () => {
    expect(
      extraerCodigoCut({
        id: 5,
        periodoGestion: 2026,
        periodoMes: 9,
        observaciones: 'Declaración Digital SIAT/En Línea | Trámite: CUT-2026-09-4321 | Hash: abc\nLIQUIDACION_PORTAL:{"x":1}',
      })
    ).toBe('CUT-2026-09-4321');

    expect(
      extraerMotivoRechazo({
        estado: 'OBSERVADA',
        observaciones: 'Declaración Digital SIAT/En Línea | Trámite: CUT-2026-09-4321 | Hash: abc123\nLIQUIDACION_PORTAL:{"x":1}',
      })
    ).not.toContain('LIQUIDACION_PORTAL');
  });
});
