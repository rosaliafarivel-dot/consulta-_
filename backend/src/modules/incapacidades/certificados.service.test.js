jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  medico: { findUnique: jest.fn() },
  tipoContingencia: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));

const db = require('../../config/prisma-client');
const { crear } = require('./incapacidades.service');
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
