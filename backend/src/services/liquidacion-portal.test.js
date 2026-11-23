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
  test('usa el último día calendario del mes siguiente sin retroceder sábados, domingos ni feriados', () => {
    expect(fechaObligacion(2026, 9)).toBe('2026-10-31'); // Sábado: se mantiene 31/10
    expect(fechaObligacion(2026, 1)).toBe('2026-02-28'); // Sábado: se mantiene 28/02
    expect(fechaObligacion(2024, 1)).toBe('2024-02-29'); // Año bisiesto
    expect(fechaObligacion(2026, 12)).toBe('2027-01-31'); // Domingo: se mantiene 31/01
  });
  test('septiembre 2026 vence el 31/10 (sábado) y la mora cuenta desde el 01/11', () => {
    const limite = fechaObligacion(2026, 9);
    expect(limite).toBe('2026-10-31');
    const enPlazo = calcularHojaMora({ fechaPago: '2026-10-31', fechaObligacionFormal: limite, aporteBase: 1000, salarioCotizableUltimaPlanilla: 10000 }, 3.35141, 3.35141);
    expect(enPlazo.diasRetrasoMora).toBe(0);
    expect(enPlazo.esPeriodoEnMora).toBe(false);
    const primerDiaMora = calcularHojaMora({ fechaPago: '2026-11-01', fechaObligacionFormal: limite, aporteBase: 1000, salarioCotizableUltimaPlanilla: 10000 }, 3.35141, 3.35141);
    expect(primerDiaMora.diasRetrasoMora).toBe(1);
    expect(primerDiaMora.esPeriodoEnMora).toBe(true);
  });
  test('admite cotizacionUltimaPlanilla directa (ej. 1500 de agosto para septiembre al 10/11/2026) o 0 sin planilla previa', () => {
    const syc = calcularHojaMora({
      fechaPago: '2026-11-10',
      fechaObligacionFormal: '2026-10-31',
      aporteBase: 1617.74,
      cotizacionUltimaPlanilla: 1500,
    }, 3.36631, 3.37099);
    expect(syc.cotizacionUltimaPlanilla).toBe(1500);
    expect(syc.cotizacionUltimaActualizada).toBe(1502.09);
    expect(syc.multa1PorcientoPlazoMora).toBe(15.02);

    const sinPrevia = calcularHojaMora({
      fechaPago: '2026-11-10',
      fechaObligacionFormal: '2026-10-31',
      aporteBase: 1617.74,
      cotizacionUltimaPlanilla: 0,
      salarioCotizableUltimaPlanilla: 0,
    }, 3.36631, 3.37099);
    expect(sinPrevia.cotizacionUltimaPlanilla).toBe(0);
    expect(sinPrevia.cotizacionUltimaActualizada).toBe(0);
    expect(sinPrevia.multa1PorcientoPlazoMora).toBe(0);
  });
  test('rechaza fechas imposibles y valores UFV del navegador', () => {
    expect(() => fechaIso('2026-02-30')).toThrow();
    expect(() => fechaIso('invalid')).toThrow();
    expect(() => rechazarUfvManual({ ufvFechaObligacion: 99 })).toThrow('no se aceptan');
    expect(() => rechazarUfvManual({ ufvLiquidacion: 99 })).toThrow('no se aceptan');
  });
});
