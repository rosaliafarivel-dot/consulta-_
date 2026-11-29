jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  afiliacion: {
    findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(),
    create: jest.fn(), update: jest.fn(),
  },
  auditoriaAfiliacion: { create: jest.fn(), createMany: jest.fn() },
  usuario: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const service = require('./afiliaciones.service');

const vigenteActual = {
  id: 1, personaId: 1, estado: 'ACTIVA', empleadorId: 2, condicion: 'TRABAJADOR',
  enteGestor: 'CNS', regional: 'La Paz', fechaInicio: new Date('2020-03-01'), fechaFin: null,
};

describe('afiliaciones.service', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
    prisma.persona.findUnique.mockResolvedValue({ id: 1 });
    // $transaction recibe un arreglo de promesas y las resuelve en orden.
    prisma.$transaction.mockImplementation((ops) => Promise.all(ops));
  });

  it('un TRABAJADOR no puede afiliarse sin entidad empleadora', async () => {
    await expect(service.crear({
      personaId: 1, enteGestor: 'CNS', condicion: 'TRABAJADOR', fechaInicio: '2026-01-01',
    })).rejects.toMatchObject({ status: 400, code: 'empleador_requerido' });
  });

  it('un RENTISTA sí puede afiliarse sin empleador', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(null);
    prisma.afiliacion.create.mockResolvedValue({ ...vigenteActual, condicion: 'RENTISTA', empleadorId: null });
    await service.crear({ personaId: 1, enteGestor: 'CNS', condicion: 'RENTISTA', fechaInicio: '2026-01-01' });
    expect(prisma.afiliacion.create).toHaveBeenCalled();
  });

  it('no permite dos afiliaciones vigentes a la vez', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(vigenteActual);
    await expect(service.crear({
      personaId: 1, enteGestor: 'CNS', condicion: 'TRABAJADOR', empleadorId: 3, fechaInicio: '2026-01-01',
    })).rejects.toMatchObject({ status: 409, code: 'afiliacion_vigente_existente' });
  });

  it.each(['TRABAJADOR', 'RENTISTA', 'DERECHOHABIENTE'])('conserva condición, empleador y número patronal informados para %s', async condicion => {
    prisma.afiliacion.findFirst.mockResolvedValue(null);
    prisma.afiliacion.create.mockImplementation(async ({ data }) => ({ ...data, id: 9, fechaFin: null }));
    const resultado = await service.crear({ personaId: 1, enteGestor: 'CNS', condicion, empleadorId: '3', numeroPatronal: ' 001-ABC ', fechaInicio: '2026-11-12' });
    expect(resultado).toMatchObject({ condicion, empleadorId: 3, numeroPatronal: '001-ABC' });
  });

  it('conserva el número patronal al cambiar de empleador si no se informa otro', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue({ ...vigenteActual, numeroPatronal: '001-ABC' });
    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, fechaFin: new Date('2026-08-31') });
    prisma.afiliacion.create.mockImplementation(async ({ data }) => ({ ...data, id: 2, fechaFin: null }));
    await service.cambiarEmpleador(1, { empleadorId: 3, fechaInicio: '2026-09-01' });
    expect(prisma.afiliacion.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ numeroPatronal: '001-ABC' }) }));
  });

  it('el cambio de empleador CIERRA la fila anterior y abre otra, sin sobrescribir', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(vigenteActual);
    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, fechaFin: new Date('2026-08-31'), estado: 'INACTIVA' });
    prisma.afiliacion.create.mockResolvedValue({
      ...vigenteActual, id: 2, empleadorId: 3, fechaInicio: new Date('2026-09-01'), fechaFin: null,
    });

    await service.cambiarEmpleador(1, { empleadorId: 3, fechaInicio: '2026-09-01', motivo: 'Traslado' });

    // La anterior se cierra...
    expect(prisma.afiliacion.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 1 },
      data: expect.objectContaining({ estado: 'INACTIVA' }),
    }));
    const cierre = prisma.afiliacion.update.mock.calls[0][0].data;
    expect(cierre.fechaFin).toBeInstanceOf(Date);
    // ...y se abre una nueva; el empleador NO se reescribe sobre la vieja.
    expect(prisma.afiliacion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ empleadorId: 3, estado: 'ACTIVA' }),
    }));
  });

  it('rechaza un cambio de empleador que empiece antes de la afiliación vigente', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(vigenteActual);
    await expect(service.cambiarEmpleador(1, { empleadorId: 3, fechaInicio: '2019-01-01' }))
      .rejects.toMatchObject({ status: 400, code: 'fecha_invalida' });
  });

  it('desafiliar exige motivo y cierra la fila en vez de borrarla', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(vigenteActual);
    await expect(service.desafiliar(1, {})).rejects.toMatchObject({ status: 400, code: 'motivo_requerido' });

    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, estado: 'DESAFILIADA', fechaFin: new Date() });
    await service.desafiliar(1, { motivo: 'Retiro' });
    expect(prisma.afiliacion.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'DESAFILIADA', motivo: 'Retiro' }),
    }));
  });
});

