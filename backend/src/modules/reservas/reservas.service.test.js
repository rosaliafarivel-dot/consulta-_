jest.mock('../../config/prisma-client', () => ({
  persona: { findFirst: jest.fn() },
  planificacionMedica: { findUnique: jest.fn(), updateMany: jest.fn() },
  ausencia: { findFirst: jest.fn() },
  reserva: { findUnique: jest.fn(), findMany: jest.fn(), update: jest.fn(), create: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./reservas.service');

const bloqueActivo = {
  id: 10,
  estado: 'activo',
  medicoId: 1,
  consultorioId: 1,
  especialidadId: 1,
  establecimientoId: 1,
  fecha: new Date('2026-01-01'),
  horaInicio: '08:00',
  horaFin: '10:00',
  duracionCitaMinutos: 30,
  cuposPresenciales: 2,
  cuposPresencialesOcupados: 0,
  cuposVirtuales: 1,
  cuposVirtualesOcupados: 0,
};

const datosValidos = { ci: '123', planificacionId: 10, hora: '08:00', modalidad: 'presencial' };

/** Titular con afiliación vigente y activa. */
const titularActivo = {
  id: 1, numeroDocumento: '123', nombres: 'Juan', primerApellido: 'Mamani',
  afiliaciones: [{ id: 1, estado: 'ACTIVA', fechaFin: null }],
  relacionComoBeneficiario: [],
};

/** Beneficiario: no tiene afiliación propia, hereda la del titular. */
const beneficiarioActivo = {
  id: 5, numeroDocumento: '123', nombres: 'Diego', primerApellido: 'Mamani',
  afiliaciones: [],
  relacionComoBeneficiario: [{
    id: 7, estado: 'VALIDADA', fechaFin: null,
    titular: { id: 99, afiliaciones: [{ id: 2, estado: 'ACTIVA', fechaFin: null }] },
  }],
};

describe('reservas.service.crear', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.persona.findFirst.mockResolvedValue(titularActivo);
    prisma.planificacionMedica.findUnique.mockResolvedValue(bloqueActivo);
    prisma.ausencia.findFirst.mockResolvedValue(null);
    prisma.planificacionMedica.updateMany.mockResolvedValue({ count: 1 });
    // Simula prisma.$transaction ejecutando el callback con un `tx` que expone los
    // mismos mocks (mismo patrón usado en el resto del backend para testear código
    // que usa $transaction con callback).
    prisma.$transaction.mockImplementation((cb) => cb(prisma));
  });

  it('rechaza con 400 si la modalidad no es válida', async () => {
    await expect(service.crear({ ...datosValidos, modalidad: 'telefonica' })).rejects.toMatchObject({ status: 400, code: 'modalidad_invalida' });
  });

  it('rechaza con 404 si el documento no corresponde a ninguna persona', async () => {
    prisma.persona.findFirst.mockResolvedValue(null);
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 404, code: 'persona_no_encontrada' });
  });

  it('reserva para el bebé seleccionado por ID aunque su número coincida con otro documento', async () => {
    prisma.persona.findFirst.mockResolvedValue({ ...beneficiarioActivo, id: 8, tipoDocumento: 'CERT_NAC' });
    prisma.reserva.create.mockResolvedValue({
      id: 2, estado: 'confirmada', modalidad: 'presencial', planificacionId: 10,
      fecha: new Date('2026-01-01'), creadoEn: new Date(),
    });
    await service.crear({ ...datosValidos, personaId: 8 });
    expect(prisma.persona.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 8 } }));
    expect(prisma.reserva.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ personaId: 8 }),
    }));
  });

  it('guarda al beneficiario como paciente, no a su titular', async () => {
    // Antes, rsr_asegurado_id guardaba al TITULAR cuando la cita era para un
    // beneficiario, así que el campo significaba dos cosas distintas.
    prisma.persona.findFirst.mockResolvedValue(beneficiarioActivo);
    prisma.reserva.create.mockResolvedValue({
      id: 2, estado: 'confirmada', modalidad: 'presencial', planificacionId: 10,
      fecha: new Date('2026-01-01'), creadoEn: new Date(),
    });

    const resultado = await service.crear(datosValidos);

    expect(prisma.reserva.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ personaId: 5 }),
    }));
    expect(resultado.rsr_estado).toBe('confirmada');
  });

  it('rechaza con 409 si la persona no tiene derechos vigentes', async () => {
    prisma.persona.findFirst.mockResolvedValue({
      ...titularActivo,
      afiliaciones: [{ id: 1, estado: 'DESAFILIADA', fechaFin: null }],
    });
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 409, code: 'sin_derechos_vigentes' });
  });

  it('rechaza con 409 si el titular del beneficiario perdió la afiliación', async () => {
    prisma.persona.findFirst.mockResolvedValue({
      ...beneficiarioActivo,
      relacionComoBeneficiario: [{
        id: 7, estado: 'VALIDADA', fechaFin: null,
        titular: { id: 99, afiliaciones: [{ id: 2, estado: 'DESAFILIADA', fechaFin: null }] },
      }],
    });
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 409, code: 'sin_derechos_vigentes' });
  });

  it('rechaza con 404 si el bloque de planificación no existe o no está activo', async () => {
    prisma.planificacionMedica.findUnique.mockResolvedValue({ ...bloqueActivo, estado: 'suspendido' });
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 404, code: 'planificacion_no_encontrada' });
  });

  it('rechaza con 400 si la hora no corresponde a un turno válido del bloque', async () => {
    await expect(service.crear({ ...datosValidos, hora: '08:10' })).rejects.toMatchObject({ status: 400, code: 'hora_invalida' });
  });

  it('rechaza con 409 si el médico tiene una ausencia registrada esa fecha', async () => {
    prisma.ausencia.findFirst.mockResolvedValue({ id: 5 });
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 409, code: 'medico_ausente' });
  });

  it('rechaza con 409 sin_cupos_modalidad si el updateMany atómico de reserva de cupo pierde la carrera (count 0)', async () => {
    prisma.planificacionMedica.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 409, code: 'sin_cupos_modalidad' });
    expect(prisma.reserva.create).not.toHaveBeenCalled();
  });

  it('convierte una violación P2002 de la BD (carrera ganada por otra reserva concurrente en el mismo minuto exacto) en un 409 limpio', async () => {
    const errorUnico = Object.assign(new Error('Unique constraint failed'), { code: 'P2002' });
    prisma.reserva.create.mockRejectedValue(errorUnico);
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ status: 409, code: 'horario_ocupado' });
  });

  it('propaga cualquier otro error de la BD sin enmascararlo', async () => {
    const otroError = new Error('conexión perdida');
    prisma.reserva.create.mockRejectedValue(otroError);
    await expect(service.crear(datosValidos)).rejects.toThrow('conexión perdida');
  });

  it('crea la reserva reservando el cupo de la modalidad elegida cuando no hay conflicto', async () => {
    prisma.reserva.create.mockResolvedValue({
      id: 1, estado: 'confirmada', modalidad: 'presencial', planificacionId: 10,
      fecha: new Date('2026-01-01'), creadoEn: new Date(),
    });
    const resultado = await service.crear(datosValidos);
    expect(prisma.planificacionMedica.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: 10 }) })
    );
    expect(prisma.reserva.create).toHaveBeenCalled();
    expect(resultado.rsr_estado).toBe('confirmada');
  });
});

