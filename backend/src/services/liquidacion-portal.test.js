const { calcularHojaMora, fechaObligacion, fechaIso, rechazarUfvManual } = require('./liquidacion-portal');

describe('Regresión de la fórmula original de la hoja de mora del portal', () => {
  // Resultados capturados ejecutando recalcularHojaMora del HEAD anterior a este cambio.
  // UFV de prueba fija: estos casos verifican equivalencia, no publicación oficial.
  test.each([
    ['2026-09-29', 0, 0, 0, 0, 0, 1000],
    ['2026-09-30', 0, 0, 0, 0, 0, 1000],
    ['2026-10-01', 1, 4, 0.28, 0.03, 14.35, 1014.35],
    ['2026-10-10', 10, 4, 2.79, 0.28, 17.11, 1017.11],
    ['2026-10-29', 29, 4, 8.08, 0.81, 22.93, 1022.93],
  ])('%s conserva días, cargos y redondeos', (fechaPago, dias, actualizacion, interes, multa, recargos, total) => {
    const r = calcularHojaMora({ fechaPago, fechaObligacionFormal: '2026-09-30', aporteBase: 1000,
      salarioCotizableUltimaPlanilla: 10000, tasaInteresAnualMora: 0.0999 }, 3.35141, 3.36481);
    expect(r).toMatchObject({ diasRetrasoMora: dias, aporteBaseMora: 1000, factorUfvMora: 1.00399832,
      aporteActualizadoMora: dias ? 1003.9983 : 1000, actualizacionMora: actualizacion,
      interesMora: interes, multa10InteresMora: multa, multa1PorcientoPlazoMora: dias ? 10.04 : 0,
      totalRecargosMora: recargos, totalLiquidacionMora: total });
  });
  test('sin mora no requiere UFV y conserva el aporte ya calculado', () => {
    expect(calcularHojaMora({ fechaPago: '2026-09-30', fechaObligacionFormal: '2026-09-30', aporteBase: 330 }).totalLiquidacionMora).toBe(330);
  });
  test('con mora no admite una UFV ausente', () => {
    expect(() => calcularHojaMora({ fechaPago: '2026-10-01', fechaObligacionFormal: '2026-09-30', aporteBase: 330 })).toThrow('Faltan valores UFV');
  });
  test('mantiene el vencimiento del mes siguiente y el ajuste de fin de semana', () => {
    expect(fechaObligacion(2026, 9)).toBe('2026-10-30');
    expect(fechaObligacion(2026, 12)).toBe('2027-01-29');
  });
  test('rechaza fechas imposibles y valores UFV del navegador', () => {
    expect(() => fechaIso('2026-02-30')).toThrow();
    expect(() => fechaIso('invalid')).toThrow();
    expect(() => rechazarUfvManual({ ufvFechaObligacion: 99 })).toThrow('no se aceptan');
    expect(() => rechazarUfvManual({ ufvLiquidacion: 99 })).toThrow('no se aceptan');
  });
});
