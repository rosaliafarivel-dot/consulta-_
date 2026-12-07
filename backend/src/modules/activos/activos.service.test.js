jest.mock('../../config/prisma-client', () => {
  const tx = {
    activoFijo: { create: jest.fn(), update: jest.fn(), delete: jest.fn() },
    activoAsignacion: { create: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    activoSalida: { create: jest.fn(), update: jest.fn() },
  };
  return {
    activoFijo: { findUnique: jest.fn(), findMany: jest.fn(), count: jest.fn(), update: jest.fn() },
    activoAsignacion: { count: jest.fn() },
    activoSalida: { findUnique: jest.fn(), count: jest.fn() },
    activoCustodio: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn() },
    usuario: { findUnique: jest.fn() },
    usuarioZona: { findMany: jest.fn().mockResolvedValue([{ zonaId: 1 }]) },
    $transaction: jest.fn(async (fn) => fn(tx)),
    __tx: tx,
  };
});

const prisma = require('../../config/prisma-client');
const service = require('./activos.service');
const tx = prisma.__tx;

const custodio = (id, extra = {}) => ({ id, nombre: 'Ana', apellido: 'Rojas', cargo: 'Jefa', areaId: 3, area: { nombre: 'FARMACIA' }, activo: true, ...extra });

const activoCon = (extra = {}) => ({
  id: 10, codigo: '11-0001', nombre: 'MONITOR', calidad: 'BUENO', categoriaId: 1, zonaId: 1,
  categoria: { nombre: 'EQUIPOS DE COMPUTACION' }, zona: { nombre: 'HOSPITAL OBRAJES' },
  estado: 'ASIGNACION', fechaAlta: new Date('2026-09-01'), asignaciones: [], ...extra,
});

const vigente = (extra = {}) => ({ id: 77, activoId: 10, custodioId: 1, fechaDevolucion: null, custodio: custodio(1), ...extra });

beforeEach(() => {
  jest.clearAllMocks();
  prisma.$transaction.mockImplementation(async (fn) => fn(tx));
});

describe('asignar', () => {
  test('el buscador acepta fechas locales y respeta la zona y la elegibilidad para asignar', async () => {
    prisma.activoFijo.count.mockResolvedValueOnce(0);
    prisma.activoFijo.findMany.mockResolvedValueOnce([]);
    await service.listar({ q: '31/12/2026', asignables: '1' }, { alcance: { zonaIds: [1] } });
    const where = prisma.activoFijo.count.mock.calls[0][0].where;
    expect(where.zonaId).toEqual({ in: [1] });
    expect(where.AND[0]).toEqual({ estado: { notIn: ['BAJA', 'EN_SALIDA'] } });
    expect(where.AND[1].OR).toContainEqual({ fechaAlta: {
      gte: new Date('2026-12-31T04:00:00Z'), lt: new Date('2027-01-01T04:00:00Z'),
    } });
  });
  test('si otra operación cambió el activo no abre ni cierra custodias', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon());
    prisma.activoCustodio.findUnique.mockResolvedValueOnce(custodio(2));
    tx.activoFijo.update.mockRejectedValueOnce({ code: 'P2025' });
    await expect(service.asignar(10, { custodioId: 2, tipo: 'ASIGNACION' })).rejects.toMatchObject({ status: 409 });
    expect(tx.activoAsignacion.create).not.toHaveBeenCalled();
    expect(tx.activoAsignacion.update).not.toHaveBeenCalled();
  });
  test('cierra la custodia vigente, abre la nueva y guarda quién lo tenía', async () => {
    prisma.activoFijo.findUnique
      .mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] }))
      .mockResolvedValueOnce(activoCon({ estado: 'TRANSFERENCIA', asignaciones: [] }));
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2, { nombre: 'Luis', area: { nombre: 'SISTEMAS' } }));

    await service.asignar(10, { custodioId: 2, tipo: 'TRANSFERENCIA', observaciones: 'traslado' }, { usuarioId: 5 });

    expect(tx.activoAsignacion.update).toHaveBeenCalledWith({ where: { id: 77 }, data: { fechaDevolucion: expect.any(Date) } });
    expect(tx.activoAsignacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ activoId: 10, custodioId: 2, custodioAnterior: 'Ana Rojas - FARMACIA', tipo: 'TRANSFERENCIA', usuarioId: 5 }),
    });
    expect(tx.activoFijo.update).toHaveBeenCalledWith({
      where: { id: 10, estado: 'ASIGNACION', zonaId: 1 },
      data: { estado: 'TRANSFERENCIA', fechaTransferencia: expect.any(Date) },
    });
  });

  test('no asigna un activo dado de baja ni uno fuera de la institución', async () => {
    for (const estado of ['BAJA', 'EN_SALIDA']) {
      prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ estado }));
      await expect(service.asignar(10, { custodioId: 2, tipo: 'ASIGNACION' })).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    }
    expect(tx.activoAsignacion.create).not.toHaveBeenCalled();
  });

  test('rechaza un tipo que no sea de asignación', async () => {
    await expect(service.asignar(10, { custodioId: 2, tipo: 'BAJA' })).rejects.toMatchObject({ status: 400 });
  });

  test('rechaza un custodio inactivo', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon());
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2, { activo: false }));
    await expect(service.asignar(10, { custodioId: 2, tipo: 'ASIGNACION' })).rejects.toMatchObject({ code: 'custodio_invalido' });
  });
});

