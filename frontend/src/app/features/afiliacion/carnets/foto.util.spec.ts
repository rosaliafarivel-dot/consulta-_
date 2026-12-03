import { ENCUADRE_INICIAL, rectanguloEncuadre } from './foto.util';

describe('Encuadre de la foto del carnet', () => {
  it('centra por defecto el mayor recorte con la proporción del carnet', () => {
    expect(rectanguloEncuadre(1600, 1200, 1, ENCUADRE_INICIAL))
      .toEqual({ sx: 200, sy: 0, sw: 1200, sh: 1200 });
    expect(rectanguloEncuadre(1200, 1600, 1, ENCUADRE_INICIAL))
      .toEqual({ sx: 0, sy: 200, sw: 1200, sh: 1200 });
  });

  it('mantiene el recorte dentro de la imagen al acercar y mover a los extremos', () => {
    expect(rectanguloEncuadre(800, 600, 1, { zoom: 2, horizontal: 1, vertical: -1 }))
      .toEqual({ sx: 500, sy: 0, sw: 300, sh: 300 });
    expect(rectanguloEncuadre(800, 600, 1, { zoom: 2, horizontal: -1, vertical: 1 }))
      .toEqual({ sx: 0, sy: 300, sw: 300, sh: 300 });
  });

  it('conserva la proporción aunque el marco y la foto tengan tamaños distintos', () => {
    const recorte = rectanguloEncuadre(1280, 720, 412 / 432, { zoom: 1.55, horizontal: 0.4, vertical: -0.25 });
    expect(recorte.sw / recorte.sh).toBeCloseTo(412 / 432, 12);
    expect(recorte.sx + recorte.sw).toBeLessThan(1280);
    expect(recorte.sy + recorte.sh).toBeLessThan(720);
  });
});
