jest.mock('../../config/prisma-client', () => ({ $transaction: jest.fn() }));
jest.mock('./personas.service', () => ({
  validarRegistro: jest.fn(), crear: jest.fn(), actualizar: jest.fn(), obtenerPaciente: jest.fn(), esColisionMatricula: jest.fn(),
}));
jest.mock('../afiliaciones/afiliaciones.service', () => ({
  vigenteDe: jest.fn(), crear: jest.fn(), actualizar: jest.fn(),
}));
jest.mock('../relaciones-familiares/relaciones-familiares.service', () => ({ crear: jest.fn() }));

const prisma = require('../../config/prisma-client');
const personas = require('./personas.service');
const afiliaciones = require('../afiliaciones/afiliaciones.service');
const relaciones = require('../relaciones-familiares/relaciones-familiares.service');
const { guardar } = require('./grupo-familiar.service');

const db = {};
const req = {};
const grupo = {
  persona: { nombres: 'ANA' },
  afiliacion: { condicion: 'TRANSFERENCIA' },
  beneficiarios: [
    { persona: { nombres: 'LUISA' }, discapacidad: true, resolucionProcedencia: '001', parentesco: 'HIJO', fechaInicio: '2026-12-02' },
    { personaId: 3, parentesco: 'CONYUGE', fechaInicio: '2026-12-02' },
  ],
};

beforeEach(() => {
  jest.resetAllMocks();
  prisma.$transaction.mockImplementation(async operacion => operacion(db));
  personas.crear.mockResolvedValueOnce({ id: 1 }).mockResolvedValueOnce({ id: 2 });
  personas.obtenerPaciente.mockResolvedValue({ id: 1, rol: 'TITULAR' });
  afiliaciones.crear.mockResolvedValue({ id: 10 });
});

it('guarda titular, afiliación, beneficiario nuevo y vínculo existente en la misma transacción', async () => {
  await expect(guardar(grupo, req)).resolves.toEqual({ id: 1, rol: 'TITULAR' });
  expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  expect(personas.crear).toHaveBeenNthCalledWith(1, grupo.persona, req, db);
  expect(afiliaciones.crear).toHaveBeenCalledWith({ ...grupo.afiliacion, personaId: 1 }, req, db);
  expect(personas.crear).toHaveBeenNthCalledWith(2, grupo.beneficiarios[0].persona, req, db);
  expect(relaciones.crear.mock.calls).toEqual([
    [{ titularPersonaId: 1, beneficiarioPersonaId: 2, discapacidad: true, resolucionProcedencia: '001', parentesco: 'HIJO', fechaInicio: '2026-12-02' }, req, db],
    [{ titularPersonaId: 1, beneficiarioPersonaId: 3, parentesco: 'CONYUGE', fechaInicio: '2026-12-02' }, req, db],
  ]);
});

it('propaga el conflicto de un vínculo y aborta la operación antes de devolver el titular', async () => {
  const error = { code: 'relacion_duplicada', status: 409 };
  relaciones.crear.mockRejectedValueOnce(error);
  await expect(guardar(grupo, req)).rejects.toBe(error);
  expect(relaciones.crear).toHaveBeenCalledTimes(1);
  expect(personas.obtenerPaciente).not.toHaveBeenCalled();
});

it('reintenta el grupo completo ante un conflicto de serialización', async () => {
  prisma.$transaction.mockRejectedValueOnce({ code: 'P2034' });
  await expect(guardar(grupo, req)).resolves.toMatchObject({ id: 1 });
  expect(prisma.$transaction).toHaveBeenCalledTimes(2);
});

it('detecta un cambio de afiliación mientras se editaba el titular', async () => {
  personas.actualizar.mockResolvedValue({ id: 1 });
  afiliaciones.vigenteDe.mockResolvedValue({ id: 11 });
  await expect(guardar({ titularId: 1, persona: {}, correccion: { id: 10, datos: {} } }, req))
    .rejects.toMatchObject({ status: 409, code: 'afiliacion_cambio' });
  expect(afiliaciones.actualizar).not.toHaveBeenCalled();
});