describe('reservas.service.actualizarEstado', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('libera el cupo del bloque planificado al cancelar una reserva que tenía uno reservado', async () => {
    prisma.reserva.findUnique.mockResolvedValue({
      id: 1, estado: 'confirmada', planificacionId: 10, modalidad: 'presencial',
      motivoInasistencia: null, motivoNoAsignada: null,
    });
    prisma.reserva.update.mockResolvedValue({
      id: 1, estado: 'cancelada', planificacionId: 10, modalidad: 'presencial',
      fecha: new Date('2026-01-01'), creadoEn: new Date(),
    });
    prisma.planificacionMedica.updateMany.mockResolvedValue({ count: 1 });

    await service.actualizarEstado(1, { estado: 'cancelada' }, prisma);

    expect(prisma.planificacionMedica.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ id: 10 }) })
    );
  });

  it('no intenta liberar cupo si la reserva no estaba ligada a ninguna planificación', async () => {
    prisma.reserva.findUnique.mockResolvedValue({
      id: 2, estado: 'confirmada', planificacionId: null, modalidad: 'presencial',
      motivoInasistencia: null, motivoNoAsignada: null,
    });
    prisma.reserva.update.mockResolvedValue({
      id: 2, estado: 'cancelada', planificacionId: null, modalidad: 'presencial',
      fecha: new Date('2026-01-01'), creadoEn: new Date(),
    });

    await service.actualizarEstado(2, { estado: 'cancelada' }, prisma);

    expect(prisma.planificacionMedica.updateMany).not.toHaveBeenCalled();
  });
});

describe('reservas.service.listar', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.reserva.findMany.mockResolvedValue([]);
  });

  it('omite el filtro de especialidad cuando recibe TODAS pero aplica estado si es válido', async () => {
    await service.listar({
      desde: '2026-12-14',
      hasta: '2026-12-14',
      especialidadId: 'TODAS',
      estado: 'atendida',
    });

    expect(prisma.reserva.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          estado: 'atendida',
          fecha: expect.objectContaining({ gte: expect.any(Date), lt: expect.any(Date) }),
        }),
      })
    );
    const callWhere = prisma.reserva.findMany.mock.calls[0][0].where;
    expect(callWhere.especialidadId).toBeUndefined();
  });

  it('filtra por especialidadId numérico cuando se envía una especialidad específica', async () => {
    await service.listar({
      desde: '2026-12-14',
      hasta: '2026-12-14',
      especialidadId: '14',
      estado: 'invalido',
    });

    const callWhere = prisma.reserva.findMany.mock.calls[0][0].where;
    expect(callWhere.especialidadId).toBe(14);
    expect(callWhere.estado).toBeUndefined();
  });
});