describe('asignarMultiple', () => {
  test('asigna los que se pueden y devuelve aparte los que no', async () => {
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2));
    prisma.activoFijo.findMany.mockResolvedValue([
      activoCon({ id: 1, codigo: 'A-1' }),
      activoCon({ id: 2, codigo: 'A-2', estado: 'EN_SALIDA' }),
      activoCon({ id: 3, codigo: 'A-3', estado: 'BAJA' }),
    ]);

    const r = await service.asignarMultiple({ activoIds: [1, 2, 3, 99], custodioId: 2, tipo: 'ASIGNACION' });

    expect(r.asignados).toBe(1);
    expect(r.omitidos).toEqual([
      { id: 2, codigo: 'A-2', motivo: 'Está en estado EN_SALIDA' },
      { id: 3, codigo: 'A-3', motivo: 'Está en estado BAJA' },
      { id: 99, codigo: null, motivo: 'No existe' },
    ]);
    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(1);
  });

  test('exige al menos un activo', async () => {
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2));
    await expect(service.asignarMultiple({ activoIds: [], custodioId: 2, tipo: 'ASIGNACION' })).rejects.toMatchObject({ status: 400 });
  });
});

describe('salidas', () => {
  test('el comprobante conserva al custodio de la salida después de transferir el bien', async () => {
    const transferencia = new Date('2026-10-03T12:00:00Z');
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({
      asignaciones: [
        vigente({ custodioId: 2, custodio: custodio(2), fechaAsignacion: transferencia }),
        vigente({ fechaAsignacion: new Date('2026-09-01'), fechaDevolucion: transferencia }),
      ],
      salidas: [{ fechaSalida: new Date('2026-10-01'), fechaRetornoReal: new Date('2026-10-02') }],
    }));
    const ficha = await service.obtener(10);
    expect(ficha.custodio.id).toBe(2);
    expect(ficha.salidas[0].activo.custodio.id).toBe(1);
  });
  test('la salida deja al activo EN_SALIDA sin cambiar de custodio y recuerda su estado', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ estado: 'TRANSFERENCIA', asignaciones: [vigente()] }));
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'kdu' });
    tx.activoSalida.create.mockImplementation(async ({ data }) => ({ id: 1, ...data }));

    const s = await service.registrarSalida(10, { motivo: 'CALIBRACION', destino: 'Taller', fechaRetornoEstimada: '2026-10-05' }, { usuarioId: 5 });

    expect(tx.activoSalida.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ estadoAnterior: 'TRANSFERENCIA', registradoPor: 'kdu', fechaRetornoEstimada: new Date('2026-10-05T00:00:00.000Z') }),
    });
    expect(tx.activoFijo.update).toHaveBeenCalledWith({ where: { id: 10, estado: 'TRANSFERENCIA', zonaId: 1 }, data: { estado: 'EN_SALIDA' } });
    expect(tx.activoAsignacion.update).not.toHaveBeenCalled();
    expect(tx.activoAsignacion.create).not.toHaveBeenCalled();
    expect(s.abierta).toBe(true);
  });

  test('exige motivo válido y destino', async () => {
    await expect(service.registrarSalida(10, { motivo: 'PASEO', destino: 'x' })).rejects.toMatchObject({ status: 400 });
    await expect(service.registrarSalida(10, { motivo: 'OTRO', destino: '  ' })).rejects.toMatchObject({ status: 400 });
  });

  test('no saca un activo que ya salió', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ estado: 'EN_SALIDA' }));
    await expect(service.registrarSalida(10, { motivo: 'OTRO', destino: 'x' })).rejects.toMatchObject({ code: 'estado_invalido' });
  });

  test('el retorno restaura el estado anterior', async () => {
    prisma.activoSalida.findUnique.mockResolvedValue({ id: 4, activoId: 10, estadoAnterior: 'TRANSFERENCIA', fechaRetornoReal: null, activo: activoCon() });
    tx.activoSalida.update.mockResolvedValue({ id: 4, activoId: 10, estadoAnterior: 'TRANSFERENCIA', fechaRetornoReal: new Date() });

    const s = await service.registrarRetorno(4);

    expect(tx.activoFijo.update).toHaveBeenCalledWith({ where: { id: 10 }, data: { estado: 'TRANSFERENCIA' } });
    expect(s.abierta).toBe(false);
  });

  test('sin estado anterior (datos viejos) vuelve a ASIGNACION', async () => {
    prisma.activoSalida.findUnique.mockResolvedValue({ id: 4, activoId: 10, estadoAnterior: null, fechaRetornoReal: null, activo: activoCon() });
    tx.activoSalida.update.mockResolvedValue({ id: 4, activoId: 10, fechaRetornoReal: new Date() });
    await service.registrarRetorno(4);
    expect(tx.activoFijo.update).toHaveBeenCalledWith({ where: { id: 10 }, data: { estado: 'ASIGNACION' } });
  });

  test('un retorno ya registrado no se repite', async () => {
    prisma.activoSalida.findUnique.mockResolvedValue({ id: 4, activoId: 10, fechaRetornoReal: new Date() });
    await expect(service.registrarRetorno(4)).rejects.toMatchObject({ status: 409 });
    expect(tx.activoFijo.update).not.toHaveBeenCalled();
  });
});

