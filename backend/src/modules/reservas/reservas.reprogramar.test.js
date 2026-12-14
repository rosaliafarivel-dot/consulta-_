jest.mock('../../config/prisma-client', () => ({
  planificacionMedica: { findUnique: jest.fn(), updateMany: jest.fn() },
  ausencia: { findFirst: jest.fn() },
  reserva: { findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  $executeRaw: jest.fn(), $queryRaw: jest.fn(),
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./reservas.service');

const bloqueNuevo = {
  id: 20,
  estado: 'activo',
  medicoId: 2,
  consultorioId: 3,
  especialidadId: 4,
  establecimientoId: 1,
  fecha: new Date('2026-10-05T00:00:00.000Z'),
  horaInicio: '08:00',
  horaFin: '10:00',
  duracionCitaMinutos: 30,
};

const reservaActual = (extra = {}) => ({
  id: 1, estado: 'confirmada', modalidad: 'presencial', planificacionId: 10, hora: '08:00',
  personaId: 8, medicoId: 1, fecha: new Date('2026-10-01T00:00:00.000Z'), ...extra,
});

const movida = {
  id: 1, estado: 'confirmada', modalidad: 'presencial', planificacionId: 20, hora: '09:00',
  fecha: new Date('2026-10-05T00:00:00.000Z'), creadoEn: new Date(),
};

describe('reservas.service.reprogramar', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$queryRaw.mockResolvedValue([{ ocupada: false }]);
    prisma.reserva.findUnique.mockResolvedValue(reservaActual());
    prisma.planificacionMedica.findUnique.mockResolvedValue(bloqueNuevo);
    prisma.planificacionMedica.updateMany.mockResolvedValue({ count: 1 });
    prisma.ausencia.findFirst.mockResolvedValue(null);
    prisma.reserva.update.mockResolvedValue(movida);
    prisma.$transaction.mockImplementation((cb) => cb(prisma));
  });

  it('rechaza mover a un día ocupado sin consumir un cupo', async () => {
    prisma.$queryRaw.mockResolvedValue([{ ocupada: true }]);
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 409, code: 'reserva_diaria_existente' });
    expect(prisma.planificacionMedica.updateMany).not.toHaveBeenCalled();
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });

  it('404 si la reserva no existe', async () => {
    prisma.reserva.findUnique.mockResolvedValue(null);
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 404, code: 'reserva_no_encontrada' });
  });

  it.each(['atendida', 'cancelada', 'no_asistio'])('409 si la reserva está %s: ya es historia', async (estado) => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ estado }));
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 409, code: 'estado_no_reprogramable' });
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });

  it('acepta reprogramar una reserva pendiente', async () => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ estado: 'pendiente' }));
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' })).resolves.toBeDefined();
  });

  it('404 si el bloque no existe o está suspendido', async () => {
    prisma.planificacionMedica.findUnique.mockResolvedValue({ ...bloqueNuevo, estado: 'suspendido' });
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 404, code: 'planificacion_no_encontrada' });
  });

  it('400 si la hora no es un turno del bloque', async () => {
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:10' }))
      .rejects.toMatchObject({ status: 400, code: 'hora_invalida' });
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '10:00' }))
      .rejects.toMatchObject({ status: 400, code: 'hora_invalida' });
  });

  it('400 si no cambia nada (mismo bloque y misma hora)', async () => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ planificacionId: 20, hora: '09:00' }));
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 400, code: 'sin_cambios' });
  });

  it('409 si el médico del bloque nuevo tiene una ausencia ese día', async () => {
    prisma.ausencia.findFirst.mockResolvedValue({ id: 1 });
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 409, code: 'medico_ausente' });
  });

  it('al cambiar de bloque toma el cupo del nuevo y libera el del anterior, con la modalidad de la reserva', async () => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ modalidad: 'virtual' }));
    await service.reprogramar(1, { planificacionId: 20, hora: '09:00' });

    const llamadas = prisma.planificacionMedica.updateMany.mock.calls.map(([arg]) => arg);
    const tomado = llamadas.find((a) => a.where.id === 20);
    const liberado = llamadas.find((a) => a.where.id === 10);
    expect(tomado.data).toEqual({ cuposVirtualesOcupados: { increment: 1 } });
    expect(liberado.data).toEqual({ cuposVirtualesOcupados: { decrement: 1 } });
  });

  it('mueve la reserva a la agenda del bloque nuevo (médico, consultorio, fecha, turno)', async () => {
    await service.reprogramar(1, { planificacionId: 20, hora: '09:00' });
    expect(prisma.reserva.update).toHaveBeenCalledWith({
      where: { id: 1, estado: 'confirmada', planificacionId: 10, hora: '08:00' },
      data: expect.objectContaining({
        medicoId: 2, consultorioId: 3, especialidadId: 4, establecimientoId: 1,
        planificacionId: 20, fecha: bloqueNuevo.fecha, hora: '09:00', turno: 'mañana',
      }),
    });
  });

  it('un cambio de hora dentro del mismo bloque no toca ningún cupo', async () => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ planificacionId: 20, hora: '08:00' }));
    await service.reprogramar(1, { planificacionId: 20, hora: '09:30' });
    expect(prisma.planificacionMedica.updateMany).not.toHaveBeenCalled();
    expect(prisma.reserva.update).toHaveBeenCalled();
  });

  it('una reserva sin bloque anterior solo toma el cupo del nuevo', async () => {
    prisma.reserva.findUnique.mockResolvedValue(reservaActual({ planificacionId: null }));
    await service.reprogramar(1, { planificacionId: 20, hora: '09:00' });
    const ids = prisma.planificacionMedica.updateMany.mock.calls.map(([a]) => a.where.id);
    expect(ids).toEqual([20]);
  });

  it('409 sin_cupos_modalidad si el bloque nuevo no tiene cupo, y no mueve nada', async () => {
    prisma.planificacionMedica.updateMany.mockResolvedValueOnce({ count: 0 });
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 409, code: 'sin_cupos_modalidad' });
    expect(prisma.reserva.update).not.toHaveBeenCalled();
  });

  it('convierte la violación única de la BD en 409 horario_ocupado', async () => {
    prisma.reserva.update.mockRejectedValue(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' }))
      .rejects.toMatchObject({ status: 409, code: 'horario_ocupado' });
  });

  it('propaga otros errores de la BD', async () => {
    prisma.reserva.update.mockRejectedValue(new Error('conexión perdida'));
    await expect(service.reprogramar(1, { planificacionId: 20, hora: '09:00' })).rejects.toThrow('conexión perdida');
  });
});

