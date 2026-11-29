import { calcularFpp, calcularEdadGestacional, formatearEdadGestacional } from './obstetricia.util';

const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);

// Estos mismos vectores viven en el test del servidor
// (backend/src/utils/obstetricia.test.js). Si cambia uno, cambian los dos.
describe('obstetricia — regla de Naegele', () => {
  it('FPP = FUM + 280 días', () => {
    expect(iso(calcularFpp('2026-01-01'))).toBe('2026-10-08');
    expect(iso(calcularFpp('2026-03-15'))).toBe('2026-12-20');
  });

  it('cruza el cambio de año', () => {
    expect(iso(calcularFpp('2026-06-10'))).toBe('2027-03-17');
  });

  it('sin FUM no hay FPP', () => {
    expect(calcularFpp(null)).toBeNull();
    expect(calcularFpp('')).toBeNull();
  });
});

describe('obstetricia — edad gestacional', () => {
  it('cuenta semanas y días desde la FUM', () => {
    expect(calcularEdadGestacional('2026-01-01', '2026-01-01')).toEqual({ semanas: 0, dias: 0 });
    expect(calcularEdadGestacional('2026-01-01', '2026-01-08')).toEqual({ semanas: 1, dias: 0 });
    expect(calcularEdadGestacional('2026-01-01', '2026-07-15')).toEqual({ semanas: 27, dias: 6 });
  });

  it('acepta un Date además del texto ISO', () => {
    expect(calcularEdadGestacional(new Date('2026-01-01T00:00:00Z'), '2026-01-15'))
      .toEqual({ semanas: 2, dias: 0 });
  });

  it('descarta una FUM posterior al control (dato mal cargado)', () => {
    expect(calcularEdadGestacional('2026-12-01', '2026-07-15')).toBeNull();
  });

  it('descarta más de 45 semanas: es una FUM vieja que nadie actualizó', () => {
    expect(calcularEdadGestacional('2020-01-01', '2026-07-15')).toBeNull();
  });
});

describe('obstetricia — formato de historia clínica', () => {
  it('se escribe semanas+días', () => {
    expect(formatearEdadGestacional({ semanas: 28, dias: 2 })).toBe('28+2 semanas');
    expect(formatearEdadGestacional(null)).toBe('—');
  });
});
