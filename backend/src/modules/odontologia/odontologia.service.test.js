jest.mock('../../config/prisma-client', () => ({
  consultaOdontologica: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./odontologia.service');

const base = {
  ci: '7123456', paciente: 'Mamani Quispe, Juan Carlos',
  motivo: 'Control', diagnostico: 'Caries oclusal',
};

const creada = (data) => ({
  id: 1, ...data, fecha: new Date('2026-09-22'), odontologo: null,
  procedimientosRealizados: null, estado: 'atendida',
});

describe('odontologia.service.crearConsulta', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.consultaOdontologica.create.mockImplementation(({ data }) => Promise.resolve(creada(data)));
  });

  it('guarda el odontograma recibido en vez de descartarlo', async () => {
    const r = await service.crearConsulta({
      ...base,
      odontograma: [{ pieza: 3, estado: 'caries' }, { pieza: 14, estado: 'obturado' }],
    });
    expect(r.cod_odontograma).toEqual([
      { pieza: 3, estado: 'caries' },
      { pieza: 14, estado: 'obturado' },
    ]);
  });

  it('sin odontograma arranca vacío', async () => {
    const r = await service.crearConsulta(base);
    expect(r.cod_odontograma).toEqual([]);
  });

  it('ordena por pieza y deja una sola entrada por pieza repetida', async () => {
    const r = await service.crearConsulta({
      ...base,
      odontograma: [{ pieza: 14, estado: 'sano' }, { pieza: 3, estado: 'caries' }, { pieza: 14, estado: 'ausente' }],
    });
    expect(r.cod_odontograma).toEqual([
      { pieza: 3, estado: 'caries' },
      { pieza: 14, estado: 'ausente' },
    ]);
  });

  it('rechaza piezas fuera del rango 1-32', async () => {
    await expect(service.crearConsulta({ ...base, odontograma: [{ pieza: 33, estado: 'sano' }] }))
      .rejects.toMatchObject({ status: 400, code: 'pieza_invalida' });
    await expect(service.crearConsulta({ ...base, odontograma: [{ pieza: 0, estado: 'sano' }] }))
      .rejects.toMatchObject({ status: 400, code: 'pieza_invalida' });
  });

  it('rechaza un estado de pieza que no está en el catálogo', async () => {
    await expect(service.crearConsulta({ ...base, odontograma: [{ pieza: 5, estado: 'picado' }] }))
      .rejects.toMatchObject({ status: 400, code: 'estado_pieza_invalido' });
  });

  it('rechaza un odontograma que no sea arreglo', async () => {
    await expect(service.crearConsulta({ ...base, odontograma: { pieza: 5 } }))
      .rejects.toMatchObject({ status: 400, code: 'odontograma_invalido' });
  });

  it('vincula la consulta con la reserva y la nota de la atención', async () => {
    const r = await service.crearConsulta({ ...base, reservaId: 21, notaConsultaId: 7 });
    expect(prisma.consultaOdontologica.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ reservaId: 21, notaConsultaId: 7 }),
    }));
    expect(r.cod_reserva_id).toBe(21);
    expect(r.cod_nota_consulta_id).toBe(7);
  });

  it('sin atención asociada los vínculos quedan nulos', async () => {
    const r = await service.crearConsulta(base);
    expect(r.cod_reserva_id).toBeNull();
    expect(r.cod_nota_consulta_id).toBeNull();
  });
});
