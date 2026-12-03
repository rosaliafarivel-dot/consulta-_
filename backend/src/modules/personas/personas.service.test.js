jest.mock('../../config/prisma-client', () => ({
  $transaction: jest.fn(),
  persona: { findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn(), count: jest.fn() },
  auditoriaAfiliacion: { create: jest.fn(), createMany: jest.fn() },
  usuario: { findUnique: jest.fn() },
}));

jest.mock('../validacion-identidad/validacion-identidad.service', () => ({
  invalidarPorCambioDeDatos: jest.fn().mockResolvedValue(undefined),
}));

const prisma = require('../../config/prisma-client');
const validacionIdentidad = require('../validacion-identidad/validacion-identidad.service');
const service = require('./personas.service');
beforeEach(() => prisma.$transaction.mockImplementation(async cb => cb(prisma)));

const persona = (extra = {}) => ({
  id: 1,
  tipoDocumento: 'CI',
  numeroDocumento: '3626966',
  complemento: null,
  lugarExpedicion: 'LP',
  nombres: 'Ruth',
  primerApellido: 'Rada',
  segundoApellido: null,
  fechaNacimiento: new Date('1980-05-10T00:00:00.000Z'),
  sexo: 'F',
  estadoIdentidad: 'VALIDADO',
  afiliaciones: [],
  relacionComoBeneficiario: [],
  ...extra,
});

describe('personas.service — "sin dato" es null, no cadena vacía', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
    prisma.persona.findUnique.mockResolvedValue(persona());
    prisma.persona.findFirst.mockResolvedValue(null);
    prisma.persona.update.mockResolvedValue(persona());
    prisma.persona.findMany.mockResolvedValue([persona()]);
  });

  it('guarda como null el campo que llega en blanco', async () => {
    await service.actualizar(1, { complemento: '', telefono: '   ' }, {});
    expect(prisma.persona.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { complemento: null, telefono: null },
    }));
  });

  it('recorta los espacios de los campos con dato', async () => {
    await service.actualizar(1, { telefono: '  77012345  ' }, {});
    expect(prisma.persona.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { telefono: '77012345' },
    }));
  });

  it('una edición que no cambia nada no invalida la identidad', async () => {
    // El formulario reenvía todos los campos; los vacíos ya eran null en la base.
    await service.actualizar(1, {
      tipoDocumento: 'CI', numeroDocumento: '3626966', complemento: '',
      nombres: 'Ruth', primerApellido: 'Rada', segundoApellido: '',
      fechaNacimiento: '1980-05-10',
    }, {});
    expect(validacionIdentidad.invalidarPorCambioDeDatos).not.toHaveBeenCalled();
  });

  it('un cambio real de identidad sí la invalida', async () => {
    await service.actualizar(1, { primerApellido: 'Rada Molina' }, {});
    expect(validacionIdentidad.invalidarPorCambioDeDatos).toHaveBeenCalled();
  });

  it('guarda en mayúsculas los campos que van impresos', async () => {
    await service.actualizar(1, {
      nombres: 'ana maría', primerApellido: 'rada', segundoApellido: 'díaz', complemento: '1a',
    }, {});
    expect(prisma.persona.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { nombres: 'ANA MARÍA', primerApellido: 'RADA', segundoApellido: 'DÍAZ', complemento: '1A' },
    }));
  });

  it('normaliza los datos de contacto sin símbolos', async () => {
    await service.actualizar(1, { direccion: 'av montes 456', telefono: '77012345' }, {});
    expect(prisma.persona.update).toHaveBeenCalledWith(expect.objectContaining({
      data: { direccion: 'AV MONTES 456', telefono: '77012345' },
    }));
  });

  /**
   * Pasar "Ruth" a "RUTH" es normalizar el formato, no cambiar el nombre: si
   * contara como cambio de identidad, la primera edición de cada persona ya
   * registrada anularía su validación del SEGIP sin motivo.
   */
  it('pasar a mayúsculas no invalida la identidad', async () => {
    await service.actualizar(1, { nombres: 'ruth', primerApellido: 'rada' }, {});
    expect(validacionIdentidad.invalidarPorCambioDeDatos).not.toHaveBeenCalled();
  });

  it('pero un cambio de tilde sí es otro apellido', async () => {
    await service.actualizar(1, { primerApellido: 'RADÁ' }, {});
    expect(validacionIdentidad.invalidarPorCambioDeDatos).toHaveBeenCalled();
  });

  it('no deja vaciar un campo obligatorio', async () => {
    await expect(service.actualizar(1, { nombres: '  ' }, {}))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.persona.update).not.toHaveBeenCalled();
  });
});

