jest.mock('../../config/prisma-client', () => ({
  empresa: { findUnique: jest.fn() },
  planillaCotizacion: {
    findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), delete: jest.fn(),
  },
  detallePlanillaCotizacion: { deleteMany: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./planillas.service');

const detalle = (extra = {}) => ({
  id: 1,
  planillaId: 1,
  tipoAsegurado: 'TRABAJADOR',
  cantidadTitulares: 10,
  cantidadBeneficiarios: 15,
  montoTitulares: '1000.50',
  montoBeneficiarios: '500.25',
  ...extra,
});

const planilla = (extra = {}) => ({
  id: 1,
  empresaId: 1,
  periodoGestion: 2026,
  periodoMes: 8,
  fechaRegistro: new Date('2026-09-05T00:00:00.000Z'),
  numeroEmpleados: 12,
  detalles: [detalle()],
  ...extra,
});

/** Cuerpo válido mínimo para crear una planilla. */
const cuerpo = (extra = {}) => ({
  periodoGestion: 2026,
  periodoMes: 8,
  fechaRegistro: '2026-09-05',
  numeroEmpleados: 12,
  detalles: [{
    tipoAsegurado: 'TRABAJADOR',
    cantidadTitulares: 10,
    cantidadBeneficiarios: 15,
    montoTitulares: 1000.5,
    montoBeneficiarios: 500.25,
  }],
  ...extra,
});

const invalido = { status: 400, code: 'datos_invalidos' };
const datosCreados = () => prisma.planillaCotizacion.create.mock.calls[0][0].data;

beforeEach(() => {
  jest.clearAllMocks();
  prisma.empresa.findUnique.mockResolvedValue({ id: 1, razonSocial: 'Empresa X' });
  prisma.planillaCotizacion.findUnique.mockResolvedValue(planilla());
  prisma.planillaCotizacion.findMany.mockResolvedValue([planilla()]);
  prisma.planillaCotizacion.create.mockResolvedValue(planilla());
  prisma.planillaCotizacion.update.mockResolvedValue(planilla());
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
});

describe('una planilla genera un registro por tipo de asegurado', () => {
  it('guarda un renglón por cada tipo declarado', async () => {
    await service.crear(1, cuerpo({
      detalles: [
        { tipoAsegurado: 'TRABAJADOR', cantidadTitulares: 10, montoTitulares: 1000 },
        { tipoAsegurado: 'RENTISTA', cantidadTitulares: 3, montoTitulares: 300 },
        { tipoAsegurado: 'OTROS', cantidadBeneficiarios: 2, montoBeneficiarios: 80 },
      ],
    }));
    const creados = datosCreados().detalles.create;
    expect(creados.map((d) => d.tipoAsegurado)).toEqual(['TRABAJADOR', 'RENTISTA', 'OTROS']);
  });

  it('descarta el tipo que no declara nada, para no dejar renglones vacíos', async () => {
    await service.crear(1, cuerpo({
      detalles: [
        { tipoAsegurado: 'TRABAJADOR', cantidadTitulares: 10, montoTitulares: 1000 },
        { tipoAsegurado: 'RENTISTA', cantidadTitulares: 0, montoTitulares: 0 },
      ],
    }));
    expect(datosCreados().detalles.create).toHaveLength(1);
  });

  it('rechaza una planilla sin ningún detalle', async () => {
    await expect(service.crear(1, cuerpo({ detalles: [] }))).rejects.toMatchObject(invalido);
  });

  it('rechaza una planilla cuyos detalles están todos en cero', async () => {
    const vacios = [{ tipoAsegurado: 'TRABAJADOR', cantidadTitulares: 0, montoTitulares: 0 }];
    await expect(service.crear(1, cuerpo({ detalles: vacios }))).rejects.toMatchObject(invalido);
  });

  it('no admite el mismo tipo dos veces en la misma planilla', async () => {
    const repetido = [
      { tipoAsegurado: 'TRABAJADOR', montoTitulares: 100 },
      { tipoAsegurado: 'TRABAJADOR', montoTitulares: 200 },
    ];
    await expect(service.crear(1, cuerpo({ detalles: repetido }))).rejects.toMatchObject(invalido);
  });

  it('sólo acepta los tipos de la afiliación', async () => {
    const ajeno = [{ tipoAsegurado: 'JUBILADO', montoTitulares: 100 }];
    await expect(service.crear(1, cuerpo({ detalles: ajeno }))).rejects.toMatchObject(invalido);
  });
});

describe('los totales se calculan, no se guardan', () => {
  it('suma los montos del detalle y los separa por titulares y beneficiarios', async () => {
    prisma.planillaCotizacion.findMany.mockResolvedValue([planilla({
      detalles: [
        detalle({ montoTitulares: '1000.50', montoBeneficiarios: '500.25' }),
        detalle({ id: 2, tipoAsegurado: 'RENTISTA', montoTitulares: '300.30', montoBeneficiarios: '0.15' }),
      ],
    })]);
    const [p] = await service.listarPorEmpresa(1);
    expect(p.plc_total_titulares).toBe(1300.8);
    expect(p.plc_total_beneficiarios).toBe(500.4);
    expect(p.plc_total_general).toBe(1801.2);
  });

  it('cuenta los asegurados declarados en el detalle', async () => {
    const [p] = await service.listarPorEmpresa(1);
    expect(p.plc_total_titulares_declarados).toBe(10);
    expect(p.plc_total_beneficiarios_declarados).toBe(15);
    expect(p.plc_total_asegurados).toBe(25);
  });

  it('el número de empleados de la cabecera se devuelve tal cual, para poder contrastarlo', async () => {
    const [p] = await service.listarPorEmpresa(1);
    expect(p.plc_numero_empleados).toBe(12);
  });

  it('cada renglón trae su propio total', async () => {
    const [p] = await service.listarPorEmpresa(1);
    expect(p.detalles[0].dpc_monto_total).toBe(1500.75);
  });
});

describe('período y cabecera', () => {
  it('rechaza un mes fuera de 1..12', async () => {
    await expect(service.crear(1, cuerpo({ periodoMes: 13 }))).rejects.toMatchObject(invalido);
    await expect(service.crear(1, cuerpo({ periodoMes: 0 }))).rejects.toMatchObject(invalido);
  });

  it('rechaza una gestión disparatada', async () => {
    await expect(service.crear(1, cuerpo({ periodoGestion: 1800 }))).rejects.toMatchObject(invalido);
    await expect(service.crear(1, cuerpo({ periodoGestion: 3000 }))).rejects.toMatchObject(invalido);
  });

  it('exige la fecha de registro y que sea una fecha', async () => {
    await expect(service.crear(1, cuerpo({ fechaRegistro: '' }))).rejects.toMatchObject(invalido);
    await expect(service.crear(1, cuerpo({ fechaRegistro: 'el martes' }))).rejects.toMatchObject(invalido);
  });

  it('no admite empleados ni montos negativos', async () => {
    await expect(service.crear(1, cuerpo({ numeroEmpleados: -1 }))).rejects.toMatchObject(invalido);
    const negativo = [{ tipoAsegurado: 'TRABAJADOR', montoTitulares: -5 }];
    await expect(service.crear(1, cuerpo({ detalles: negativo }))).rejects.toMatchObject(invalido);
  });

  it('traduce el choque del índice único a un error de período duplicado', async () => {
    prisma.planillaCotizacion.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.crear(1, cuerpo()))
      .rejects.toMatchObject({ status: 409, code: 'periodo_duplicado' });
  });

  it('no deja registrar una planilla de una empresa inexistente', async () => {
    prisma.empresa.findUnique.mockResolvedValue(null);
    await expect(service.crear(99, cuerpo()))
      .rejects.toMatchObject({ status: 404, code: 'empresa_no_encontrada' });
  });
});

describe('edición y borrado', () => {
  it('al editar reemplaza el detalle entero', async () => {
    await service.actualizar(1, cuerpo());
    expect(prisma.detallePlanillaCotizacion.deleteMany).toHaveBeenCalledWith({ where: { planillaId: 1 } });
    expect(prisma.planillaCotizacion.update.mock.calls[0][0].data.detalles.create).toHaveLength(1);
  });

  it('borrar una planilla inexistente es 404, no un borrado silencioso', async () => {
    prisma.planillaCotizacion.findUnique.mockResolvedValue(null);
    await expect(service.eliminar(1)).rejects.toMatchObject({ status: 404 });
    expect(prisma.planillaCotizacion.delete).not.toHaveBeenCalled();
  });
});