describe('baja', () => {
  test('marca BAJA con fecha y motivo', async () => {
    prisma.activoFijo.findUnique
      .mockResolvedValueOnce(activoCon())
      .mockResolvedValueOnce(activoCon({ estado: 'BAJA', fechaBaja: new Date(), motivoBaja: 'obsoleto' }));
    const a = await service.darDeBaja(10, { motivo: ' obsoleto ' });
    expect(prisma.activoFijo.update).toHaveBeenCalledWith({
      where: { id: 10, estado: 'ASIGNACION', zonaId: 1 },
      data: { estado: 'BAJA', fechaBaja: expect.any(Date), motivoBaja: 'obsoleto' },
    });
    expect(a.estado).toBe('BAJA');
  });

  test('no da de baja un activo fuera de la institución ni uno ya dado de baja', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ estado: 'EN_SALIDA' }));
    await expect(service.darDeBaja(10)).rejects.toThrow(/registre primero su retorno/);
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ estado: 'BAJA' }));
    await expect(service.darDeBaja(10)).rejects.toThrow(/ya está dado de baja/);
    expect(prisma.activoFijo.update).not.toHaveBeenCalled();
  });
});

describe('alta', () => {
  const datos = { codigo: ' 11-9999 ', nombre: 'SILLA', categoriaId: 1, zonaId: 1 };

  test('queda NUEVA_ADQUISICION y se asigna al custodio del área ACTIVOS FIJOS', async () => {
    prisma.activoCustodio.findFirst.mockResolvedValue(custodio(9, { area: { nombre: 'ACTIVOS FIJOS' } }));
    tx.activoFijo.create.mockResolvedValue({ id: 50 });
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ id: 50, estado: 'NUEVA_ADQUISICION' }));

    const r = await service.crear(datos, { usuarioId: 5 });

    expect(tx.activoFijo.create).toHaveBeenCalledWith({ data: expect.objectContaining({ codigo: '11-9999', estado: 'NUEVA_ADQUISICION', calidad: 'REGULAR' }) });
    expect(tx.activoAsignacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ activoId: 50, custodioId: 9, observaciones: 'Asignación automática por alta de nuevo activo' }),
    });
    expect(r.advertencia).toBeNull();
  });

  test('sin custodio en ACTIVOS FIJOS se crea igual pero avisa', async () => {
    prisma.activoCustodio.findFirst.mockResolvedValue(null);
    tx.activoFijo.create.mockResolvedValue({ id: 51 });
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ id: 51 }));

    const r = await service.crear(datos);

    expect(tx.activoAsignacion.create).not.toHaveBeenCalled();
    expect(r.advertencia).toMatch(/sin custodio/);
  });

  test('un código repetido responde 409', async () => {
    prisma.activoCustodio.findFirst.mockResolvedValue(null);
    prisma.$transaction.mockRejectedValueOnce(Object.assign(new Error('unique'), { code: 'P2002' }));
    await expect(service.crear(datos)).rejects.toMatchObject({ status: 409, code: 'duplicado' });
  });

  test('faltan datos → 400 con todos los errores', async () => {
    await expect(service.crear({ nombre: 'X' })).rejects.toMatchObject({ status: 400, message: expect.stringContaining('codigo es requerido') });
  });
});

