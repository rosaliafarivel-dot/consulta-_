jest.mock('../../config/prisma-client', () => {
  const m = {
    farmadocSucursal: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn() },
    farmadocMovimiento: { findUnique: jest.fn(), create: jest.fn(), updateMany: jest.fn(), findMany: jest.fn() },
    farmadocInsumo: { findMany: jest.fn() },
    farmadocMovimientoLinea: { findMany: jest.fn(), upsert: jest.fn() },
    $transaction: jest.fn(),
  };
  m.$transaction.mockImplementation((fn) => fn(m));
  return m;
});

const prisma = require('../../config/prisma-client');
const service = require('./movimientos.service');

const permisos = (over = {}) => ({
  movimientos: { ver: true, crear: true, editar: false, eliminar: false, ...over },
});
const ctxEncargado = (over = {}) => ({ usuarioId: 10, sucursalId: 4, verTodos: false, permisos: permisos(), ...over });
const ctxAdmin = () => ({ usuarioId: 1, sucursalId: null, verTodos: true, permisos: permisos({ editar: true, eliminar: true }) });

const insumo = (id, nombre = `Insumo ${id}`) => ({ id, nombre, unidadMedida: 'cajas', stockMinimo: 5, categoria: { nombre: 'Cat' } });
const SUCURSAL = { id: 4, nombre: 'Santa Cruz', activo: true };

beforeEach(() => {
  jest.clearAllMocks();
  prisma.$transaction.mockImplementation((fn) => fn(prisma));
  prisma.farmadocSucursal.findFirst.mockResolvedValue(SUCURSAL);
  prisma.farmadocMovimiento.findUnique.mockResolvedValue(null);
  prisma.farmadocInsumo.findMany.mockResolvedValue([insumo(1, 'Paracetamol')]);
  prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([]);
  prisma.farmadocMovimiento.create.mockResolvedValue({ id: 77 });
  prisma.farmadocMovimiento.findUnique.mockImplementation(({ where }) =>
    Promise.resolve(where.id === 77 ? { id: 77, sucursalId: 4, creadoPorId: 10, mes: 3, anio: 2026, estado: 'borrador', sucursal: SUCURSAL } : null));
  prisma.farmadocMovimiento.updateMany.mockResolvedValue({ count: 1 });
});

const guardar = (over = {}, ctx = ctxEncargado()) =>
  service.guardarCarga(ctx, { accion: 'guardar_borrador', mes: 3, anio: 2026, lineas: [{ insumoId: 1, ingresos: 10, egresos: 4 }], ...over });