describe('reservas.service.listar', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.reserva.findMany.mockResolvedValue([]);
  });

  const donde = () => prisma.reserva.findMany.mock.calls[0][0].where;

  it('sin parámetros no filtra (comportamiento histórico)', async () => {
    await service.listar();
    expect(donde()).toEqual({});
  });

  it('filtra por rango inclusivo', async () => {
    await service.listar({ desde: '2026-10-01', hasta: '2026-10-31' });
    expect(donde()).toEqual({
      fecha: { gte: new Date('2026-10-01T00:00:00.000Z'), lt: new Date('2026-11-01T00:00:00.000Z') },
    });
  });

  it('acepta solo un extremo', async () => {
    await service.listar({ desde: '2026-10-01' });
    expect(donde()).toEqual({ fecha: { gte: new Date('2026-10-01T00:00:00.000Z') } });
  });

  it('rechaza fechas con formato inválido y rangos invertidos', async () => {
    await expect(service.listar({ desde: '1/10/2026' })).rejects.toMatchObject({ status: 400, code: 'fecha_invalida' });
    await expect(service.listar({ hasta: 'mañana' })).rejects.toMatchObject({ status: 400, code: 'fecha_invalida' });
    await expect(service.listar({ desde: '2026-10-31', hasta: '2026-10-01' }))
      .rejects.toMatchObject({ status: 400, code: 'rango_invalido' });
    expect(prisma.reserva.findMany).not.toHaveBeenCalled();
  });

  it('ordena por fecha y hora, e incluye a la persona', async () => {
    await service.listar();
    const arg = prisma.reserva.findMany.mock.calls[0][0];
    expect(arg.orderBy).toEqual([{ fecha: 'asc' }, { hora: 'asc' }, { id: 'asc' }]);
    expect(arg.include.persona.select).toMatchObject({ nombres: true, numeroDocumento: true });
  });

  it('devuelve el nombre y el documento de la persona, con complemento si lo hay', async () => {
    prisma.reserva.findMany.mockResolvedValue([{
      id: 1, estado: 'confirmada', modalidad: 'presencial', planificacionId: 10,
      fecha: new Date('2026-10-01T00:00:00.000Z'), creadoEn: new Date(),
      persona: { nombres: 'Ana', primerApellido: 'Lopez', segundoApellido: null, numeroDocumento: '123', complemento: '1A' },
    }]);
    const [r] = await service.listar();
    expect(r).toMatchObject({ rsr_persona_nombre: 'Ana Lopez', rsr_persona_documento: '123-1A' });
  });

  it('una persona sin documento da documento null, no "null"', async () => {
    prisma.reserva.findMany.mockResolvedValue([{
      id: 1, estado: 'confirmada', modalidad: 'presencial', planificacionId: null,
      fecha: new Date('2026-10-01T00:00:00.000Z'), creadoEn: new Date(),
      persona: { nombres: 'Ana', primerApellido: 'Lopez', segundoApellido: 'Paz', numeroDocumento: null, complemento: null },
    }]);
    const [r] = await service.listar();
    expect(r.rsr_persona_nombre).toBe('Ana Lopez Paz');
    expect(r.rsr_persona_documento).toBeNull();
  });
});
