import { GRUPOS_SANGUINEOS, TipoSangre } from './sangre.util';

describe('grupos sanguíneos', () => {
  it('son los ocho ABO/Rh, en el orden en que se muestran', () => {
    expect([...GRUPOS_SANGUINEOS]).toEqual(['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']);
  });

  it('el tipo se deriva de la lista: no pueden decir cosas distintas', () => {
    // Si alguien agrega un grupo a la lista, esto sigue compilando; si en
    // cambio escribe el tipo a mano y se olvida de la lista, no.
    const todos: TipoSangre[] = [...GRUPOS_SANGUINEOS];
    expect(todos.length).toBe(GRUPOS_SANGUINEOS.length);
  });

  it('no tiene repetidos', () => {
    expect(new Set(GRUPOS_SANGUINEOS).size).toBe(GRUPOS_SANGUINEOS.length);
  });
});