describe('movimientos.service.guardarCarga — cálculo de saldos (HU4.1/4.2)', () => {
  it('saldo anterior = saldo actual del MES PREVIO; saldo actual se recalcula en el servidor', async () => {
    prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([{ insumoId: 1, saldoActual: 20 }]);
    await guardar({ lineas: [{ insumoId: 1, ingresos: 10, egresos: 4, saldoActual: 9999, saldoAnterior: 9999 }] });
    const consulta = prisma.farmadocMovimientoLinea.findMany.mock.calls[0][0];
    expect(consulta.where.movimiento).toEqual({ sucursalId: 4, mes: 2, anio: 2026 });
    const { create } = prisma.farmadocMovimientoLinea.upsert.mock.calls[0][0];
    expect(create).toMatchObject({ saldoAnterior: 20, ingresos: 10, egresos: 4, saldoActual: 26 }); // no confía en el cliente
  });

  it('en enero el mes previo es diciembre del año anterior', async () => {
    await guardar({ mes: 1, anio: 2027 });
    expect(prisma.farmadocMovimientoLinea.findMany.mock.calls[0][0].where.movimiento).toEqual({ sucursalId: 4, mes: 12, anio: 2026 });
  });

  it('sin mes previo el saldo anterior es 0', async () => {
    await guardar({ lineas: [{ insumoId: 1, ingresos: 5, egresos: 0 }] });
    expect(prisma.farmadocMovimientoLinea.upsert.mock.calls[0][0].create).toMatchObject({ saldoAnterior: 0, saldoActual: 5 });
  });

  it('un insumo sin línea enviada se guarda en 0 (arrastrando su saldo anterior)', async () => {
    prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([{ insumoId: 1, saldoActual: 7 }]);
    await guardar({ lineas: [] });
    expect(prisma.farmadocMovimientoLinea.upsert.mock.calls[0][0].create).toMatchObject({ saldoAnterior: 7, ingresos: 0, egresos: 0, saldoActual: 7 });
  });

  it('rechaza egresos mayores al saldo disponible, con el mensaje de Farmadoc', async () => {
    prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([{ insumoId: 1, saldoActual: 3 }]);
    await expect(guardar({ lineas: [{ insumoId: 1, ingresos: 2, egresos: 6 }] }))
      .rejects.toMatchObject({ status: 400, code: 'egresos_superan_saldo', message: expect.stringContaining('superan el saldo disponible (5)') });
    expect(prisma.farmadocMovimiento.create).not.toHaveBeenCalled();
  });

  it('permite egresos exactamente iguales al saldo disponible', async () => {
    prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([{ insumoId: 1, saldoActual: 3 }]);
    await guardar({ lineas: [{ insumoId: 1, ingresos: 2, egresos: 5 }] });
    expect(prisma.farmadocMovimientoLinea.upsert.mock.calls[0][0].create.saldoActual).toBe(0);
  });

  it.each([[-1, 0], [0, -3], ['x', 0]])('rechaza ingresos/egresos inválidos (%p, %p)', async (ingresos, egresos) => {
    await expect(guardar({ lineas: [{ insumoId: 1, ingresos, egresos }] })).rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });

  it('valida acción y período', async () => {
    await expect(guardar({ accion: 'borrar' })).rejects.toMatchObject({ code: 'accion_invalida' });
    await expect(guardar({ mes: 13 })).rejects.toMatchObject({ code: 'datos_invalidos' });
    await expect(guardar({ anio: 1999 })).rejects.toMatchObject({ code: 'datos_invalidos' });
  });

  it('no arrastra errores de coma flotante en los decimales', async () => {
    prisma.farmadocMovimientoLinea.findMany.mockResolvedValue([{ insumoId: 1, saldoActual: 0.1 }]);
    await guardar({ lineas: [{ insumoId: 1, ingresos: 0.2, egresos: 0 }] });
    expect(prisma.farmadocMovimientoLinea.upsert.mock.calls[0][0].create.saldoActual).toBe(0.3);
  });
});

