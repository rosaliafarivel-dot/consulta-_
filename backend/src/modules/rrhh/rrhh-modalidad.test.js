const { modalidadRrhh } = require('./rrhh-modalidad');

describe('Clasificación de modalidades RR.HH. importadas y actuales', () => {
  test.each([
    [{ modalidad: 'CONSULTORIA' }, {}, 'CONSULTORIA'],
    [{ modalidad: '3' }, {}, 'CONSULTORIA'],
    [{ modalidadId: 3 }, {}, 'CONSULTORIA'],
    [{}, { tipo: 'En línea' }, 'CONSULTORIA'],
    [{}, { tipo: 'CONTRATO', numero: 'CON-2026-001' }, 'CONSULTORIA'],
    [{ modalidad: 'EVENTUAL' }, { tipo: 'CONSULTORIA' }, 'CONSULTORIA'],
    [{ modalidad: 'ITEM' }, {}, 'ITEM'],
    [{}, { tipo: 'Indefinido' }, 'ITEM'],
    [{}, { tipo: 'Plazo fijo' }, 'EVENTUAL'],
    [{}, { numero: 'LAB-2026-001' }, 'EVENTUAL'],
    [{}, { tipo: 'CONTRATO' }, 'SIN DEFINIR'],
  ])('%j con contrato %j resulta %s', (empleado, contrato, resultado) => {
    expect(modalidadRrhh(empleado, contrato)).toBe(resultado);
  });
});
