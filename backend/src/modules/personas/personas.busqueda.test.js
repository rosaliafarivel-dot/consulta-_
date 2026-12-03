jest.mock('../../config/prisma-client', () => ({
  persona: { findMany: jest.fn(), count: jest.fn() },
}));

jest.mock('../validacion-identidad/validacion-identidad.service', () => ({
  invalidarPorCambioDeDatos: jest.fn(),
}));

jest.mock('../../middleware/contexto-solicitud', () => ({ solicitudActual: jest.fn() }));
jest.mock('../../middleware/regional-afiliacion', () => ({
  cargarSedesAfiliacion: jest.fn().mockResolvedValue([]),
  filtroRegional: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const { solicitudActual } = require('../../middleware/contexto-solicitud');
const { filtroRegional } = require('../../middleware/regional-afiliacion');
const service = require('./personas.service');

describe('personas.service.listar — búsqueda por matrícula', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    solicitudActual.mockReturnValue(undefined);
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

  it('reconoce el prefijo CI y separa el complemento', async () => {
    await service.listar({ q: 'CI 5465465 -1b' });
    expect(prisma.persona.findMany.mock.calls[0][0].where.AND).toContainEqual({
      tipoDocumento: 'CI', numeroDocumento: { contains: '5465465', mode: 'insensitive' },
      complemento: { startsWith: '1b', mode: 'insensitive' },
    });
  });

  it('excluye del filtro beneficiario a quien tiene afiliación propia', async () => {
    await service.listar({ rol: 'BENEFICIARIO' });
    expect(prisma.persona.findMany.mock.calls[0][0].where.AND).toContainEqual({
      afiliaciones: { none: { fechaFin: null } },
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

  it('busca nombres y apellidos juntos, incluso en orden inverso', async () => {
    const nombreCompleto = (await alternativas('Quiroga, María')).find(filtro => filtro.AND).AND;
    expect(nombreCompleto[0].OR).toContainEqual({ segundoApellido: { contains: 'Quiroga', mode: 'insensitive' } });
    expect(nombreCompleto[1].OR).toContainEqual({ nombres: { contains: 'Maria', mode: 'insensitive' } });
  });

  it('limita los carnets al alcance regional y devuelve el número encontrado', async () => {
    const carnet = { gestion: 2026, numero: 15 };
    solicitudActual.mockReturnValue({ sedeOperacionId: 40 });
    filtroRegional.mockReturnValue({ in: [40, 42] });
    prisma.persona.findMany.mockResolvedValue([{
      id: 71, nombres: 'MARIA', primerApellido: 'QUIROGA', fechaNacimiento: new Date('1995-02-12'),
      carnetsEmitidos: [{ ...carnet, titularPersonaId: 70 }],
    }]);

    const { items } = await service.listar({ q: '2026-000015', buscarCarnet: true });
    const consulta = prisma.persona.findMany.mock.calls[0][0];
    const filtroCarnet = { ...carnet, sedeId: { in: [40, 42] } };
    expect(consulta.where.AND[0].OR).toContainEqual({ carnetsEmitidos: { some: filtroCarnet } });
    expect(consulta.include.carnetsEmitidos.where).toEqual(filtroCarnet);
    expect(items[0].carnetEncontrado).toEqual({ ...carnet, titularPersonaId: 70 });
  });

  it('el buscador general no consulta emisiones', async () => {
    await service.listar({ q: '2026-000015' });
    const consulta = prisma.persona.findMany.mock.calls[0][0];
    expect(consulta.include).not.toHaveProperty('carnetsEmitidos');
    expect(JSON.stringify(consulta.where)).not.toContain('"carnetsEmitidos"');
  });
});
