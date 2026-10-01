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
    expect(or).toContainEqual({ numeroDocumento: { startsWith: 'rada' } });
    expect(or).toContainEqual({ primerApellido: { contains: 'rada', mode: 'insensitive' } });
  });
});