describe('personas.service — búsqueda por documento', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.persona.findMany.mockResolvedValue([]);
  });

  it('sin complemento busca por documento, no por "complemento nulo"', async () => {
    prisma.persona.findMany.mockResolvedValue([persona({ complemento: '1A' })]);
    const r = await service.verificarDerechos({ numeroDocumento: '3626966' });

    expect(prisma.persona.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tipoDocumento: 'CI', numeroDocumento: '3626966' },
    }));
    // Aparece aunque tenga complemento registrado: antes era invisible.
    expect(r.encontrado).toBe(true);
    expect(r.paciente.nombreCompleto).toContain('Rada');
  });

  it('con complemento filtra exacto', async () => {
    prisma.persona.findMany.mockResolvedValue([persona({ complemento: '1A' })]);
    await service.verificarDerechos({ numeroDocumento: '3626966', complemento: '-1a' });
    expect(prisma.persona.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tipoDocumento: 'CI', numeroDocumento: '3626966', complemento: { equals: '1a', mode: 'insensitive' } },
    }));
  });

  it('un complemento en blanco equivale a no informarlo', async () => {
    prisma.persona.findMany.mockResolvedValue([persona()]);
    await service.verificarDerechos({ numeroDocumento: '3626966', complemento: '  ' });
    expect(prisma.persona.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tipoDocumento: 'CI', numeroDocumento: '3626966' },
    }));
  });

  it('si el documento da varias personas pide el complemento en vez de elegir una', async () => {
    prisma.persona.findMany.mockResolvedValue([
      persona({ id: 1, complemento: null }),
      persona({ id: 2, complemento: '1A' }),
    ]);
    const r = await service.verificarDerechos({ numeroDocumento: '3626966' });
    expect(r.encontrado).toBe(false);
    expect(r.requiereComplemento).toBe(true);
    expect(r.paciente).toBeNull();
    expect(r.coincidencias).toEqual([
      expect.objectContaining({ id: 1, complemento: null }),
      expect.objectContaining({ id: 2, complemento: '1A' }),
    ]);
    expect(r.derechos.motivo).toMatch(/complemento/);
  });

  it('sin coincidencias informa que no existe en el padrón', async () => {
    const r = await service.verificarDerechos({ numeroDocumento: '0000000' });
    expect(r.encontrado).toBe(false);
    expect(r.requiereComplemento).toBeUndefined();
    expect(r.derechos.motivo).toBe('No existe en el padrón');
  });

  it('exige el número de documento', async () => {
    await expect(service.verificarDerechos({ numeroDocumento: '   ' }))
      .rejects.toMatchObject({ status: 400, code: 'documento_requerido' });
  });
});

describe('teléfono móvil y tipo de sangre', () => {
  const datosDeCreacion = () => prisma.persona.create.mock.calls[0][0].data;
  const datosDeEdicion = () => prisma.persona.update.mock.calls[0][0].data;

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
    prisma.persona.findUnique.mockResolvedValue(persona());
    prisma.persona.findFirst.mockResolvedValue(null);
    prisma.persona.count.mockResolvedValue(0);
    prisma.persona.update.mockImplementation(async ({ data }) => persona(data));
    prisma.persona.create.mockImplementation(async ({ data }) => persona(data));
  });

  it('guarda el móvil aparte del fijo', async () => {
    await service.crear({
      nombres: 'Ruth', primerApellido: 'Rada', fechaNacimiento: '1980-05-10', sexo: 'F',
      telefono: '2123456', telefonoMovil: '71234567',
    });
    expect(datosDeCreacion().telefono).toBe('2123456');
    expect(datosDeCreacion().telefonoMovil).toBe('71234567');
  });

  it('un móvil en blanco es null, no cadena vacía', async () => {
    await service.crear({
      nombres: 'Ruth', primerApellido: 'Rada', fechaNacimiento: '1980-05-10', sexo: 'F',
      telefonoMovil: '   ',
    });
    expect(datosDeCreacion().telefonoMovil).toBeNull();
  });

  it('una edición que no menciona el móvil no lo toca', async () => {
    await service.actualizar(1, { telefono: '2999888' });
    expect(datosDeEdicion()).not.toHaveProperty('telefonoMovil');
  });

  it.each(service.GRUPOS_SANGUINEOS)('acepta el grupo %s', async (grupo) => {
    await service.actualizar(1, { grupoSanguineo: grupo });
    expect(datosDeEdicion().grupoSanguineo).toBe(grupo);
  });

  it('normaliza espacios y minúsculas: "o +" queda en "O+"', async () => {
    await service.actualizar(1, { grupoSanguineo: ' o + ' });
    expect(datosDeEdicion().grupoSanguineo).toBe('O+');
  });

  it('rechaza lo que no sea uno de los ocho grupos', async () => {
    await expect(service.actualizar(1, { grupoSanguineo: 'O positivo' }))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
    await expect(service.actualizar(1, { grupoSanguineo: 'C+' }))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });

  it('"sin dato" se guarda como null', async () => {
    await service.actualizar(1, { grupoSanguineo: '' });
    expect(datosDeEdicion().grupoSanguineo).toBeNull();
  });

  it('una edición que no menciona el grupo no lo toca', async () => {
    await service.actualizar(1, { telefono: '2999888' });
    expect(datosDeEdicion()).not.toHaveProperty('grupoSanguineo');
  });
});


