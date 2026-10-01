const mockTx = {
  quirofano: { updateMany: jest.fn() },
  cirugia: { updateMany: jest.fn(), findUnique: jest.fn() },
};

jest.mock('../../config/prisma-client', () => ({
  quirofano: { findFirst: jest.fn(), update: jest.fn() },
  cirugia: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
  pacientePostop: { create: jest.fn() },
  checklistPreop: { findUnique: jest.fn(), update: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./quirurgico.service');

const cirugiaBase = () => ({
  id: 1, paciente: 'Juan', ci: '123', quirofano: 'Quirófano 1', cirujano: 'Dr. X',
  procedimiento: 'Apendicectomía', diagnostico: 'Apendicitis', fecha: new Date('2026-01-01'),
  hora: '08:00', tipo: 'programada', estado: 'programada', eliminado: false,
});

describe('quirurgico.service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.$transaction.mockImplementation((arg) => {
      if (typeof arg === 'function') return arg(mockTx);
      return Promise.all(arg);
    });
  });

  describe('iniciarCirugia — condición de carrera del quirófano', () => {
    it('rechaza si la cirugía no existe', async () => {
      prisma.cirugia.findUnique.mockResolvedValue(null);
      await expect(service.iniciarCirugia(1)).rejects.toMatchObject({ status: 404, code: 'cirugia_no_encontrada' });
    });

    it('rechaza si la cirugía no está programada', async () => {
      prisma.cirugia.findUnique.mockResolvedValue({ ...cirugiaBase(), estado: 'en_proceso' });
      await expect(service.iniciarCirugia(1)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    });

    it('rechaza con 409 si dos "iniciar" concurrentes chocan por el mismo quirófano (updateMany count 0)', async () => {
      prisma.cirugia.findUnique.mockResolvedValue(cirugiaBase());
      prisma.quirofano.findFirst.mockResolvedValue({ id: 9, nombre: 'Quirófano 1', estado: 'disponible' });
      mockTx.quirofano.updateMany.mockResolvedValue({ count: 0 }); // otra cirugía ya lo reservó
      await expect(service.iniciarCirugia(1)).rejects.toMatchObject({ status: 409, code: 'quirofano_ocupado' });
      expect(mockTx.cirugia.updateMany).not.toHaveBeenCalled();
    });

    it('rechaza con 409 si la propia cirugía ya no está programada al momento del update atómico', async () => {
      prisma.cirugia.findUnique.mockResolvedValue(cirugiaBase());
      prisma.quirofano.findFirst.mockResolvedValue({ id: 9, nombre: 'Quirófano 1', estado: 'disponible' });
      mockTx.quirofano.updateMany.mockResolvedValue({ count: 1 });
      mockTx.cirugia.updateMany.mockResolvedValue({ count: 0 });
      await expect(service.iniciarCirugia(1)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    });

    it('inicia la cirugía cuando ambas reservas atómicas tienen éxito', async () => {
      prisma.cirugia.findUnique.mockResolvedValue(cirugiaBase());
      prisma.quirofano.findFirst.mockResolvedValue({ id: 9, nombre: 'Quirófano 1', estado: 'disponible' });
      mockTx.quirofano.updateMany.mockResolvedValue({ count: 1 });
      mockTx.cirugia.updateMany.mockResolvedValue({ count: 1 });
      mockTx.cirugia.findUnique.mockResolvedValue({ ...cirugiaBase(), estado: 'en_proceso' });
      const resultado = await service.iniciarCirugia(1);
      expect(resultado.estado).toBe('en_proceso');
    });
  });

  describe('crearCirugia — validación y conflicto de agenda', () => {
    const datos = {
      paciente: 'Juan', ci: '123', quirofano: 'Quirófano 1', cirujano: 'Dr. X',
      procedimiento: 'Apendicectomía', diagnostico: 'Apendicitis', fecha: '2026-01-01', hora: '08:00',
    };

    it('rechaza datos incompletos con 400 antes de tocar la base de datos', async () => {
      await expect(service.crearCirugia({ ...datos, paciente: '' })).rejects.toMatchObject({ status: 400, code: 'paciente_requerido' });
      expect(prisma.cirugia.findFirst).not.toHaveBeenCalled();
    });

    it('rechaza con 409 si ya hay una cirugía programada en el mismo quirófano/fecha/hora', async () => {
      prisma.cirugia.findFirst.mockResolvedValue(cirugiaBase());
      await expect(service.crearCirugia(datos)).rejects.toMatchObject({ status: 409, code: 'conflicto_agenda' });
      expect(prisma.cirugia.create).not.toHaveBeenCalled();
    });

    it('crea la cirugía cuando no hay conflicto', async () => {
      prisma.cirugia.findFirst.mockResolvedValue(null);
      prisma.cirugia.create.mockResolvedValue(cirugiaBase());
      const resultado = await service.crearCirugia(datos);
      expect(prisma.cirugia.create).toHaveBeenCalled();
      expect(resultado.estado).toBe('programada');
    });
  });

  describe('darAltaPostoperatorio / actualizarItemPreop — guardas de estado', () => {
    it('actualizarItemPreop rechaza un índice fuera de rango', async () => {
      prisma.checklistPreop.findUnique.mockResolvedValue({ id: 1, items: [{ nombre: 'x', completado: false }] });
      await expect(service.actualizarItemPreop(1, 5, true)).rejects.toMatchObject({ status: 400, code: 'item_invalido' });
    });
  });
});