describe('baja de custodio y eliminación de activo', () => {
  test('un activo con historial no se elimina', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon());
    prisma.activoAsignacion.count.mockResolvedValue(3);
    prisma.activoSalida.count.mockResolvedValue(0);
    await expect(service.eliminar(10)).rejects.toMatchObject({ code: 'en_uso' });
    expect(tx.activoFijo.delete).not.toHaveBeenCalled();
  });

  test('el custodio con activos a su cargo no se quita', async () => {
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(1));
    prisma.activoAsignacion.count.mockResolvedValueOnce(2);
    await expect(service.eliminarCustodio(1)).rejects.toMatchObject({ status: 409 });
  });
});

describe('acceso del custodio', () => {
  test('sólo ve la ficha de un activo que tiene a su cargo', async () => {
    const ficha = activoCon({ asignaciones: [vigente({ custodioId: 1 })], salidas: [] });
    prisma.activoFijo.findUnique.mockResolvedValue(ficha);
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2)); // el usuario es otro custodio
    await expect(service.obtener(10, { usuario: { id: 8, rolCodigo: 'custodio_activos' } })).rejects.toMatchObject({ status: 403 });

    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(1));
    const ok = await service.obtener(10, { usuario: { id: 8, rolCodigo: 'custodio_activos' } });
    expect(ok.custodio.id).toBe(1);
  });

  test('el encargado ve cualquier ficha', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ asignaciones: [vigente()], salidas: [] }));
    const ok = await service.obtener(10, { usuario: { id: 3, rolCodigo: 'encargado_activos' } });
    expect(ok.id).toBe(10);
    expect(prisma.activoCustodio.findUnique).not.toHaveBeenCalled();
  });
});

