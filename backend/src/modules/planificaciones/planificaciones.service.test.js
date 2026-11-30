jest.mock('../../config/prisma-client', () => ({
  medico: { findUnique: jest.fn() },
  especialidad: { findUnique: jest.fn() },
  consultorio: { findUnique: jest.fn() },
  establecimiento: { findUnique: jest.fn() },
  ausencia: { findFirst: jest.fn() },
  planificacionMedica: {
    findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn(), updateMany: jest.fn(),
  },
}));

const prisma = require('../../config/prisma-client');
const service = require('./planificaciones.service');

const datos = {
  establecimientoId: 1, especialidadId: 4, consultorioId: 1, medicoId: 1,
  fecha: '2026-11-17', horaInicio: '08:00', horaFin: '12:00',
  duracionCitaMinutos: 30, cuposPresenciales: 6, cuposVirtuales: 2,
};
const bloque = {
  ...datos, id: 10, fecha: new Date(datos.fecha), creadoEn: new Date(),
  estado: 'activo', cuposPresencialesOcupados: 0, cuposVirtualesOcupados: 0,
};

beforeEach(() => {
  jest.resetAllMocks();
  prisma.medico.findUnique.mockResolvedValue({ id: 1 });
  prisma.especialidad.findUnique.mockResolvedValue({ id: 4 });
  prisma.consultorio.findUnique.mockResolvedValue({ id: 1 });
  prisma.establecimiento.findUnique.mockResolvedValue({ id: 1 });
  prisma.ausencia.findFirst.mockResolvedValue(null);
  prisma.planificacionMedica.findMany.mockResolvedValue([]);
  prisma.planificacionMedica.findUnique.mockResolvedValue(bloque);
  prisma.planificacionMedica.create.mockResolvedValue(bloque);
  prisma.planificacionMedica.update.mockResolvedValue(bloque);
});

test('la suspensión exige que no haya cupos ocupados ni fichas sin cancelar', async () => {
  prisma.planificacionMedica.updateMany.mockResolvedValue({ count: 0 });
  await expect(service.cambiarEstado(10, 'suspendido')).rejects.toMatchObject({
    status: 409, code: 'planificacion_con_reservas',
  });
  expect(prisma.planificacionMedica.updateMany).toHaveBeenCalledWith({
    where: { id: 10, cuposPresencialesOcupados: 0, cuposVirtualesOcupados: 0, reservas: { none: { estado: { not: 'cancelada' } } } },
    data: { estado: 'suspendido' },
  });
});

test.each(['2026-11-17', '2026-11-18', '2026-11-19'])('rechaza planificar durante la ausencia el %s', async fecha => {
  prisma.ausencia.findFirst.mockResolvedValue({ medicoId: 1 });
  await expect(service.crear({ ...datos, fecha })).rejects.toMatchObject({
    status: 409, code: 'medico_ausente',
  });
  expect(prisma.ausencia.findFirst).toHaveBeenCalledWith({
    where: { medicoId: 1, fechaDesde: { lte: new Date(fecha) }, fechaHasta: { gte: new Date(fecha) } },
  });
  expect(prisma.planificacionMedica.create).not.toHaveBeenCalled();
});

test('permite un bloque válido fuera de la ausencia', async () => {
  await expect(service.crear(datos)).resolves.toMatchObject({ pln_id: 10 });
});

test.each(['2026-02-30', 'no-es-fecha', ''])('devuelve 400 ante una fecha inválida %s', async fecha => {
  await expect(service.crear({ ...datos, fecha })).rejects.toMatchObject({ status: 400 });
  expect(prisma.planificacionMedica.create).not.toHaveBeenCalled();
});

test('rechaza un identificador inválido antes de enviarlo a Prisma', async () => {
  await expect(service.crear({ ...datos, medicoId: 'inválido' })).rejects.toMatchObject({ status: 400 });
});

test('rechaza mover un bloque a una fecha con ausencia', async () => {
  prisma.ausencia.findFirst.mockResolvedValue({ medicoId: 1 });
  await expect(service.actualizar(10, { fecha: '2026-11-18' })).rejects.toMatchObject({
    status: 409, code: 'medico_ausente',
  });
  expect(prisma.planificacionMedica.update).not.toHaveBeenCalled();
});

test('rechaza reactivar un bloque en una fecha con ausencia', async () => {
  prisma.ausencia.findFirst.mockResolvedValue({ medicoId: 1 });
  await expect(service.cambiarEstado(10, 'activo')).rejects.toMatchObject({
    status: 409, code: 'medico_ausente',
  });
  expect(prisma.planificacionMedica.update).not.toHaveBeenCalled();
});
