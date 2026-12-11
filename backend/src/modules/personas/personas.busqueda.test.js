jest.mock('../../config/prisma-client', () => ({
  persona: { findMany: jest.fn(), count: jest.fn() },
}));

jest.mock('../validacion-identidad/validacion-identidad.service', () => ({
  invalidarPorCambioDeDatos: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./personas.service');

describe('personas.service.listar — búsqueda por matrícula', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.persona.count.mockResolvedValue(0);
    prisma.persona.findMany.mockResolvedValue([]);
  });

  const alternativas = async (q) => {
    await service.listar({ q });
    const { where } = prisma.persona.findMany.mock.calls[0][0];
    return where.AND.find((c) => c.OR).OR;
  };

  it('busca por la matrícula vigente sin distinguir mayúsculas', async () => {
    expect(await alternativas('1980-0510-rrm')).toContainEqual({ matricula: { startsWith: '1980-0510-RRM' } });
  });

  it('busca también por la matrícula del padrón anterior', async () => {
    expect(await alternativas('98-0606-lao')).toContainEqual({
      padronLegado: { is: { matriculaLegada: { startsWith: '98-0606-LAO' } } },
    });
  });

  it('conserva la búsqueda por documento y por nombre', async () => {
    const or = await alternativas('rada');
    expect(or).toContainEqual({ numeroDocumento: { contains: 'rada', mode: 'insensitive' } });
    expect(or).toContainEqual({ primerApellido: { contains: 'rada', mode: 'insensitive' } });
  });

  it('busca por nombre completo y apellidos separados por espacios', async () => {
    const or = await alternativas('MIGUEL QA FLORES PRUEBA');
    expect(or).toContainEqual({
      AND: ['MIGUEL', 'QA', 'FLORES', 'PRUEBA'].map((palabra) => ({
        OR: [
          { nombres: { contains: palabra, mode: 'insensitive' } },
          { primerApellido: { contains: palabra, mode: 'insensitive' } },
          { segundoApellido: { contains: palabra, mode: 'insensitive' } },
        ],
      })),
    });
  });

  it('busca el CI con complemento como dos campos exactos', async () => {
    await service.listar({ q: 'CI 5465465 -1b' });
    expect(prisma.persona.findMany.mock.calls[0][0].where.AND).toContainEqual({
      tipoDocumento: 'CI', numeroDocumento: '5465465', complemento: { equals: '1b', mode: 'insensitive' },
    });
  });

  it('excluye del filtro beneficiario a quien tiene afiliación propia', async () => {
    await service.listar({ rol: 'BENEFICIARIO' });
    expect(prisma.persona.findMany.mock.calls[0][0].where.AND).toContainEqual({
      afiliaciones: { none: {} },
      relacionComoBeneficiario: { some: { fechaFin: null, estado: { not: 'TERMINADA' } } },
    });
  });

  it('filtra vínculos abiertos antes de limitar resultados y devuelve los tipos de baja posibles', async () => {
    prisma.persona.findMany.mockResolvedValue([
      { id: 1, nombres: 'ANA', primerApellido: 'PÉREZ', fechaNacimiento: new Date('1990-01-01'),
        _count: { afiliaciones: 1, relacionComoBeneficiario: 0 } },
      { id: 2, nombres: 'LUIS', primerApellido: 'PÉREZ', fechaNacimiento: new Date('2012-01-01'),
        _count: { afiliaciones: 0, relacionComoBeneficiario: 1 } },
    ]);

    const resultado = await service.listar({ q: 'Pérez', paraBaja: 'true', limit: 5 });
    const consulta = prisma.persona.findMany.mock.calls[0][0];
    expect(consulta.where.AND).toHaveLength(2);
    expect(consulta.where.AND[1]).toEqual({ OR: [
      { afiliaciones: { some: { fechaFin: null } } },
      { relacionComoBeneficiario: { some: { fechaFin: null } } },
    ] });
    expect(prisma.persona.count).toHaveBeenCalledWith({ where: consulta.where });
    expect(consulta.take).toBe(5);
    expect(resultado.items.map(p => p.tiposBaja)).toEqual([['TITULAR'], ['BENEFICIARIO']]);
  });

  it('separa afiliados con derechos vigentes de quienes no tienen cobertura', async () => {
    prisma.persona.findMany.mockResolvedValue([
      {
        id: 1, nombres: 'JUAN', primerApellido: 'VIGENTE', fechaNacimiento: new Date('1990-01-01'),
        afiliaciones: [{ id: 10, estado: 'ACTIVA', fechaFin: null, empresa: { id: 1, razonSocial: 'EMPRESA DEMO', nit: '100' } }],
        relacionComoBeneficiario: [],
      },
      {
        id: 2, nombres: 'MARIA', primerApellido: 'SIN_COBERTURA', fechaNacimiento: new Date('1992-01-01'),
        afiliaciones: [],
        relacionComoBeneficiario: [],
      },
    ]);

    const vigentes = await service.listar({ derechosVigentes: true });
    expect(vigentes.items.map(p => p.id)).toEqual([1]);

    const desafiliados = await service.listar({ derechosVigentes: false });
    expect(desafiliados.items.map(p => p.id)).toEqual([2]);
  });

  it('filtra conAtencionConsulta solo para personas con atención clínica en Consulta Externa', async () => {
    await service.listar({ derechosVigentes: false, conAtencionConsulta: true });
    const consulta = prisma.persona.findMany.mock.calls[0][0];
    expect(consulta.where.AND).toContainEqual({
      OR: [
        { notasConsulta: { some: {} } },
        { carpetasGarantiaCarnet: { some: {} } },
        { reservas: { some: { estado: 'atendida' } } },
        { interconsultas: { some: {} } },
      ],
    });
  });
});
