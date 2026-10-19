jest.mock('../../config/prisma-client', () => ({
  fichaGinecologica: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
  fichaObstetrica: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
  fichaPediatrica: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
  fichaOftalmologica: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./fichas.service');

const base = { ci: '7123456', paciente: 'Mamani, Juan' };
const datosCreados = ({ data }) => Promise.resolve({ id: 1, ...data });

describe('fichas — validación común', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    Object.values(prisma).forEach(m => m.create.mockImplementation(datosCreados));
  });

  it('exige documento y nombre del paciente', async () => {
    await expect(service.crear('pediatrica', { paciente: 'X' }))
      .rejects.toMatchObject({ status: 400, code: 'ci_requerido' });
    await expect(service.crear('pediatrica', { ci: '1' }))
      .rejects.toMatchObject({ status: 400, code: 'paciente_requerido' });
  });

  it('rechaza un tipo de ficha que no existe', async () => {
    await expect(service.crear('cardiologica', base))
      .rejects.toMatchObject({ status: 404, code: 'tipo_ficha_desconocido' });
  });

  it('descarta los campos que no están en la whitelist', async () => {
    const r = await service.crear('pediatrica', { ...base, lactancia: 'materna', jeje: 'inyectado' });
    expect(r.lactancia).toBe('materna');
    expect(r.jeje).toBeUndefined();
  });

  it('listar exige un filtro: no devuelve el padrón entero', async () => {
    await expect(service.listar('pediatrica', {}))
      .rejects.toMatchObject({ status: 400, code: 'filtro_requerido' });
  });

  it('ante un doble submit devuelve la ficha existente en vez de duplicar', async () => {
    prisma.fichaPediatrica.findUnique.mockResolvedValue({ id: 9, lactancia: 'materna' });
    const r = await service.crear('pediatrica', { ...base, notaConsultaId: 5, lactancia: 'otra' });
    expect(r.id).toBe(9);
    expect(r.lactancia).toBe('materna');
    expect(prisma.fichaPediatrica.create).not.toHaveBeenCalled();
  });
});

describe('fichas — obstetricia', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.fichaObstetrica.create.mockImplementation(datosCreados);
  });

  it('el servidor recalcula la edad gestacional y pisa lo que mandó el cliente', async () => {
    const r = await service.crear('obstetrica', {
      ...base, fum: '2026-01-01', edadGestacionalSemanas: 99, fpp: '2030-01-01',
    });
    expect(r.edadGestacionalSemanas).not.toBe(99);
    expect(r.fpp).toBe('2026-10-08');
  });

  it('sin FUM no inventa edad gestacional', async () => {
    const r = await service.crear('obstetrica', { ...base, edadGestacionalSemanas: 20 });
    expect(r.edadGestacionalSemanas).toBeNull();
    expect(r.fpp).toBeNull();
  });
});

describe('fichas — oftalmología', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.fichaOftalmologica.create.mockImplementation(datosCreados);
  });

  it('valida la lateralidad del diagnóstico', async () => {
    await expect(service.crear('oftalmologica', { ...base, diagnosticoLateralidad: 'ambos' }))
      .rejects.toMatchObject({ status: 400, code: 'lateralidad_invalida' });
    const r = await service.crear('oftalmologica', { ...base, diagnosticoLateralidad: 'bilateral' });
    expect(r.diagnosticoLateralidad).toBe('bilateral');
  });

  it('recorta el examen ocular a los segmentos conocidos', async () => {
    const r = await service.crear('oftalmologica', {
      ...base, examenOd: { cornea: 'transparente', inventado: 'basura', retina: '' },
    });
    expect(r.examenOd).toEqual({ cornea: 'transparente' });
  });

  it('rechaza un examen ocular que no sea objeto', async () => {
    await expect(service.crear('oftalmologica', { ...base, examenOd: 'texto' }))
      .rejects.toMatchObject({ status: 400, code: 'examen_ocular_invalido' });
    await expect(service.crear('oftalmologica', { ...base, examenOi: ['a'] }))
      .rejects.toMatchObject({ status: 400, code: 'examen_ocular_invalido' });
  });
});
