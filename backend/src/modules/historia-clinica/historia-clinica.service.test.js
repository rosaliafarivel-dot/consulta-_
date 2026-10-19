jest.mock('../../config/prisma-client', () => ({
  eventoTrazabilidad: { findMany: jest.fn() },
  consentimientoAcceso: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), findMany: jest.fn() },
  persona: { findUnique: jest.fn() },
}));

const listaDe = (nombre) => [{ id: 1, origen: nombre }];

jest.mock('../personas/personas.service', () => ({ obtenerPaciente: jest.fn() }));
jest.mock('../internacion/internacion.service', () => ({ listarPacientes: jest.fn() }));
jest.mock('../emergencias/emergencias.service', () => ({ listarTriaje: jest.fn(), listarObservacion: jest.fn() }));
jest.mock('../prescripciones/prescripciones.service', () => ({ listar: jest.fn() }));
jest.mock('../diagnosticos/diagnosticos.service', () => ({ listar: jest.fn() }));
jest.mock('../laboratorio/laboratorio.service', () => ({ listarResultados: jest.fn() }));
jest.mock('../imagenologia/imagenologia.service', () => ({ listarInformes: jest.fn() }));
jest.mock('../trabajo-social/trabajo-social.service', () => ({ listar: jest.fn() }));
jest.mock('../vacunacion/vacunacion.service', () => ({ listarAplicaciones: jest.fn() }));
jest.mock('../odontologia/odontologia.service', () => ({ listarConsultas: jest.fn() }));
jest.mock('../notas-consulta/notas-consulta.service', () => ({ listar: jest.fn() }));

const personas = require('../personas/personas.service');
const internacion = require('../internacion/internacion.service');
const emergencias = require('../emergencias/emergencias.service');
const prescripciones = require('../prescripciones/prescripciones.service');
const diagnosticos = require('../diagnosticos/diagnosticos.service');
const laboratorio = require('../laboratorio/laboratorio.service');
const imagenologia = require('../imagenologia/imagenologia.service');
const trabajoSocial = require('../trabajo-social/trabajo-social.service');
const vacunacion = require('../vacunacion/vacunacion.service');
const odontologia = require('../odontologia/odontologia.service');
const notasConsulta = require('../notas-consulta/notas-consulta.service');
const service = require('./historia-clinica.service');

const paciente = (extra = {}) => ({ id: 10, numeroDocumento: '3626966', nombreCompleto: 'Rada, Ruth', ...extra });

// Los servicios que filtran por CI devuelven datos de OTROS pacientes: si el
// agregador los llama con un CI vacío, esos datos terminan en la historia de
// quien no tiene documento. Eso es exactamente lo que no debe pasar.
const dominiosPorCi = () => {
  internacion.listarPacientes.mockResolvedValue(listaDe('internacion'));
  emergencias.listarObservacion.mockResolvedValue(listaDe('observacion'));
  emergencias.listarTriaje.mockResolvedValue(listaDe('triaje'));
  laboratorio.listarResultados.mockResolvedValue(listaDe('laboratorio'));
  imagenologia.listarInformes.mockResolvedValue(listaDe('imagen'));
  vacunacion.listarAplicaciones.mockResolvedValue(listaDe('vacunas'));
  odontologia.listarConsultas.mockResolvedValue(listaDe('odontologia'));
};