describe('afiliaciones.service — corrección de la vigente', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
  });

  it('corrige sólo los campos descriptivos e ignora los que definen el período', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue(vigenteActual);
    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, cargo: 'PORTERO' });

    await service.actualizar(1, {
      cargo: 'Portero',
      empleadorId: 99,          // se ignora: exige cambiarEmpleador
      condicion: 'RENTISTA',    // se ignora: abre otro período
      fechaInicio: '2019-01-01' // se ignora: define el período
    }, {});

    // El cargo se guarda en mayúsculas, como el resto de los datos impresos.
    expect(prisma.afiliacion.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { cargo: 'PORTERO' },
    }));
  });

  it('vacía un campo opcional a null en vez de guardar cadena vacía', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue(vigenteActual);
    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, regional: null });

    await service.actualizar(1, { regional: '' }, {});

    expect(prisma.afiliacion.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { regional: null },
    }));
  });

  it('no deja vaciar el ente gestor', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue(vigenteActual);
    await expect(service.actualizar(1, { enteGestor: '' }, {}))
      .rejects.toMatchObject({ status: 400 });
  });

  it('una afiliación cerrada es historial y no se modifica', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue({ ...vigenteActual, fechaFin: new Date('2024-01-01') });
    await expect(service.actualizar(1, { cargo: 'Portero' }, {}))
      .rejects.toMatchObject({ status: 409, code: 'afiliacion_cerrada' });
    expect(prisma.afiliacion.update).not.toHaveBeenCalled();
  });

  it('sin campos corregibles no escribe nada', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue(vigenteActual);
    await service.actualizar(1, { empleadorId: 99 }, {});
    expect(prisma.afiliacion.update).not.toHaveBeenCalled();
  });
});

describe('condición DERECHOHABIENTE y el detalle de OTROS', () => {
  const alta = (extra = {}) => ({
    personaId: 1, enteGestor: 'CNS', fechaInicio: '2026-01-01', ...extra,
  });
  const datosCreados = () => prisma.afiliacion.create.mock.calls[0][0].data;
  const datosEditados = () => prisma.afiliacion.update.mock.calls[0][0].data;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
    prisma.persona.findUnique.mockResolvedValue({ id: 1, nombres: 'Ruth' });
    prisma.afiliacion.findFirst.mockResolvedValue(null);
    prisma.afiliacion.findUnique.mockResolvedValue({ ...vigenteActual, condicion: 'OTROS' });
    prisma.afiliacion.create.mockImplementation(async ({ data }) => ({ ...vigenteActual, ...data }));
    prisma.afiliacion.update.mockImplementation(async ({ data }) => ({ ...vigenteActual, ...data }));
  });

  it('DERECHOHABIENTE es una condición válida y no necesita empleador', async () => {
    const r = await service.crear(alta({ condicion: 'DERECHOHABIENTE' }));
    expect(r.condicion).toBe('DERECHOHABIENTE');
    expect(datosCreados().condicionDetalle).toBeNull();
  });

  it('OTROS sin detalle se rechaza', async () => {
    await expect(service.crear(alta({ condicion: 'OTROS' })))
      .rejects.toMatchObject({ status: 400, code: 'detalle_requerido' });
    await expect(service.crear(alta({ condicion: 'OTROS', condicionDetalle: '   ' })))
      .rejects.toMatchObject({ status: 400, code: 'detalle_requerido' });
  });

  it('OTROS con detalle lo guarda', async () => {
    await service.crear(alta({ condicion: 'OTROS', condicionDetalle: 'Becario de investigación' }));
    expect(datosCreados().condicionDetalle).toBe('Becario de investigación');
  });

  it('el detalle se descarta en cualquier condición que no sea OTROS', async () => {
    await service.crear(alta({ condicion: 'TRABAJADOR', empleadorId: 2, condicionDetalle: 'colado' }));
    expect(datosCreados().condicionDetalle).toBeNull();
  });

  it('sigue exigiendo empleador al TRABAJADOR', async () => {
    await expect(service.crear(alta({ condicion: 'TRABAJADOR' })))
      .rejects.toMatchObject({ code: 'empleador_requerido' });
  });

  it('una condición inventada se rechaza nombrando las válidas', async () => {
    await expect(service.crear(alta({ condicion: 'JUBILADO' })))
      .rejects.toMatchObject({ code: 'condicion_invalida' });
  });

  it('el detalle se puede corregir sin abrir un período nuevo', async () => {
    await service.actualizar(1, { condicionDetalle: 'Becario, convenio 2026' });
    expect(datosEditados().condicionDetalle).toBe('Becario, convenio 2026');
  });

  it('no se puede vaciar el detalle de una afiliación OTROS', async () => {
    await expect(service.actualizar(1, { condicionDetalle: '  ' }))
      .rejects.toMatchObject({ status: 400, code: 'detalle_requerido' });
  });

  it('no se acepta un detalle si la afiliación no es OTROS', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue({ ...vigenteActual, condicion: 'RENTISTA' });
    await expect(service.actualizar(1, { condicionDetalle: 'algo' }))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });

  it('la condición sigue sin ser corregible desde acá', async () => {
    await service.actualizar(1, { condicion: 'TRABAJADOR', condicionDetalle: 'Becario' });
    expect(datosEditados()).not.toHaveProperty('condicion');
  });

  it('se devuelve en la respuesta', async () => {
    const r = await service.crear(alta({ condicion: 'OTROS', condicionDetalle: 'Becario' }));
    expect(r.condicionDetalle).toBe('Becario');
  });
});

