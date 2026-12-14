jest.mock('../../config/prisma-client', () => ({
  notaConsulta: { create: jest.fn(), findMany: jest.fn() },
  reserva: { updateMany: jest.fn() },
  $transaction: jest.fn(),
}));

jest.mock('../consulta-externa/afiliado-consulta.helper', () => ({
  validarAfiliadoParaConsulta: jest.fn().mockResolvedValue({ id: 10, nombreCompleto: 'Paciente Prueba' }),
}));

const prisma = require('../../config/prisma-client');
const { validarAfiliadoParaConsulta } = require('../consulta-externa/afiliado-consulta.helper');
const notasConsultaService = require('./notas-consulta.service');

describe('NotasConsultaService — Signos Vitales, Rangos Lógicos y Vínculo a Cita', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  test('rechaza presión arterial invertida/fuera de rango o signos vitales fuera de rango lógico', async () => {
    await expect(
      notasConsultaService.crear({ pacienteId: 10, presionArterial: '80/120' })
    ).rejects.toMatchObject({ status: 400, code: 'presion_fuera_de_rango' });

    await expect(
      notasConsultaService.crear({ pacienteId: 10, temperatura: 52 })
    ).rejects.toMatchObject({ status: 400, code: 'rango_vital_invalido' });

    await expect(
      notasConsultaService.crear({ pacienteId: 10, saturacion: 105 })
    ).rejects.toMatchObject({ status: 400, code: 'rango_vital_invalido' });
  });

  test('registra signos vitales con observaciones, calcula IMC y vincula/actualiza la reserva a atendida', async () => {
    const notaCreate = jest.fn().mockResolvedValue({
      id: 91,
      pacienteId: 10,
      reservaId: 305,
      fecha: new Date('2026-12-14T16:30:00.000Z'),
      peso: 70,
      talla: 170,
      perimetroCefalico: null,
      temperatura: 36.6,
      presionArterial: '120/80',
      saturacion: 98,
      frecuenciaCardiaca: 74,
      frecuenciaRespiratoria: 16,
      observaciones: 'Paciente estable en reposo',
    });
    const reservaUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementationOnce(async (fn) => fn({
      notaConsulta: { create: notaCreate },
      reserva: { updateMany: reservaUpdateMany },
    }));

    const creada = await notasConsultaService.crear({
      pacienteId: 10,
      reservaId: 305,
      peso: 70,
      talla: 170,
      temperatura: 36.6,
      presionArterial: '120/80',
      saturacion: 98,
      frecuenciaCardiaca: 74,
      frecuenciaRespiratoria: 16,
      observaciones: '  Paciente estable en reposo  ',
    });

    expect(validarAfiliadoParaConsulta).toHaveBeenCalledWith(10);
    expect(creada.imc).toBe(24.2);
    expect(creada.observaciones).toBe('Paciente estable en reposo');
    expect(creada.reservaId).toBe(305);
    expect(reservaUpdateMany).toHaveBeenCalledWith({
      where: { id: 305, estado: { in: ['pendiente', 'confirmada'] } },
      data: { estado: 'atendida' },
    });
  });

  test('listar({ reservaIds }) consulta por lote de reservas válidas', async () => {
    prisma.notaConsulta.findMany.mockResolvedValueOnce([]);
    await notasConsultaService.listar({ reservaIds: '12, 15, abc' });
    expect(prisma.notaConsulta.findMany).toHaveBeenCalledWith({
      where: { reservaId: { in: [12, 15] } },
      orderBy: { id: 'asc' },
    });
  });
});
