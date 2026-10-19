const { GRUPOS_SANGUINEOS, normalizarGrupo, esGrupoValido } = require('./sangre');
const bancoSangre = require('../modules/banco-sangre/banco-sangre.service');
const personas = require('../modules/personas/personas.service');

describe('grupos sanguíneos', () => {
  it('son los ocho ABO/Rh', () => {
    expect(GRUPOS_SANGUINEOS).toEqual(['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']);
  });

  it('banco de sangre y padrón usan la MISMA lista, no una copia', () => {
    expect(bancoSangre.TIPOS_SANGRE).toBe(GRUPOS_SANGUINEOS);
    expect(personas.GRUPOS_SANGUINEOS).toBe(GRUPOS_SANGUINEOS);
  });

  it('normaliza mayúsculas y espacios', () => {
    expect(normalizarGrupo(' o + ')).toBe('O+');
    expect(normalizarGrupo('ab-')).toBe('AB-');
  });

  it('lo que no es un grupo da null', () => {
    expect(normalizarGrupo('O positivo')).toBeNull();
    expect(normalizarGrupo('C+')).toBeNull();
    expect(normalizarGrupo('')).toBeNull();
    expect(normalizarGrupo(null)).toBeNull();
  });

  it('esGrupoValido responde sobre el valor normalizado', () => {
    expect(esGrupoValido('o+')).toBe(true);
    expect(esGrupoValido('Z-')).toBe(false);
  });
});