describe('obtenerResumenClinico — una persona sin documento no ve la historia ajena', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    dominiosPorCi();
    prescripciones.listar.mockResolvedValue([]);
    diagnosticos.listar.mockResolvedValue([]);
    trabajoSocial.listar.mockResolvedValue([]);
    notasConsulta.listar.mockResolvedValue([]);
  });

  it.each([null, '', '   '])('con numeroDocumento = %p devuelve las listas por CI vacías', async (doc) => {
    personas.obtenerPaciente.mockResolvedValue(paciente({ numeroDocumento: doc }));

    const r = await service.obtenerResumenClinico(10);

    expect(r.encuentros).toEqual([]);
    expect(r.resultados_laboratorio).toEqual([]);
    expect(r.informes_imagen).toEqual([]);
    expect(r.vacunas_aplicadas).toEqual([]);
    expect(r.consultas_odontologicas).toEqual([]);
    expect(r.internaciones_activas).toBe(0);
  });

  it('sin documento ni siquiera consulta esos dominios', async () => {
    personas.obtenerPaciente.mockResolvedValue(paciente({ numeroDocumento: null }));

    await service.obtenerResumenClinico(10);

    expect(internacion.listarPacientes).not.toHaveBeenCalled();
    expect(laboratorio.listarResultados).not.toHaveBeenCalled();
    expect(odontologia.listarConsultas).not.toHaveBeenCalled();
  });

  it('los dominios que sí van por id de persona se siguen consultando', async () => {
    personas.obtenerPaciente.mockResolvedValue(paciente({ numeroDocumento: null }));

    await service.obtenerResumenClinico(10);

    expect(prescripciones.listar).toHaveBeenCalledWith({ pacienteId: 10 });
    expect(trabajoSocial.listar).toHaveBeenCalledWith({ personaId: 10 });
    expect(notasConsulta.listar).toHaveBeenCalledWith({ pacienteId: 10 });
  });

  it('con documento devuelve lo suyo, como siempre', async () => {
    personas.obtenerPaciente.mockResolvedValue(paciente());

    const r = await service.obtenerResumenClinico(10);

    expect(internacion.listarPacientes).toHaveBeenCalledWith({ ci: '3626966' });
    expect(r.encuentros).toHaveLength(3); // internación + observación + triaje
    expect(r.resultados_laboratorio).toHaveLength(1);
    expect(r.consultas_odontologicas).toHaveLength(1);
    expect(r.numero_historia).toBe('HC-000010');
  });
});

describe('obtenerResumenClinico — la consulta es la nota SOAP', () => {
  const nota = (extra = {}) => ({
    id: 1, fecha: '2026-09-01T10:00:00.000Z', subjetivo: 'Dolor', objetivo: 'TA 120/80',
    analisis: 'HTA', plan: 'Control', diagnosticoId: 7, indicaciones: 'Reposo', ...extra,
  });
  const cie10 = { dgn_id: 7, dgn_codigo_cie10: 'I10', dgn_nombre: 'Hipertensión esencial' };

  beforeEach(() => {
    jest.clearAllMocks();
    dominiosPorCi();
    personas.obtenerPaciente.mockResolvedValue(paciente());
    prescripciones.listar.mockResolvedValue([]);
    diagnosticos.listar.mockResolvedValue([cie10]);
    trabajoSocial.listar.mockResolvedValue([]);
    notasConsulta.listar.mockResolvedValue([nota()]);
  });

  it('devuelve la nota con su diagnóstico ya resuelto', async () => {
    const r = await service.obtenerResumenClinico(10);
    expect(r.consultas).toHaveLength(1);
    expect(r.consultas[0].diagnostico).toEqual(cie10);
    expect(r.consultas[0].subjetivo).toBe('Dolor');
  });

  it('ordena las consultas de la más reciente a la más antigua', async () => {
    notasConsulta.listar.mockResolvedValue([
      nota({ id: 1, fecha: '2026-01-01T10:00:00.000Z' }),
      nota({ id: 2, fecha: '2026-09-01T10:00:00.000Z' }),
      nota({ id: 3, fecha: '2026-05-01T10:00:00.000Z' }),
    ]);
    const r = await service.obtenerResumenClinico(10);
    expect(r.consultas.map((c) => c.id)).toEqual([2, 3, 1]);
  });

  it('la última consulta sale de la nota, no de las recetas', async () => {
    const r = await service.obtenerResumenClinico(10);
    expect(r.ultima_consulta).toBe('2026-09-01T10:00:00.000Z');
  });

  it('sin notas no hay última consulta, aunque haya recetas', async () => {
    notasConsulta.listar.mockResolvedValue([]);
    prescripciones.listar.mockResolvedValue([{ prs_fecha: '2026-07-20', prs_diagnostico_id: 7, prs_estado: 'emitida' }]);
    const r = await service.obtenerResumenClinico(10);
    expect(r.ultima_consulta).toBeNull();
  });

  it('no repite un diagnóstico que aparece en varias notas y recetas', async () => {
    notasConsulta.listar.mockResolvedValue([nota({ id: 1 }), nota({ id: 2 })]);
    prescripciones.listar.mockResolvedValue([
      { prs_fecha: '2026-07-20', prs_diagnostico_id: 7, prs_estado: 'emitida' },
    ]);
    const r = await service.obtenerResumenClinico(10);
    expect(r.diagnosticos).toEqual([cie10]);
  });

  it('una nota sin diagnóstico no rompe ni inventa uno', async () => {
    notasConsulta.listar.mockResolvedValue([nota({ diagnosticoId: null })]);
    const r = await service.obtenerResumenClinico(10);
    expect(r.consultas[0].diagnostico).toBeNull();
    expect(r.diagnosticos).toEqual([]);
  });
});
