jest.mock('../../config/prisma-client', () => ({
  padronLegado: { groupBy: jest.fn(), count: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./padron-legado.service');

const fila = (extra = {}) => ({
  id: 1,
  legadoId: 77,
  personaId: null,
  estadoImportacion: 'RECHAZADO',
  motivoRechazo: 'SEXO_INVALIDO',
  detalleRechazo: null,
  coincideConPersonaId: null,
  matriculaLegada: '98-0606-LAO',
  tipoAfiliado: 'BENEFICIARIO',
  estadoLegado: 'ACTIVO',
  datos: { cedula: 'N/A LP', name: 'ANA', lastname: 'LOPEZ ORTIZ', day_of_birth: '6/6/1998', gender: 'N/A' },
  importadoEn: new Date('2026-09-30T00:00:00.000Z'),
  ...extra,
});

describe('padron-legado.service', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('resumen', () => {
    it('separa importadas, rechazadas y el motivo de cada rechazo', async () => {
      prisma.padronLegado.groupBy
        .mockResolvedValueOnce([
          { estadoImportacion: 'IMPORTADO', _count: { _all: 90 } },
          { estadoImportacion: 'RECHAZADO', _count: { _all: 10 } },
        ])
        .mockResolvedValueOnce([
          { motivoRechazo: 'DOCUMENTO_DUPLICADO', _count: { _all: 7 } },
          { motivoRechazo: 'SEXO_INVALIDO', _count: { _all: 3 } },
        ])
        .mockResolvedValueOnce([
          { tipoAfiliado: 'TITULAR', estadoLegado: 'ACTIVO', _count: { _all: 40 } },
        ]);

      const r = await service.resumen();
      expect(r.total).toBe(100);
      expect(r.importadas).toBe(90);
      expect(r.rechazadas).toBe(10);
      expect(r.rechazadasPorMotivo).toEqual([
        { motivo: 'DOCUMENTO_DUPLICADO', cantidad: 7 },
        { motivo: 'SEXO_INVALIDO', cantidad: 3 },
      ]);
      expect(r.importadasPorTipo).toEqual([{ tipoAfiliado: 'TITULAR', estadoLegado: 'ACTIVO', cantidad: 40 }]);
    });

    it('sin datos devuelve ceros, no undefined', async () => {
      prisma.padronLegado.groupBy.mockResolvedValue([]);
      expect(await service.resumen()).toMatchObject({ total: 0, importadas: 0, rechazadas: 0 });
    });
  });

  describe('listarRechazadas', () => {
    beforeEach(() => {
      prisma.padronLegado.count.mockResolvedValue(1);
      prisma.padronLegado.findMany.mockResolvedValue([fila()]);
    });

    it('solo lista rechazadas y proyecta los datos crudos', async () => {
      const r = await service.listarRechazadas({});
      const { where } = prisma.padronLegado.findMany.mock.calls[0][0];
      expect(where.AND).toContainEqual({ estadoImportacion: 'RECHAZADO' });
      expect(r.items[0]).toMatchObject({
        legadoId: 77, motivo: 'SEXO_INVALIDO', cedula: 'N/A LP', nombres: 'ANA', apellidos: 'LOPEZ ORTIZ', sexo: 'N/A',
      });
      expect(r.items[0].datos).toBeUndefined();
    });

    it('rechaza un motivo que no existe', async () => {
      await expect(service.listarRechazadas({ motivo: 'INVENTADO' })).rejects.toMatchObject({
        status: 400, code: 'motivo_invalido',
      });
    });

    it.each(['FECHA_INVALIDA', 'DATOS_INCOMPLETOS'])('filtra por motivo %s', async (motivo) => {
      await service.listarRechazadas({ motivo });
      const { where } = prisma.padronLegado.findMany.mock.calls[0][0];
      expect(where.AND).toContainEqual({ motivoRechazo: motivo });
    });

    it('un término numérico también busca por id del legado', async () => {
      await service.listarRechazadas({ q: '77' });
      const { where } = prisma.padronLegado.findMany.mock.calls[0][0];
      const or = where.AND.find((c) => c.OR).OR;
      expect(or).toContainEqual({ legadoId: 77 });
    });

    it('busca en mayúsculas porque el legado las guardaba así', async () => {
      await service.listarRechazadas({ q: 'lopez' });
      const { where } = prisma.padronLegado.findMany.mock.calls[0][0];
      const or = where.AND.find((c) => c.OR).OR;
      expect(or).toContainEqual({ datos: { path: ['lastname'], string_contains: 'LOPEZ' } });
    });

    it('acota el tamaño de página y pagina desde 1', async () => {
      await service.listarRechazadas({ page: '3', limit: '5000' });
      expect(prisma.padronLegado.findMany).toHaveBeenCalledWith(expect.objectContaining({ skip: 200, take: 100 }));
      await service.listarRechazadas({ page: '-4' });
      expect(prisma.padronLegado.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ skip: 0 }));
    });
  });

  describe('dePersona', () => {
    it('devuelve el rastro legado', async () => {
      prisma.padronLegado.findUnique.mockResolvedValue(fila({ personaId: 5, estadoImportacion: 'IMPORTADO' }));
      const r = await service.dePersona('5');
      expect(prisma.padronLegado.findUnique).toHaveBeenCalledWith({ where: { personaId: 5 } });
      expect(r).toMatchObject({ legadoId: 77, matriculaLegada: '98-0606-LAO', tipoAfiliado: 'BENEFICIARIO' });
    });

    it('404 si la persona no viene del legado', async () => {
      prisma.padronLegado.findUnique.mockResolvedValue(null);
      await expect(service.dePersona(9)).rejects.toMatchObject({ status: 404, code: 'sin_rastro_legado' });
    });
  });
});
