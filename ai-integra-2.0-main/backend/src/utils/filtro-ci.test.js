const { porCi, NINGUNO } = require('./filtro-ci');

describe('porCi — "no filtré" no es lo mismo que "filtré por vacío"', () => {
  it('sin argumento devuelve todos (es lo que hace FHIR)', () => {
    expect(porCi()).toBeUndefined();
  });

  it('un objeto sin la clave ci también devuelve todos', () => {
    expect(porCi({ estado: 'activa' })).toBeUndefined();
  });

  it('con CI filtra por ese CI', () => {
    expect(porCi({ ci: '3626966' })).toEqual({ ci: '3626966' });
  });

  it('recorta los espacios del CI', () => {
    expect(porCi({ ci: '  3626966  ' })).toEqual({ ci: '3626966' });
  });

  it('convierte a texto un CI numérico', () => {
    expect(porCi({ ci: 3626966 })).toEqual({ ci: '3626966' });
  });

  // El corazón del arreglo: pedir "los de esta persona sin documento" son cero
  // filas, no todas las del sistema.
  it.each([null, undefined, '', '   '])('con ci = %p no devuelve ninguna fila', (ci) => {
    expect(porCi({ ci })).toEqual(NINGUNO);
  });

  it('el where de "ninguna fila" no matchea nada', () => {
    expect(NINGUNO).toEqual({ id: { in: [] } });
  });
});