describe('alta con afiliación inicial', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async cb => cb(prisma));
    prisma.persona.findFirst.mockResolvedValue(null);
    prisma.persona.count.mockResolvedValue(0);
    prisma.persona.create.mockResolvedValue(persona());
    prisma.persona.findUnique.mockResolvedValue(persona());
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
  });
  it('envía persona y afiliación a una sola escritura anidada, conservando condición y patronal', async () => {
    await service.crear({ nombres: 'Ana', primerApellido: 'Perez', fechaNacimiento: '1980-05-10', sexo: 'F',
      afiliacionInicial: { enteGestor: 'CNS', condicion: 'RENTISTA', numeroPatronal: ' 00123 ', fechaInicio: '2026-11-18' } }, {});
    expect(prisma.persona.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      afiliaciones: { create: expect.objectContaining({ condicion: 'RENTISTA', numeroPatronal: '00123' }) }
    }) });
  });
  it('si falta el empleador del trabajador no crea una persona parcial', async () => {
    await expect(service.crear({ nombres: 'Ana', primerApellido: 'Perez', fechaNacimiento: '1980-05-10', sexo: 'F',
      afiliacionInicial: { enteGestor: 'CNS', condicion: 'TRABAJADOR', fechaInicio: '2026-11-18' } }, {})).rejects.toMatchObject({ code: 'empleador_requerido' });
    expect(prisma.persona.create).not.toHaveBeenCalled();
  });
  it('busca CN sin imponer CI cuando se usa la búsqueda automática', async () => {
    prisma.persona.findMany.mockResolvedValue([persona({ tipoDocumento: 'CN', numeroDocumento: '4546878' })]);
    const r = await service.verificarDerechos({ tipoDocumento: 'AUTO', numeroDocumento: '4546878' });
    expect(prisma.persona.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { numeroDocumento: '4546878' } }));
    expect(r.paciente.tipoDocumento).toBe('CERT_NAC');
  });
});


describe('tipos de documento y fechas en el alta', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async cb => cb(prisma));
    prisma.persona.findFirst.mockResolvedValue(null); prisma.persona.count.mockResolvedValue(0);
    prisma.persona.create.mockResolvedValue(persona()); prisma.persona.findUnique.mockResolvedValue(persona());
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
  });
  it.each([['CE', 'CIE'], ['CIE', 'CIE'], ['CN', 'CERT_NAC'], ['CERT_NAC', 'CERT_NAC']])('guarda %s sin exigir expedición boliviana, normalizado como %s', async (tipo, esperado) => {
    await service.crear({ nombres: 'Ana', primerApellido: 'Perez', fechaNacimiento: '2026-01-01', sexo: 'F', tipoDocumento: tipo, numeroDocumento: '987654' }, {});
    expect(prisma.persona.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tipoDocumento: esperado, lugarExpedicion: null }) });
  });
  it.each(['2026-02-30', 'incorrecta', ''])('una fecha inválida devuelve 400, sin escribir ni producir 500: %s', async fechaNacimiento => {
    await expect(service.crear({ nombres: 'Ana', primerApellido: 'Perez', fechaNacimiento, sexo: 'F' }, {})).rejects.toMatchObject({ status: 400 });
    expect(prisma.persona.create).not.toHaveBeenCalled();
  });
  it('la auditoría de alta participa en la misma transacción', async () => {
    const fallo = new Error('auditoria'); prisma.auditoriaAfiliacion.create.mockRejectedValue(fallo);
    await expect(service.crear({ nombres: 'Ana', primerApellido: 'Perez', fechaNacimiento: '2026-01-01', sexo: 'F' }, {})).rejects.toBe(fallo);
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