describe('fotos', () => {
  test('una descarga genérica no elude el control de custodia y zona', async () => {
    const { conSolicitud } = require('../../middleware/contexto-solicitud');
    prisma.archivoAdjunto.findUnique.mockResolvedValue({ id: 1, entidadTipo: 'activo_fijo', entidadId: 10, ruta: 'foto.jpg' });
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon());
    const usuario = { id: 8, rolCodigo: 'encargado_activos' };
    await conSolicitud({ usuario }, async () => {
      await expect(archivos.obtenerRuta(1)).rejects.toMatchObject({ status: 403 });
      await expect(service.obtenerFoto(1, { usuario })).resolves.toHaveProperty('rutaAbsoluta');
    });
  });
  test('la galería combina portada, intervalo inclusivo en Bolivia y zonas autorizadas', async () => {
    prisma.archivoAdjunto.groupBy = jest.fn().mockResolvedValue([{ entidadId: 10, _min: { id: 42 } }]);
    prisma.activoFijo.count.mockResolvedValueOnce(1);
    prisma.activoFijo.findMany.mockResolvedValueOnce([activoCon()]);
    const filtro = { fotos: 'con', desde: '2026-09-01', hasta: '2026-09-01' };
    const r = await service.listar(filtro, { alcance: { zonaIds: [1] } });
    expect(r.items[0].fotoId).toBe(42);
    expect(prisma.activoFijo.count).toHaveBeenCalledWith({ where: {
      id: { in: [10] }, zonaId: { in: [1] },
      fechaAlta: { gte: new Date('2026-09-01T04:00:00Z'), lt: new Date('2026-09-02T04:00:00Z') },
    } });
    await expect(service.listar({ desde: '2026-02-30' })).rejects.toMatchObject({ status: 400 });
  });
  const fs = require('fs');
  const archivos = require('../archivos/archivos.service');

  beforeEach(() => {
    prisma.archivoAdjunto = { count: jest.fn(), findUnique: jest.fn() };
    jest.spyOn(fs.promises, 'unlink').mockResolvedValue();
    jest.spyOn(archivos, 'subir').mockResolvedValue({ id: 1 });
    jest.spyOn(archivos, 'eliminar').mockResolvedValue();
    jest.spyOn(archivos, 'listar').mockResolvedValue([]);
  });
  afterEach(() => jest.restoreAllMocks());

  const jpg = { path: '/tmp/x.jpg', mimetype: 'image/jpeg', originalname: 'x.jpg', filename: 'x.jpg', size: 10 };

  test('guarda la foto como archivo adjunto del activo', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon());
    prisma.archivoAdjunto.count.mockResolvedValue(0);
    await service.subirFoto(10, jpg, { usuarioId: 5 });
    expect(archivos.subir).toHaveBeenCalledWith({ entidadTipo: 'activo_fijo', entidadId: 10, subidoPor: 5, archivo: jpg }, true);
  });

  test('rechaza lo que no es imagen y borra el archivo que dejó multer', async () => {
    await expect(service.subirFoto(10, { ...jpg, mimetype: 'application/pdf' })).rejects.toMatchObject({ status: 400 });
    expect(fs.promises.unlink).toHaveBeenCalledWith('/tmp/x.jpg');
    expect(archivos.subir).not.toHaveBeenCalled();
  });

  test('un activo admite hasta 10 fotos', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon());
    prisma.archivoAdjunto.count.mockResolvedValue(10);
    await expect(service.subirFoto(10, jpg)).rejects.toMatchObject({ status: 409 });
    expect(fs.promises.unlink).toHaveBeenCalled();
  });

  test('no se puede ver ni borrar un adjunto que no es foto de activo', async () => {
    prisma.archivoAdjunto.findUnique.mockResolvedValue({ id: 9, entidadTipo: 'consulta', entidadId: 1 });
    await expect(service.eliminarFoto(9)).rejects.toMatchObject({ status: 404 });
    await expect(service.obtenerFoto(9, {})).rejects.toMatchObject({ status: 404 });
    expect(archivos.eliminar).not.toHaveBeenCalled();
  });

  test('el custodio sólo ve las fotos de lo que tiene a su cargo', async () => {
    prisma.activoFijo.findUnique.mockResolvedValue(activoCon({ asignaciones: [vigente({ custodioId: 1 })] }));
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2));
    await expect(service.listarFotos(10, { usuario: { id: 8, rolCodigo: 'custodio_activos' } })).rejects.toMatchObject({ status: 403 });
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(1));
    await expect(service.listarFotos(10, { usuario: { id: 8, rolCodigo: 'custodio_activos' } })).resolves.toEqual([]);
  });
});

