import { requiereRepresentanteLegal, TIPOS_CON_REPRESENTANTE } from './empresa.util';

describe('requiereRepresentanteLegal', () => {
  TIPOS_CON_REPRESENTANTE.forEach(tipo => {
    it(`${tipo} es persona jurídica y lo requiere`, () => {
      expect(requiereRepresentanteLegal(tipo)).toBe(true);
    });
  });

  it('un empleador INDEPENDIENTE se representa a sí mismo: no lo requiere', () => {
    expect(requiereRepresentanteLegal('INDEPENDIENTE')).toBe(false);
  });

  it('no depende de mayúsculas ni de espacios sobrantes', () => {
    expect(requiereRepresentanteLegal(' independiente ')).toBe(false);
    expect(requiereRepresentanteLegal('Privado')).toBe(true);
  });

  it('ante un tipo desconocido o vacío pide el dato, que es el lado seguro', () => {
    expect(requiereRepresentanteLegal('COOPERATIVA')).toBe(true);
    expect(requiereRepresentanteLegal('')).toBe(true);
    expect(requiereRepresentanteLegal(null)).toBe(true);
    expect(requiereRepresentanteLegal(undefined)).toBe(true);
  });
});