describe('movimientos.service.guardarCarga — estados y acceso (HU4.3)', () => {
  it('guardar como borrador crea el movimiento sin fecha de envío', async () => {
    const r = await guardar();
    expect(prisma.farmadocMovimiento.create.mock.calls[0][0].data).toMatchObject({ sucursalId: 4, creadoPorId: 10, estado: 'borrador', fechaEnvio: null });
    expect(r.resultado).toBe('borrador');
  });

  it('enviar marca estado enviado y la fecha de envío', async () => {
    const ahora = new Date('2026-03-31T10:00:00Z');
    const r = await service.guardarCarga(ctxEncargado(), { accion: 'enviar', mes: 3, anio: 2026, lineas: [] }, ahora);
    expect(prisma.farmadocMovimiento.create.mock.calls[0][0].data).toMatchObject({ estado: 'enviado', fechaEnvio: ahora });
    expect(r.resultado).toBe('enviado');
  });

  it('reenviar un movimiento devuelto limpia el comentario de rechazo; guardar borrador lo conserva', async () => {
    const existente = { id: 5, sucursalId: 4, creadoPorId: 10, estado: 'borrador', comentarioRechazo: 'Falta detalle' };
    prisma.farmadocMovimiento.findUnique.mockImplementation(({ where }) => Promise.resolve(where.sucursalId_mes_anio ? existente : { ...existente, sucursal: SUCURSAL }));
    await guardar({ accion: 'enviar' });
    expect(prisma.farmadocMovimiento.updateMany.mock.calls[0][0].data).toMatchObject({ estado: 'enviado', comentarioRechazo: null });
    prisma.farmadocMovimiento.updateMany.mockClear();
    await guardar({ accion: 'guardar_borrador' });
    expect(prisma.farmadocMovimiento.updateMany.mock.calls[0][0].data).not.toHaveProperty('comentarioRechazo');
  });

  it('un movimiento enviado o validado ya no es editable (409)', async () => {
    for (const estado of ['enviado', 'validado']) {
      prisma.farmadocMovimiento.findUnique.mockResolvedValue({ id: 5, sucursalId: 4, creadoPorId: 10, estado });
      await expect(guardar()).rejects.toMatchObject({ status: 409, code: 'movimiento_no_editable' });
    }
  });

  it('el estado histórico "rechazado" sigue siendo editable', async () => {
    prisma.farmadocMovimiento.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(where.sucursalId_mes_anio ? { id: 5, sucursalId: 4, creadoPorId: 10, estado: 'rechazado' } : { id: 5, sucursalId: 4, estado: 'borrador', sucursal: SUCURSAL }));
    await expect(guardar()).resolves.toBeDefined();
  });

  it('un borrador ajeno sólo lo edita quien "ve todas" (permiso eliminar)', async () => {
    prisma.farmadocMovimiento.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(where.sucursalId_mes_anio ? { id: 5, sucursalId: 4, creadoPorId: 99, estado: 'borrador' } : { id: 5, sucursalId: 4, estado: 'borrador', sucursal: SUCURSAL }));
    await expect(guardar()).rejects.toMatchObject({ status: 403 });
    await expect(guardar({ sucursalId: 4 }, ctxAdmin())).resolves.toBeDefined();
  });

  it('un encargado no puede guardar en otra sucursal aunque la mande en el body', async () => {
    await expect(guardar({ sucursalId: 9 })).rejects.toMatchObject({ status: 403, code: 'no_autorizado' });
  });

  it('un usuario sin sucursal asignada no puede guardar', async () => {
    await expect(guardar({}, ctxEncargado({ sucursalId: null }))).rejects.toMatchObject({ status: 403 });
  });

  it('pierde la carrera si otro usuario envió/validó entre la lectura y la escritura: 409', async () => {
    prisma.farmadocMovimiento.findUnique.mockImplementation(({ where }) =>
      Promise.resolve(where.sucursalId_mes_anio ? { id: 5, sucursalId: 4, creadoPorId: 10, estado: 'borrador' } : null));
    prisma.farmadocMovimiento.updateMany.mockResolvedValue({ count: 0 });
    await expect(guardar()).rejects.toMatchObject({ status: 409, code: 'movimiento_no_editable' });
    expect(prisma.farmadocMovimientoLinea.upsert).not.toHaveBeenCalled();
  });

  it('un duplicado concurrente (P2P2002) se traduce a 409', async () => {
    prisma.farmadocMovimiento.create.mockRejectedValue(Object.assign(new Error('dup'), { code: 'P2002' }));
    await expect(guardar()).rejects.toMatchObject({ status: 409, code: 'movimiento_duplicado' });
  });
});

describe('movimientos.service.validar / rechazar (HU4.4/4.5)', () => {
  beforeEach(() => {
    prisma.farmadocMovimiento.findUnique.mockResolvedValue({ id: 5, sucursalId: 4, estado: 'validado', sucursal: SUCURSAL });
  });

  it('validar sólo actúa sobre movimientos enviados y registra quién y cuándo', async () => {
    const ahora = new Date('2026-04-02T09:00:00Z');
    await service.validar({ usuarioId: 1 }, 5, ahora);
    expect(prisma.farmadocMovimiento.updateMany).toHaveBeenCalledWith({
      where: { id: 5, estado: 'enviado' },
      data: { estado: 'validado', validadoPorId: 1, validadoEn: ahora },
    });
  });

  it('validar un movimiento que no está enviado devuelve 409; uno inexistente, 404', async () => {
    prisma.farmadocMovimiento.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.validar({ usuarioId: 1 }, 5)).rejects.toMatchObject({ status: 409 });
    prisma.farmadocMovimiento.findUnique.mockResolvedValue(null);
    await expect(service.validar({ usuarioId: 1 }, 5)).rejects.toMatchObject({ status: 404 });
  });

  it('rechazar exige comentario', async () => {
    await expect(service.rechazar({ usuarioId: 1 }, 5, '   ')).rejects.toMatchObject({ status: 400, code: 'comentario_obligatorio' });
    expect(prisma.farmadocMovimiento.updateMany).not.toHaveBeenCalled();
  });

  it('rechazar devuelve el movimiento a borrador con el motivo y limpia la validación', async () => {
    await service.rechazar({ usuarioId: 1 }, 5, ' Stock no cuadra ');
    expect(prisma.farmadocMovimiento.updateMany).toHaveBeenCalledWith({
      where: { id: 5, estado: 'enviado' },
      data: { estado: 'borrador', comentarioRechazo: 'Stock no cuadra', validadoPorId: null, validadoEn: null },
    });
  });
});
