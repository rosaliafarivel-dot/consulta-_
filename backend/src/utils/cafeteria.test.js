const u = require('./cafeteria');

describe('utils/cafeteria', () => {
  test('aCentavos/deCentavos no pierden precisión', () => {
    expect(u.aCentavos('19.99')).toBe(1999);
    expect(u.aCentavos(0.1 + 0.2)).toBe(30);
    expect(u.deCentavos(1999)).toBe('19.99');
    expect(u.deCentavos(500)).toBe('5.00');
  });

  test('monto acepta coma decimal y rechaza negativos y más de 2 decimales', () => {
    expect(u.monto('12,5', 'precio')).toBe(12.5);
    expect(() => u.monto('-1', 'precio')).toThrow('no es un monto válido');
    expect(() => u.monto('1.234', 'precio')).toThrow('no es un monto válido');
    expect(() => u.monto('0', 'precio', { permitirCero: false })).toThrow('mayor que cero');
  });

  test('entero valida rango', () => {
    expect(u.entero('5', 'cantidad', { min: 1 })).toBe(5);
    expect(() => u.entero('0', 'cantidad', { min: 1 })).toThrow('debe estar entre');
    expect(() => u.entero('1.5', 'cantidad')).toThrow('entero válido');
  });

  test('fechaDia valida formato y existencia del día', () => {
    expect(u.fechaDia('2026-10-01', 'f').toISOString()).toBe('2026-10-01T00:00:00.000Z');
    expect(() => u.fechaDia('2026-02-30', 'f')).toThrow('no es una fecha válida');
    expect(() => u.fechaDia('01/10/2026', 'f')).toThrow('formato AAAA-MM-DD');
  });

  test('descuento porcentual y fijo nunca superan el subtotal', () => {
    expect(u.descuentoDePromocion({ tipo: 'porcentaje', valor: '10' }, 5000)).toBe(500);
    expect(u.descuentoDePromocion({ tipo: 'monto_fijo', valor: '8' }, 5000)).toBe(800);
    expect(u.descuentoDePromocion({ tipo: 'monto_fijo', valor: '80' }, 5000)).toBe(5000);
    expect(u.descuentoDePromocion({ tipo: 'porcentaje', valor: '100' }, 3333)).toBe(3333);
  });

  test('puntosPorCompra: 1 punto por cada 10 Bs, redondeo hacia abajo', () => {
    expect(u.puntosPorCompra(9999)).toBe(9);
    expect(u.puntosPorCompra(10000)).toBe(10);
    expect(u.puntosPorCompra(999)).toBe(0);
  });

  test('promocionAplica respeta artículo, monto mínimo y cliente frecuente', () => {
    const base = { articuloId: null, montoMinimoCompra: null, soloClientesFrecuentes: false };
    const ctx = { articuloIds: [1, 2], subtotalCentavos: 5000, esClienteFrecuente: false };
    expect(u.promocionAplica(base, ctx)).toBe(true);
    expect(u.promocionAplica({ ...base, articuloId: 3 }, ctx)).toBe(false);
    expect(u.promocionAplica({ ...base, articuloId: 2 }, ctx)).toBe(true);
    expect(u.promocionAplica({ ...base, montoMinimoCompra: '60' }, ctx)).toBe(false);
    expect(u.promocionAplica({ ...base, montoMinimoCompra: '50' }, ctx)).toBe(true);
    expect(u.promocionAplica({ ...base, soloClientesFrecuentes: true }, ctx)).toBe(false);
    expect(u.promocionAplica({ ...base, soloClientesFrecuentes: true }, { ...ctx, esClienteFrecuente: true })).toBe(true);
  });

  test('transiciones de estado: solo avance ordenado y cancelar antes de entregar', () => {
    expect(u.transicionValida('pendiente', 'en_preparacion')).toBe(true);
    expect(u.transicionValida('en_preparacion', 'entregado')).toBe(true);
    expect(u.transicionValida('pendiente', 'entregado')).toBe(false);
    expect(u.transicionValida('entregado', 'cancelado')).toBe(false);
    expect(u.transicionValida('cancelado', 'pendiente')).toBe(false);
  });
});
