jest.mock('../../config/prisma-client', () => ({
  certificadoIncapacidad: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn() },
  reingresoLaboral: { create: jest.fn(), findUnique: jest.fn() },
  usuario: { findUnique: jest.fn() },
}));
jest.mock('../../middleware/sede-afiliacion', () => ({ sedeDeSolicitud: jest.fn(() => 7) }));

const prisma = require('../../config/prisma-client');
const { registrar, listar } = require('./reingresos.service');

const req = { usuario: { id: 17 } };
const fechaInicio = new Date('2026-12-01');
const fechaReingreso = new Date('2026-12-03');
const datos = { fechaReingreso: '2026-12-03', observacion: '  Retorno al turno habitual.  ' };
const previo = {
  id: 1, fechaReingreso, observacion: 'Retorno al turno habitual.',
  usuario: 'recepcion', registradoEn: fechaReingreso,
};

beforeEach(() => {
  jest.clearAllMocks();
  prisma.certificadoIncapacidad.findUnique.mockResolvedValue({ fechaInicio, reingresoLaboral: null });
  prisma.certificadoIncapacidad.count.mockResolvedValue(0);
  prisma.certificadoIncapacidad.findMany.mockResolvedValue([]);
  prisma.reingresoLaboral.create.mockResolvedValue(previo);
  prisma.usuario.findUnique.mockResolvedValue({ usuario: 'recepcion' });
});

it('vincula el reingreso con un certificado de la misma sede y audita a quien lo registró', async () => {
  await expect(registrar('2', datos, req)).resolves.toEqual({ registro: previo, creado: true });
  expect(prisma.certificadoIncapacidad.findUnique).toHaveBeenCalledWith(expect.objectContaining({
    where: { id: 2, sedeId: 7 },
  }));
  expect(prisma.reingresoLaboral.create).toHaveBeenCalledWith(expect.objectContaining({
    data: {
      certificadoId: 2, sedeId: 7, fechaReingreso, observacion: previo.observacion,
      usuarioId: 17, usuario: 'recepcion',
    },
  }));
});

it('rechaza un certificado ausente o de otra sede', async () => {
  prisma.certificadoIncapacidad.findUnique.mockResolvedValueOnce(null);
  await expect(registrar('2', datos, req)).rejects.toMatchObject({ status: 404, code: 'incapacidad_no_encontrada' });
  expect(prisma.reingresoLaboral.create).not.toHaveBeenCalled();
});

it.each(['2026-11-30', '2026-02-31', '2026-12-03T00:00:00Z'])('rechaza la fecha inválida %s', async fecha => {
  await expect(registrar('2', { fechaReingreso: fecha }, req)).rejects.toMatchObject({
    status: 400, code: 'fecha_reingreso_invalida',
  });
  expect(prisma.reingresoLaboral.create).not.toHaveBeenCalled();
});

it('devuelve la fila existente al reintentar los mismos datos', async () => {
  prisma.certificadoIncapacidad.findUnique.mockResolvedValueOnce({ fechaInicio, reingresoLaboral: previo });
  await expect(registrar('2', datos, req)).resolves.toEqual({ registro: previo, creado: false });
  expect(prisma.reingresoLaboral.create).not.toHaveBeenCalled();
});

it('rechaza cambiar una fecha ya registrada', async () => {
  prisma.certificadoIncapacidad.findUnique.mockResolvedValueOnce({ fechaInicio, reingresoLaboral: previo });
  await expect(registrar('2', { ...datos, fechaReingreso: '2026-12-04' }, req)).rejects.toMatchObject({
    status: 409, code: 'reingreso_ya_registrado',
  });
  expect(prisma.reingresoLaboral.create).not.toHaveBeenCalled();
});

it('resuelve una solicitud idéntica concurrente sin generar otro registro', async () => {
  prisma.reingresoLaboral.create.mockRejectedValueOnce({ code: 'P2002' });
  prisma.reingresoLaboral.findUnique.mockResolvedValueOnce(previo);
  await expect(registrar('2', datos, req)).resolves.toEqual({ registro: previo, creado: false });
  expect(prisma.reingresoLaboral.findUnique).toHaveBeenCalledWith(expect.objectContaining({
    where: { certificadoId: 2, sedeId: 7 },
  }));
});

it('pagina los certificados y permite mostrar solo reingresos registrados', async () => {
  await listar({ q: 'QUIROGA, ANA', page: 2, limit: 10, registrados: 'true' });
  const consulta = prisma.certificadoIncapacidad.findMany.mock.calls[0][0];
  expect(consulta).toMatchObject({ where: { reingresoLaboral: { isNot: null } }, skip: 10, take: 10 });
  expect(JSON.stringify(consulta.where)).toContain('QUIROGA');
  expect(JSON.stringify(consulta.where)).toContain('ANA');
  expect(consulta.select).not.toHaveProperty('diagnostico');
});
