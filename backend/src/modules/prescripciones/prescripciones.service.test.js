const mockTx = {
  inventario: { findFirst: jest.fn(), updateMany: jest.fn() },
  prescripcion: { updateMany: jest.fn(), findFirst: jest.fn(), create: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  prescripcion: { findUnique: jest.fn(), findMany: jest.fn() },
  inventario: { findFirst: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../hl7/hl7.service', () => ({ generarRdeO11Prescripcion: jest.fn(() => Promise.resolve()) }));

const prisma = require('../../config/prisma-client');
const hl7Service = require('../hl7/hl7.service');
const service = require('./prescripciones.service');

const prescripcionBase = (overrides = {}) => ({
  id: 1, estado: 'emitida', fecha: new Date('2026-01-01'),
  items: [{ id: 1, medicamentoId: 5, medicamentoNombre: 'Paracetamol' }],
  ...overrides,
});

describe('prescripciones.service — marcarDispensada (integridad de stock)', () => {
  beforeEach(() => {
    // resetAllMocks (no solo clearAllMocks): también vacía la cola de mockResolvedValueOnce,
    // que de otro modo se filtra al siguiente test si un test anterior no consume todos sus "once".
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation((arg) => (typeof arg === 'function' ? arg(mockTx) : Promise.all(arg)));
  });

  it('rechaza con 404 si la prescripción no existe', async () => {
    prisma.prescripcion.findUnique.mockResolvedValue(null);
    await expect(service.marcarDispensada(1)).rejects.toMatchObject({ status: 404, code: 'prescripcion_no_encontrada' });
  });

  it('rechaza con 409 si ya fue dispensada — no se descuenta dos veces por el mismo registro', async () => {
    prisma.prescripcion.findUnique.mockResolvedValue(prescripcionBase({ estado: 'dispensada' }));
    await expect(service.marcarDispensada(1)).rejects.toMatchObject({ status: 409, code: 'ya_dispensada' });
  });

  it('rechaza con 409 si no hay ningún lote con existencia', async () => {
    prisma.prescripcion.findUnique.mockResolvedValueOnce(prescripcionBase());
    mockTx.inventario.findFirst.mockResolvedValue(null);
    await expect(service.marcarDispensada(1)).rejects.toMatchObject({ status: 409, code: 'sin_stock' });
  });

  it('rechaza con 409 (sin negativizar stock) si el decremento atómico pierde la carrera contra otra dispensación', async () => {
    prisma.prescripcion.findUnique.mockResolvedValue(prescripcionBase());
    mockTx.inventario.findFirst.mockResolvedValue({ id: 77, existencia: 1 });
    mockTx.inventario.updateMany.mockResolvedValue({ count: 0 }); // otra dispensación concurrente ya consumió la unidad
    await expect(service.marcarDispensada(1)).rejects.toMatchObject({ status: 409, code: 'sin_stock' });
  });

  it('rechaza con 409 si la transición de estado pierde la carrera (doble-click)', async () => {
    prisma.prescripcion.findUnique
      .mockResolvedValueOnce(prescripcionBase())
      .mockResolvedValueOnce({ ...prescripcionBase(), estado: 'dispensada' });
    mockTx.inventario.findFirst.mockResolvedValue({ id: 77, existencia: 5 });
    mockTx.inventario.updateMany.mockResolvedValue({ count: 1 });
    mockTx.prescripcion.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.marcarDispensada(1)).rejects.toMatchObject({ status: 409, code: 'ya_dispensada' });
  });

  it('dispensa correctamente cuando hay stock y gana ambas transiciones atómicas', async () => {
    prisma.prescripcion.findUnique
      .mockResolvedValueOnce(prescripcionBase())
      .mockResolvedValueOnce(prescripcionBase({ estado: 'dispensada' }));
    mockTx.inventario.findFirst.mockResolvedValue({ id: 77, existencia: 5 });
    mockTx.inventario.updateMany.mockResolvedValue({ count: 1 });
    mockTx.prescripcion.updateMany.mockResolvedValue({ count: 1 });
    const resultado = await service.marcarDispensada(1);
    expect(mockTx.inventario.updateMany).toHaveBeenCalledWith({
      where: { id: 77, existencia: { gte: 1 } },
      data: { existencia: { decrement: 1 } },
    });
    expect(resultado.prs_estado).toBe('dispensada');
  });

  it('ignora ítems sin medicamento catalogado (no se puede validar stock de algo no catalogado)', async () => {
    prisma.prescripcion.findUnique
      .mockResolvedValueOnce(prescripcionBase({ items: [{ id: 1, medicamentoId: null, medicamentoNombre: 'Genérico' }] }))
      .mockResolvedValueOnce(prescripcionBase({ estado: 'dispensada', items: [{ id: 1, medicamentoId: null, medicamentoNombre: 'Genérico' }] }));
    mockTx.prescripcion.updateMany.mockResolvedValue({ count: 1 });
    const resultado = await service.marcarDispensada(1);
    expect(mockTx.inventario.findFirst).not.toHaveBeenCalled();
    expect(resultado.prs_estado).toBe('dispensada');
  });
});

describe('prescripciones.service — emitir y listar vinculados a consulta', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    hl7Service.generarRdeO11Prescripcion.mockResolvedValue();
    prisma.$transaction.mockImplementation((arg) => (typeof arg === 'function' ? arg(mockTx) : Promise.all(arg)));
  });

  it('emite prescripción vinculada a reservaId/notaConsultaId con cantidadTotal e indicaciones', async () => {
    mockTx.prescripcion.findFirst.mockResolvedValue({ id: 9 });
    mockTx.prescripcion.create.mockResolvedValue({
      id: 10,
      codigo: 'RX-2026-00010',
      pacienteId: 113,
      reservaId: 34,
      notaConsultaId: 26,
      pacienteNombre: 'LUIS ALBERTO QA QUISPE PRUEBA',
      medicoNombre: 'Administrador',
      diagnosticoId: 17,
      fecha: new Date('2026-12-14T00:00:00.000Z'),
      estado: 'emitida',
      items: [{
        medicamentoId: 1,
        medicamentoNombre: 'Paracetamol 500mg',
        dosis: '1 comprimido',
        frecuencia: 'Cada 8 horas',
        duracion: '5 días',
        via: 'oral',
        cantidadTotal: '15 comprimidos',
        indicaciones: 'Tomar después de alimentos',
      }],
    });

    const res = await service.emitir({
      prs_paciente_id: 113,
      prs_reserva_id: 34,
      prs_nota_consulta_id: 26,
      prs_paciente_nombre: 'LUIS ALBERTO QA QUISPE PRUEBA',
      prs_medico_nombre: 'Administrador',
      prs_diagnostico_id: 17,
      prs_fecha: '2026-12-14',
      prs_items: [{
        itp_medicamento_id: 1,
        itp_medicamento_nombre: 'Paracetamol 500mg',
        itp_dosis: '1 comprimido',
        itp_frecuencia: 'Cada 8 horas',
        itp_duracion: '5 días',
        itp_via: 'oral',
        itp_cantidad_total: '15 comprimidos',
        itp_indicaciones: 'Tomar después de alimentos',
      }],
    });

    expect(mockTx.prescripcion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        reservaId: 34,
        notaConsultaId: 26,
        items: {
          create: [expect.objectContaining({
            cantidadTotal: '15 comprimidos',
            indicaciones: 'Tomar después de alimentos',
          })],
        },
      }),
    }));
    expect(res.prs_reserva_id).toBe(34);
    expect(res.prs_nota_consulta_id).toBe(26);
    expect(res.prs_items[0].itp_cantidad_total).toBe('15 comprimidos');
    expect(res.prs_items[0].itp_indicaciones).toBe('Tomar después de alimentos');
  });

  it('listar({ reservaIds }) filtra por lote de reservas válidas', async () => {
    prisma.prescripcion.findMany.mockResolvedValue([]);
    await service.listar({ reservaIds: '34, 36, xyz' });
    expect(prisma.prescripcion.findMany).toHaveBeenCalledWith({
      where: { reservaId: { in: [34, 36] } },
      include: { items: true },
      orderBy: { id: 'desc' },
    });
  });
});
