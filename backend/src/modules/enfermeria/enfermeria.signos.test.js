jest.mock('../../config/prisma-client', () => ({
  persona: { findMany: jest.fn(), findUnique: jest.fn() },
  notaConsulta: { create: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./enfermeria.service');

it('encuentra al paciente por nombres y apellidos y permite una primera toma sin consulta previa', async () => {
  prisma.persona.findMany.mockResolvedValue([{ id: 8, nombres: 'ANA', primerApellido: 'PRUEBA' }]);
  const [paciente] = await service.pacientes('ANA PRUEBA');
  const { AND } = prisma.persona.findMany.mock.calls[0][0].where;
  expect(AND[0].OR).toContainEqual({ nombres: { contains: 'ANA', mode: 'insensitive' } });
  expect(AND[1].OR).toContainEqual({ primerApellido: { contains: 'PRUEBA', mode: 'insensitive' } });
  prisma.persona.findUnique.mockResolvedValue(paciente);
  prisma.notaConsulta.create.mockImplementation(({ data }) => Promise.resolve(data));
  const toma = await service.crearSignosVitales({ personaId: paciente.id, temperatura: 36.5 }, 7);
  expect(toma).toMatchObject({ pacienteId: 8, registradoPor: 7, temperatura: 36.5 });
});