describe('total ganado', () => {
  const alta = (extra = {}) => ({
    personaId: 1, enteGestor: 'CNS', condicion: 'TRABAJADOR', empleadorId: 2,
    fechaInicio: '2026-01-01', ...extra,
  });
  const datosCreados = () => prisma.afiliacion.create.mock.calls[0][0].data;
  const datosEditados = () => prisma.afiliacion.update.mock.calls[0][0].data;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
    prisma.persona.findUnique.mockResolvedValue({ id: 1, nombres: 'Ruth' });
    prisma.afiliacion.findFirst.mockResolvedValue(null);
    prisma.afiliacion.findUnique.mockResolvedValue({ ...vigenteActual });
    prisma.afiliacion.create.mockImplementation(async ({ data }) => ({ ...vigenteActual, ...data }));
    prisma.afiliacion.update.mockImplementation(async ({ data }) => ({ ...vigenteActual, ...data }));
  });

  it('se guarda con dos decimales', async () => {
    await service.crear(alta({ totalGanado: 4500.678 }));
    expect(datosCreados().totalGanado).toBe(4500.68);
  });

  it('en blanco es null: "no declarado" no es "gana cero"', async () => {
    await service.crear(alta({ totalGanado: '' }));
    expect(datosCreados().totalGanado).toBeNull();
    await service.crear(alta({}));
    expect(prisma.afiliacion.create.mock.calls[1][0].data.totalGanado).toBeNull();
  });

  it('cero sí es un monto válido y se guarda', async () => {
    await service.crear(alta({ totalGanado: 0 }));
    expect(datosCreados().totalGanado).toBe(0);
  });

  it('rechaza un monto negativo o que no sea número', async () => {
    await expect(service.crear(alta({ totalGanado: -1 })))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
    await expect(service.crear(alta({ totalGanado: 'mucho' })))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });

  it('se corrige sin abrir un período nuevo: el sueldo sube y la afiliación es la misma', async () => {
    await service.actualizar(1, { totalGanado: 5200 });
    expect(datosEditados().totalGanado).toBe(5200);
    expect(datosEditados()).not.toHaveProperty('condicion');
  });

  it('se puede dejar sin declarar en una corrección', async () => {
    await service.actualizar(1, { totalGanado: '' });
    expect(datosEditados().totalGanado).toBeNull();
  });

  it('sale como número, no como Decimal', async () => {
    prisma.afiliacion.findUnique.mockResolvedValue({ ...vigenteActual, totalGanado: '4500.50' });
    const r = await service.actualizar(1, { totalGanado: 4500.5 });
    expect(r.totalGanado).toBe(4500.5);
  });

  it('una afiliación sin sueldo declarado lo devuelve como null', async () => {
    prisma.afiliacion.update.mockResolvedValue({ ...vigenteActual, totalGanado: null });
    const r = await service.actualizar(1, { totalGanado: '' });
    expect(r.totalGanado).toBeNull();
  });
});
