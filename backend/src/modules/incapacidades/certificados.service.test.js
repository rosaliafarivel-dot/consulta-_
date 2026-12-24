jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  medico: { findUnique: jest.fn() },
  tipoContingencia: { findUnique: jest.fn() },
  certificadoIncapacidad: { findMany: jest.fn() },
  establecimiento: { findMany: jest.fn() },
  diagnostico: { findUnique: jest.fn(), findMany: jest.fn() },
  $transaction: jest.fn(),
}));

const db = require('../../config/prisma-client');
const { buscarOpciones, crear, listar } = require('./incapacidades.service');
const solicitud = { usuario: { rolCodigo: 'medico' } };
const datos = { personaId: 1, medicoId: 2, tipoContingenciaId: 3, fechaInicio: '2028-02-28', fechaFin: '2028-03-01' };

beforeEach(() => {
  db.persona.findUnique.mockResolvedValue({ afiliaciones: [], relacionComoBeneficiario: [] });
  db.medico.findUnique.mockResolvedValue({ id: 2 });
  db.tipoContingencia.findUnique.mockResolvedValue({ activo: true, codigo: 'MATERNIDAD' });
  db.$transaction.mockImplementation(fn => fn({
    certificadoIncapacidad: { create: async ({ data }) => ({ ...data, id: 1, estado: 'BORRADOR' }) },
    transicionIncapacidad: { create: async () => ({}) },
  }));
});

test.each([['PRIMERA','PRENATAL'], ['CONTINUA','POSNATAL']])('guarda %s y %s contando ambos extremos', async (tipoBaja, etapaMaternidad) => {
  await expect(crear({ ...datos, tipoBaja, etapaMaternidad }, solicitud)).resolves.toMatchObject({ tipoBaja, etapaMaternidad, cantidadDias: 3 });
});

test('maternidad requiere etapa y todas las contingencias requieren tipo de baja', async () => {
  await expect(crear(datos, solicitud)).rejects.toMatchObject({ code: 'tipo_invalido' });
  await expect(crear({ ...datos, tipoBaja:'PRIMERA' }, solicitud)).rejects.toMatchObject({ code: 'etapa_invalida' });
});

test('al cambiar a enfermedad descarta la etapa y cuenta un día para fechas iguales', async () => {
  db.tipoContingencia.findUnique.mockResolvedValue({ activo: true, codigo: 'ENFERMEDAD_COMUN' });
  await expect(crear({ ...datos, fechaFin:datos.fechaInicio, tipoBaja:'CONTINUA', etapaMaternidad:'POSNATAL' }, solicitud))
    .resolves.toMatchObject({ etapaMaternidad:null, cantidadDias:1 });
});

test('admite riesgo extraordinario sin etapa de maternidad y rechaza contingencias fuera del certificado', async () => {
  db.tipoContingencia.findUnique.mockResolvedValue({ activo: true, codigo: 'RIESGO_EXTRAORDINARIO' });
  await expect(crear({ ...datos, tipoBaja:'PRIMERA', etapaMaternidad:'PRENATAL' }, solicitud))
    .resolves.toMatchObject({ etapaMaternidad: null, estado: 'BORRADOR' });
  db.tipoContingencia.findUnique.mockResolvedValue({ activo: true, codigo: 'OTRA' });
  await expect(crear({ ...datos, tipoBaja:'PRIMERA' }, solicitud)).rejects.toMatchObject({ code: 'datos_invalidos' });
});

test('el diagnóstico sale del CIE-10 si se eligió un código y, si no, conserva el texto escrito', async () => {
  const base = { ...datos, tipoBaja: 'PRIMERA', etapaMaternidad: 'PRENATAL' };
  db.diagnostico.findUnique.mockResolvedValue({ id: 9, codigoCie10: 'J06', nombre: 'Infección aguda', activo: true });
  const guardado = jest.fn(async ({ data }) => ({ ...data, id: 1, estado: 'BORRADOR' }));
  db.$transaction.mockImplementation(fn => fn({ certificadoIncapacidad: { create: guardado }, transicionIncapacidad: { create: async () => ({}) } }));
  await crear({ ...base, diagnosticoId: 9, diagnosticoTexto: 'inf' }, solicitud);
  await crear({ ...base, diagnosticoTexto: ' Fiebre ' }, solicitud);
  expect(guardado.mock.calls.map(([{ data }]) => [data.diagnosticoId, data.diagnosticoTexto]))
    .toEqual([[9, 'J06 · Infección aguda'], [null, 'Fiebre']]);
  db.diagnostico.findUnique.mockResolvedValue(null);
  await expect(crear({ ...base, diagnosticoId: 99 }, solicitud)).rejects.toMatchObject({ code: 'diagnostico_invalido' });
});

test('busca en el CIE-10 por código o nombre sin importar tildes y no repite códigos', async () => {
  db.diagnostico.findMany.mockResolvedValue([{ id: 1, codigoCie10: 'I10', nombre: 'Hipertensión esencial' },
    { id: 3, codigoCie10: 'J06.9', nombre: 'Infección aguda' }, { id: 14, codigoCie10: 'J06.9', nombre: 'Infección repetida' }]);
  const ids = async q => (await buscarOpciones('diagnostico', q)).map(d => d.id);
  expect(await ids('HIPERTENSION')).toEqual([1]);
  expect(await ids('j069')).toEqual([3]);
  expect(await ids('aguda infección')).toEqual([3]);
  expect(await ids('zzz')).toEqual([]);
});

test('la lista indica la regional propietaria de cada certificado', async () => {
  db.certificadoIncapacidad.findMany.mockResolvedValue([{ id: 1, estado: 'BORRADOR', sedeId: 17 }, { id: 2, estado: 'BORRADOR', sedeId: null }]);
  db.establecimiento.findMany.mockResolvedValue([{ id: 17, nombre: 'Regional La Paz' }]);
  expect((await listar()).map(c => c.regional)).toEqual(['Regional La Paz', null]);
});
