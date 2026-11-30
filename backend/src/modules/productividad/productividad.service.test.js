jest.mock('../../config/prisma-client', () => ({
  reserva: { findMany: jest.fn() },
  medico: { findMany: jest.fn() },
  especialidad: { findMany: jest.fn() },
  ausencia: { findMany: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./productividad.service');

beforeEach(() => {
  jest.resetAllMocks();
  prisma.reserva.findMany.mockResolvedValue([]);
  prisma.medico.findMany.mockResolvedValue([
    { id: 1, nombre: 'Carlos Alberto', apellidoPaterno: 'Mendoza', especialidadId: 4 },
  ]);
  prisma.especialidad.findMany.mockResolvedValue([{ id: 4, nombre: 'Cardiología' }]);
  prisma.ausencia.findMany.mockResolvedValue([
    { medicoId: 1, fechaDesde: new Date('2026-11-17'), fechaHasta: new Date('2026-11-19') },
    { medicoId: 1, fechaDesde: new Date('2026-11-18'), fechaHasta: new Date('2026-11-19') },
  ]);
});

test('cuenta los tres días de ausencia sin duplicar los rangos superpuestos', async () => {
  const resultado = await service.indicadoresPeriodo('2026-11-16', '2026-11-20');
  expect(resultado).toMatchObject({
    diasEnRango: 5, diasAusenciaMedica: 3, capacidadPerdidaPorAusencias: 48,
    capacidadInstalada: 32, inasistencias: 0,
  });
});

test('expone los días y cupos perdidos en el detalle del médico', async () => {
  const [medico] = await service.productividadPorMedico('2026-11-17', '2026-11-19');
  expect(medico).toMatchObject({
    medicoId: 1, diasAusencia: 3, capacidadPerdidaPorAusencias: 48, capacidadInstalada: 0,
  });
});


test('el filtro de sucursal usa la sede clasificada aunque el establecimiento histórico tenga otro ID', async () => {
  prisma.medico.findMany.mockResolvedValue([{ id: 1, nombre: 'Carlos Alberto', apellidoPaterno: 'Mendoza', especialidadId: 4, sedeId: 16, establecimientoId: 1 }]);
  const resultado = await service.indicadoresPeriodo('2026-11-17', '2026-11-19', { establecimientoId: 16 });
  expect(resultado).toMatchObject({ medicosActivos: 1, diasAusenciaMedica: 3, capacidadPerdidaPorAusencias: 48 });
});
