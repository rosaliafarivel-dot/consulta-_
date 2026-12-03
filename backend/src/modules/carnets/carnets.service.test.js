jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  relacionFamiliar: { findMany: jest.fn() },
  correlativoCarnet: { upsert: jest.fn() },
  carnetEmitido: { findMany: jest.fn(), createMany: jest.fn(), groupBy: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const { emitir } = require('./carnets.service');

const operacionId = '0'.repeat(32);
const totales = { titular: 1, grupo: 2, porPersona: { 1: 1, 2: 1 } };

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation(fn => fn(prisma));
  prisma.persona.findUnique.mockResolvedValue({ id: 1 });
  prisma.relacionFamiliar.findMany.mockResolvedValue([{ beneficiarioPersonaId: 2 }]);
  prisma.carnetEmitido.findMany.mockResolvedValue([]);
  prisma.correlativoCarnet.upsert.mockResolvedValue({ ultimoNumero: 2 });
  prisma.carnetEmitido.groupBy.mockResolvedValue([
    { personaId: 1, _count: { _all: 1 } }, { personaId: 2, _count: { _all: 1 } },
  ]);
});

test('cuenta un solo carnet por cada integrante de una emisión familiar', async () => {
  const resultado = await emitir(1, { operacionId, personas: [2, 1, 2] }, 8);
  expect(resultado).toMatchObject(totales);
  expect(resultado.emisiones).toEqual([
    { personaId: 1, numero: 1, gestion: expect.any(Number), emitidoEn: expect.any(Date) },
    { personaId: 2, numero: 2, gestion: expect.any(Number), emitidoEn: expect.any(Date) },
  ]);
  expect(prisma.carnetEmitido.createMany).toHaveBeenCalledWith({
    data: resultado.emisiones.map(emision => ({ ...emision, titularPersonaId: 1, operacionId, usuarioId: 8 })),
  });
});

test('reintenta un conflicto de serialización y no vuelve a contar una operación confirmada', async () => {
  prisma.$transaction.mockRejectedValueOnce({ code: 'P2034' });
  const emisiones = [
    { personaId: 1, numero: 1, gestion: 2026, emitidoEn: new Date('2026-12-03') },
    { personaId: 2, numero: 2, gestion: 2026, emitidoEn: new Date('2026-12-03') },
  ];
  prisma.carnetEmitido.findMany.mockResolvedValue(emisiones);
  await expect(emitir(1, { operacionId, personas: [1, 2] }, 8)).resolves.toEqual({ ...totales, emisiones });
  expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  expect(prisma.carnetEmitido.createMany).not.toHaveBeenCalled();
});

test('rechaza reusar la misma operación para otras personas', async () => {
  prisma.carnetEmitido.findMany.mockResolvedValue([{ personaId: 1 }]);
  await expect(emitir(1, { operacionId, personas: [1, 2] }, 8)).rejects.toMatchObject({ code: 'emision_distinta' });
  expect(prisma.carnetEmitido.createMany).not.toHaveBeenCalled();
});

test('rechaza el PDF familiar si alguna persona ya no tiene vínculo con el titular', async () => {
  await expect(emitir(1, { operacionId, personas: [1, 2, 3] }, 8)).rejects.toMatchObject({ code: 'beneficiario_fuera_del_grupo' });
  expect(prisma.carnetEmitido.createMany).not.toHaveBeenCalled();
});
