jest.mock('../../config/prisma-client', () => ({
  triaje: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
  pacienteObservacion: { findUnique: jest.fn(), update: jest.fn(), create: jest.fn() },
  $transaction: jest.fn(),
}));
jest.mock('../hl7/hl7.service', () => ({
  generarAdtA04Emergencia: jest.fn(() => Promise.resolve()),
}));

const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const service = require('./emergencias.service');

describe('emergencias.service', () => {
  beforeEach(() => jest.clearAllMocks());

  describe('iniciarAtencion', () => {
    it('rechaza un triaje inexistente con 404', async () => {
      prisma.triaje.findUnique.mockResolvedValue(null);
      await expect(service.iniciarAtencion(99)).rejects.toMatchObject({ status: 404, code: 'triaje_no_encontrado' });
    });

    it('rechaza con 409 si el triaje no está en espera', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'observacion' });
      await expect(service.iniciarAtencion(1)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
      expect(prisma.triaje.update).not.toHaveBeenCalled();
    });

    it('transiciona espera -> en_atencion', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'espera' });
      prisma.triaje.update.mockResolvedValue({ id: 1, estado: 'en_atencion' });
      const resultado = await service.iniciarAtencion(1);
      expect(prisma.triaje.update).toHaveBeenCalledWith({ where: { id: 1 }, data: { estado: 'en_atencion' } });
      expect(resultado.estado).toBe('en_atencion');
    });
  });

  describe('registrarAtencion', () => {
    const datosValidos = { motivo: 'Dolor', procedimientos: null, diagnosticoId: null, estadoEgreso: 'alta', observaciones: null };

    it('rechaza un estadoEgreso fuera de la whitelist con 400', async () => {
      await expect(service.registrarAtencion(1, { ...datosValidos, estadoEgreso: 'inventado' }))
        .rejects.toMatchObject({ status: 400, code: 'estado_invalido' });
      expect(prisma.triaje.findUnique).not.toHaveBeenCalled();
    });

    it('rechaza si el triaje no está en_atencion (el bug que dejaba la pantalla muerta)', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'espera' });
      await expect(service.registrarAtencion(1, datosValidos)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    });

    it('cierra el ciclo como alta cuando estadoEgreso es alta', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'en_atencion', motivo: 'x' });
      prisma.triaje.update.mockImplementation((args) => Promise.resolve({ id: 1, ...args.data }));
      const resultado = await service.registrarAtencion(1, datosValidos);
      expect(resultado.estado).toBe('alta');
    });

    it('deja el triaje como derivado para cualquier destino distinto de alta', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'en_atencion', motivo: 'x' });
      prisma.triaje.update.mockImplementation((args) => Promise.resolve({ id: 1, ...args.data }));
      const resultado = await service.registrarAtencion(1, { ...datosValidos, estadoEgreso: 'internacion' });
      expect(resultado.estado).toBe('derivado');
    });
  });

  describe('moverAObservacion', () => {
    it('rechaza un triaje inexistente con 404', async () => {
      prisma.triaje.findUnique.mockResolvedValue(null);
      await expect(service.moverAObservacion(1, {})).rejects.toMatchObject({ status: 404 });
    });

    it('rechaza si el triaje ya está observacion/derivado/alta', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'alta' });
      await expect(service.moverAObservacion(1, {})).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    });

    it('crea la observación y cierra el triaje dentro de una sola transacción', async () => {
      prisma.triaje.findUnique.mockResolvedValue({ id: 1, estado: 'espera', nombre: 'Juan', ci: '123', motivo: 'dolor' });
      prisma.$transaction.mockImplementation((ops) => Promise.all(ops));
      prisma.triaje.update.mockResolvedValue({});
      prisma.pacienteObservacion.create.mockResolvedValue({ id: 5, estado: 'estable', historial: [] });
      const resultado = await service.moverAObservacion(1, { cama: 'C-1', medico: 'Dr. X' });
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(resultado.id).toBe(5);
    });
  });
});