// ── Devolución al encargado de Activos Fijos ─────────────────────────
const encargado = (extra = {}) => custodio(9, { nombre: 'Valdemar', apellido: 'Irahola', cargo: 'Encargado de Activos fijos', area: { nombre: 'ACTIVOS FIJOS' }, ...extra });

describe('asignar con devolución automática', () => {
  beforeEach(() => {
    prisma.activoCustodio.findMany.mockResolvedValue([encargado()]);
  });

  test('si lo tenía alguien de otra área, primero vuelve a Activos Fijos y de ahí pasa al nuevo custodio', async () => {
    prisma.activoFijo.findUnique
      .mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] }))
      .mockResolvedValueOnce(activoCon({ estado: 'TRANSFERENCIA' }));
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2, { nombre: 'Luis', area: { nombre: 'SISTEMAS' } }));

    const r = await service.asignar(10, { custodioId: 2, tipo: 'TRANSFERENCIA' }, { usuarioId: 5 });

    expect(tx.activoAsignacion.update).toHaveBeenCalledWith({ where: { id: 77 }, data: { fechaDevolucion: expect.any(Date) } });
    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(2);
    expect(tx.activoAsignacion.create).toHaveBeenNthCalledWith(1, {
      data: expect.objectContaining({
        custodioId: 9, custodioAnterior: 'Ana Rojas - FARMACIA', tipo: 'DEVOLUCION', fechaDevolucion: expect.any(Date), usuarioId: 5,
      }),
    });
    expect(tx.activoAsignacion.create).toHaveBeenNthCalledWith(2, {
      data: expect.objectContaining({ custodioId: 2, custodioAnterior: 'Valdemar Irahola - ACTIVOS FIJOS', tipo: 'TRANSFERENCIA' }),
    });
    expect(r.devolucion).toMatchObject({ activoId: 10, codigo: '11-0001', de: { id: 1 }, a: { id: 9 } });
    expect(r.advertencia).toBeNull();
  });

  test('no hay devolución intermedia si ya lo tiene Activos Fijos', async () => {
    prisma.activoFijo.findUnique
      .mockResolvedValueOnce(activoCon({ asignaciones: [vigente({ custodio: encargado() })] }))
      .mockResolvedValueOnce(activoCon());
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2));

    const r = await service.asignar(10, { custodioId: 2, tipo: 'ASIGNACION' });

    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(1);
    expect(tx.activoAsignacion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ custodioAnterior: 'Valdemar Irahola - ACTIVOS FIJOS', tipo: 'ASIGNACION' }) });
    expect(r.devolucion).toBeNull();
  });

  test('no hay devolución intermedia si el destino ya es Activos Fijos', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] })).mockResolvedValueOnce(activoCon());
    prisma.activoCustodio.findUnique.mockResolvedValue(encargado());

    const r = await service.asignar(10, { custodioId: 9, tipo: 'ASIGNACION' });

    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(1);
    expect(r.devolucion).toBeNull();
  });

  test('sin encargado en Activos Fijos transfiere igual pero avisa', async () => {
    prisma.activoCustodio.findMany.mockResolvedValue([]);
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] })).mockResolvedValueOnce(activoCon());
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2, { area: { nombre: 'SISTEMAS' } }));

    const r = await service.asignar(10, { custodioId: 2, tipo: 'TRANSFERENCIA' });

    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(1);
    expect(r.devolucion).toBeNull();
    expect(r.advertencia).toMatch(/ACTIVOS FIJOS/);
  });

  test('asignación múltiple: devuelve una devolución por cada activo que tenía custodio fuera de Activos Fijos', async () => {
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(2, { area: { nombre: 'SISTEMAS' } }));
    prisma.activoFijo.findMany.mockResolvedValue([
      activoCon({ id: 1, codigo: 'A-1', asignaciones: [vigente({ id: 71 })] }),
      activoCon({ id: 2, codigo: 'A-2', asignaciones: [vigente({ id: 72, custodio: encargado() })] }),
      activoCon({ id: 3, codigo: 'A-3', asignaciones: [] }),
    ]);

    const r = await service.asignarMultiple({ activoIds: [1, 2, 3], custodioId: 2, tipo: 'ASIGNACION' });

    expect(r.asignados).toBe(3);
    expect(r.devoluciones).toHaveLength(1);
    expect(r.devoluciones[0]).toMatchObject({ codigo: 'A-1', de: { id: 1 }, a: { id: 9 } });
    // 3 asignaciones nuevas + 1 devolución intermedia
    expect(tx.activoAsignacion.create).toHaveBeenCalledTimes(4);
  });
});

