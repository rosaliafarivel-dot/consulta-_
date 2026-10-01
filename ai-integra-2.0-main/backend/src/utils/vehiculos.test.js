const u = require('./vehiculos');

describe('utils/vehiculos', () => {
  test('formatoKm usa punto como separador de miles', () => {
    expect(u.formatoKm(45000)).toBe('45.000');
    expect(u.formatoKm(1234567)).toBe('1.234.567');
    expect(u.formatoKm(0)).toBe('0');
  });

  test('entero rechaza negativos, decimales y texto', () => {
    expect(u.entero('45000', 'km')).toBe(45000);
    expect(() => u.entero('-1', 'km')).toThrow('no es válido');
    expect(() => u.entero('1.5', 'km')).toThrow('no es válido');
    expect(() => u.entero('abc', 'km')).toThrow('no es válido');
    expect(() => u.entero('1979', 'año', { min: 1980 })).toThrow('debe estar entre');
  });

  test('fechaDia valida formato y existencia del día', () => {
    expect(u.fechaDia('2026-11-15', 'f').toISOString()).toBe('2026-11-15T00:00:00.000Z');
    expect(() => u.fechaDia('2026-02-30', 'f')).toThrow('no es una fecha válida');
    expect(() => u.fechaDia('15/11/2026', 'f')).toThrow('formato AAAA-MM-DD');
  });

  test('decimalNoNegativo acepta coma decimal y máximo 2 decimales', () => {
    expect(u.decimalNoNegativo('12,5', 'l')).toBe(12.5);
    expect(() => u.decimalNoNegativo('1.234', 'l')).toThrow();
    expect(() => u.decimalNoNegativo('-2', 'l')).toThrow();
  });

  test('sumarDias cruza de año sin desfasar', () => {
    expect(u.sumarDias('2026-12-25', 10)).toBe('2027-01-04');
  });
});
