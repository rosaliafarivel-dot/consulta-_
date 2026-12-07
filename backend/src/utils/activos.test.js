const a = require('./activos');

describe('reglas de activos fijos', () => {
  test('sólo se asigna o saca un activo que no está de baja ni fuera', () => {
    for (const e of ['NUEVA_ADQUISICION', 'ASIGNACION', 'TRANSFERENCIA', 'MANTENIMIENTO']) {
      expect(a.puedeAsignar(e)).toBe(true);
      expect(a.puedeSalir(e)).toBe(true);
    }
    for (const e of ['BAJA', 'EN_SALIDA']) {
      expect(a.puedeAsignar(e)).toBe(false);
      expect(a.puedeSalir(e)).toBe(false);
    }
  });

  test('la baja exige que el activo esté en la institución', () => {
    expect(a.puedeDarseDeBaja('ASIGNACION')).toBe(true);
    expect(a.puedeDarseDeBaja('EN_SALIDA')).toBe(false);
    expect(a.puedeDarseDeBaja('BAJA')).toBe(false);
  });

  test('un activo de baja no se edita', () => {
    expect(a.puedeEditarse('BAJA')).toBe(false);
    expect(a.puedeEditarse('EN_SALIDA')).toBe(true);
  });

  test('al retornar vuelve al estado anterior, o a ASIGNACION si no hay uno válido', () => {
    expect(a.estadoTrasRetorno('TRANSFERENCIA')).toBe('TRANSFERENCIA');
    expect(a.estadoTrasRetorno(null)).toBe('ASIGNACION');
    expect(a.estadoTrasRetorno('EN_SALIDA')).toBe('ASIGNACION');
    expect(a.estadoTrasRetorno('BAJA')).toBe('ASIGNACION');
  });

  test('una salida vence sólo si sigue abierta y su fecha estimada ya pasó', () => {
    const hoy = new Date('2026-09-10T12:00:00Z');
    expect(a.salidaVencida({ fechaRetornoEstimada: '2026-09-09', fechaRetornoReal: null }, hoy)).toBe(true);
    expect(a.salidaVencida({ fechaRetornoEstimada: '2026-09-10', fechaRetornoReal: null }, hoy)).toBe(false);
    expect(a.salidaVencida({ fechaRetornoEstimada: '2026-09-01', fechaRetornoReal: new Date() }, hoy)).toBe(false);
    expect(a.salidaVencida({ fechaRetornoEstimada: null, fechaRetornoReal: null }, hoy)).toBe(false);
    const salida = { fechaRetornoEstimada: '2026-09-10' };
    expect(a.salidaVencida(salida, new Date('2026-09-11T03:59:59Z'))).toBe(false);
    expect(a.salidaVencida(salida, new Date('2026-09-11T04:00:00Z'))).toBe(true);
  });

  test('validarActivo junta todos los errores', () => {
    expect(a.validarActivo({})).toEqual([
      'codigo es requerido', 'nombre es requerido', 'categoriaId es requerido', 'zonaId es requerido',
    ]);
    expect(a.validarActivo({ codigo: 'X', nombre: 'Y', categoriaId: 1, zonaId: 1, calidad: 'PESIMO' }))
      .toEqual(['calidad debe ser una de: BUENO, REGULAR, MALO']);
    expect(a.validarActivo({ calidad: 'BUENO' }, { parcial: true })).toEqual([]);
  });
});

describe('devolución a Activos Fijos', () => {
  test('el encargado recibe antes que un auxiliar; a igualdad, el de menor id', () => {
    const auxiliar = { id: 85, cargo: 'AUXILIAR I' };
    const encargado = { id: 3, cargo: 'Encargado de Activos fijos' };
    expect(a.elegirEncargado([auxiliar, encargado]).id).toBe(3);
    expect(a.elegirEncargado([{ id: 8, cargo: 'AUXILIAR' }, { id: 5, cargo: 'AUXILIAR' }]).id).toBe(5);
    expect(a.elegirEncargado([])).toBeNull();
  });

  test('sólo se intercala la devolución si ni el actual ni el destino son de Activos Fijos', () => {
    const farmacia = { area: { nombre: 'FARMACIA' } };
    const activos = { area: { nombre: 'Activos Fijos' } };
    expect(a.requiereDevolucion(farmacia, { area: { nombre: 'SISTEMAS' } })).toBe(true);
    expect(a.requiereDevolucion(activos, farmacia)).toBe(false);
    expect(a.requiereDevolucion(farmacia, activos)).toBe(false);
    expect(a.requiereDevolucion(null, farmacia)).toBe(false);
  });

  test('DEVUELTO cuenta como estado con custodio (lo tiene el encargado)', () => {
    expect(a.ESTADOS_CON_CUSTODIO).toContain('DEVUELTO');
    expect(a.puedeAsignar('DEVUELTO')).toBe(true);
  });
});