describe('devolver', () => {
  beforeEach(() => {
    prisma.activoCustodio.findMany.mockResolvedValue([encargado()]);
  });

  test('pasa el activo al encargado con estado DEVUELTO y deja constancia de quién lo entregó', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] })).mockResolvedValueOnce(activoCon({ estado: 'DEVUELTO' }));

    const r = await service.devolver(10, { observaciones: 'ya no lo usa' }, { usuarioId: 5 });

    expect(tx.activoAsignacion.update).toHaveBeenCalledWith({ where: { id: 77 }, data: { fechaDevolucion: expect.any(Date) } });
    expect(tx.activoAsignacion.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ custodioId: 9, custodioAnterior: 'Ana Rojas - FARMACIA', tipo: 'DEVOLUCION', observaciones: 'ya no lo usa', usuarioId: 5 }),
    });
    expect(tx.activoFijo.update).toHaveBeenCalledWith({ where: { id: 10, estado: 'ASIGNACION', zonaId: 1 }, data: { estado: 'DEVUELTO', fechaTransferencia: expect.any(Date) } });
    expect(r.devolucion).toMatchObject({ de: { id: 1 }, a: { id: 9 } });
  });

  test('rechaza lo que ya está en Activos Fijos, lo que no tiene custodio y lo dado de baja', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente({ custodio: encargado() })] }));
    await expect(service.devolver(10)).rejects.toMatchObject({ status: 409, code: 'ya_devuelto' });

    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [] }));
    await expect(service.devolver(10)).rejects.toMatchObject({ status: 409, code: 'sin_custodio' });

    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ estado: 'BAJA' }));
    await expect(service.devolver(10)).rejects.toMatchObject({ status: 409, code: 'estado_invalido' });
    expect(tx.activoAsignacion.create).not.toHaveBeenCalled();
  });

  test('sin encargado disponible no devuelve', async () => {
    prisma.activoCustodio.findMany.mockResolvedValue([]);
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] }));
    await expect(service.devolver(10)).rejects.toMatchObject({ status: 409, code: 'sin_encargado' });
  });

  test('el encargado indicado debe ser de Activos Fijos', async () => {
    prisma.activoFijo.findUnique.mockResolvedValueOnce(activoCon({ asignaciones: [vigente()] }));
    prisma.activoCustodio.findUnique.mockResolvedValue(custodio(4, { area: { nombre: 'FARMACIA' } }));
    await expect(service.devolver(10, { encargadoId: 4 })).rejects.toMatchObject({ status: 400, code: 'encargado_invalido' });
  });
});
