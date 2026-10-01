const u = require('./farmadoc.util');

describe('farmadoc.util', () => {
  it('numeroNoNegativo acepta 0, decimales y strings numéricos; rechaza negativos y basura', () => {
    expect(u.numeroNoNegativo(0)).toBe(0);
    expect(u.numeroNoNegativo('12.5')).toBe(12.5);
    expect(u.numeroNoNegativo(undefined)).toBe(0);
    expect(u.numeroNoNegativo(null)).toBe(0);
    expect(u.numeroNoNegativo(-1)).toBeNull();
    expect(u.numeroNoNegativo('abc')).toBeNull();
    expect(u.numeroNoNegativo('')).toBeNull();
    expect(u.numeroNoNegativo(Infinity)).toBeNull();
  });

  it('periodoAnterior cruza el cambio de año', () => {
    expect(u.periodoAnterior(1, 2027)).toEqual({ mes: 12, anio: 2026 });
    expect(u.periodoAnterior(9, 2026)).toEqual({ mes: 8, anio: 2026 });
  });

  it('normalizarPeriodo usa la fecha de hoy si mes/año son inválidos (rangos de Farmadoc: 1-12 y 2020-2100)', () => {
    const hoy = new Date(2026, 8, 30);
    expect(u.normalizarPeriodo({ mes: 13, anio: 1999 }, hoy)).toEqual({ mes: 9, anio: 2026 });
    expect(u.normalizarPeriodo({ mes: '3', anio: '2025' }, hoy)).toEqual({ mes: 3, anio: 2025 });
    expect(u.normalizarPeriodo({}, hoy)).toEqual({ mes: 9, anio: 2026 });
  });

  it('el cierre es el último día del mes: ese mismo día todavía NO pasó, al día siguiente sí', () => {
    expect(u.yaPasoElCierre(9, 2026, new Date(2026, 8, 30, 23, 59))).toBe(false);
    expect(u.yaPasoElCierre(9, 2026, new Date(2026, 9, 1))).toBe(true);
    expect(u.yaPasoElCierre(2, 2028, new Date(2028, 1, 29))).toBe(false); // bisiesto
    expect(u.yaPasoElCierre(12, 2026, new Date(2027, 0, 1))).toBe(true);
  });

  it('clasificarEstadoSucursal (HU5.1): enviado y validado cuentan como enviado', () => {
    expect(u.clasificarEstadoSucursal('enviado', true)).toBe('enviado');
    expect(u.clasificarEstadoSucursal('validado', false)).toBe('enviado');
    expect(u.clasificarEstadoSucursal('borrador', false)).toBe('pendiente');
    expect(u.clasificarEstadoSucursal(null, false)).toBe('pendiente');
    expect(u.clasificarEstadoSucursal('borrador', true)).toBe('atrasado');
    expect(u.clasificarEstadoSucursal(null, true)).toBe('atrasado');
  });

  it('aritmética en centésimas evita errores de coma flotante', () => {
    expect(u.deCentesimas(u.aCentesimas(0.1) + u.aCentesimas(0.2))).toBe(0.3);
  });
});
