jest.mock('../../config/prisma-client', () => ({
  correlativoPatronal: { findUnique: jest.fn() },
  empresa: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./empresas.service');

const empresa = (extra = {}) => ({
  id: 1,
  razonSocial: 'Empresa Minera Nacional S.A.',
  nit: '1023456789',
  tipoEmpleador: 'PRIVADO',
  direccion: 'Av. Camacho 1234, La Paz',
  telefono: '22112233',
  sector: 'MINERIA',
  estado: 'activo',
  fechaAfiliacion: new Date('2015-02-01T00:00:00.000Z'),
  nroResolucionAsuss: null,
  fechaEmisionLicencia: null,
  representanteLegal: null,
  ...extra,
});

/** Los datos que el service le pasó a Prisma en la última escritura. */
const datosEscritos = (fn) => fn.mock.calls[0][0].data;

beforeEach(() => {
  jest.clearAllMocks();
  prisma.empresa.findUnique.mockResolvedValue(empresa());
  prisma.empresa.create.mockImplementation(async ({ data }) => empresa(data));
  prisma.empresa.update.mockImplementation(async ({ data }) => empresa(data));
});

const nueva = (extra = {}) => ({
  mpr_razon_social: 'Constructora Andina SRL',
  mpr_nit: '5566778899',
  mpr_direccion: 'Calle Sucre 45, Oruro',
  mpr_telefono: '52334455',
  mpr_sector: 'CONSTRUCCION',
  mpr_regional_patronal: '01',
  mpr_fecha_afiliacion: '2026-01-15',
  ...extra,
});

it('guarda número y zona por separado al crear y editar una empresa del rubro 999', async () => {
  const alta = await service.crear(nueva({ mpr_sector: '999', mpr_numero_direccion: ' 125-B ', mpr_zona: 'Centro' }));
  expect(alta).toMatchObject({ mpr_sector: '999', mpr_numero_direccion: '125-B', mpr_zona: 'Centro' });
  await service.actualizar(1, { mpr_numero_direccion: 'S/N', mpr_zona: '' });
  expect(datosEscritos(prisma.empresa.update)).toMatchObject({ numeroDireccion: 'S/N', zona: null });
  expect(datosEscritos(prisma.empresa.update)).not.toHaveProperty('direccion');
});

it('guarda el contacto oficial de la empresa separado del representante', async () => {
  const resultado = await service.crear(nueva({
    mpr_celular_oficial: '70112233',
    mpr_correo_oficial: 'cotizaciones@empresa.com',
    mpr_empleado_contacto: 'Ana Pérez',
    mpr_correo_representante: 'legal@empresa.com',
  }));
  expect(resultado).toMatchObject({
    mpr_celular_oficial: '70112233', mpr_correo_oficial: 'cotizaciones@empresa.com',
    mpr_empleado_contacto: 'ANA PÉREZ', mpr_correo_representante: 'legal@empresa.com',
  });
});

it('muestra el siguiente número por actividad y regional sin registrar una empresa', async () => {
  prisma.correlativoPatronal.findUnique.mockResolvedValue({ ultimo: 45 });
  await expect(service.previsualizarPatronal('730', '01')).resolves.toBe('730-01-0046');
  expect(prisma.correlativoPatronal.findUnique).toHaveBeenCalledWith({ where: { prefijo: '730-01' } });
  expect(prisma.empresa.create).not.toHaveBeenCalled();
});

it.each([['11', '011'], ['300', '300'], ['730', '730'], ['999', '999']])(
  'usa el código detallado %s en el prefijo patronal %s',
  async (codigo, prefijo) => {
    await service.crear(nueva({ mpr_sector: codigo }));
    expect(datosEscritos(prisma.empresa.create)).toMatchObject({
      sector: codigo, numeroPatronal: `${prefijo}-01-`,
    });
  }
);

it('envía el prefijo oficial para que PostgreSQL asigne y devuelva el número patronal', async () => {
  prisma.empresa.create.mockImplementationOnce(async ({ data }) => empresa({ ...data, numeroPatronal: '700-01-0046' }));
  await expect(service.crear(nueva({ mpr_sector: 'SEGUROS' }))).resolves.toMatchObject({
    mpr_numero_patronal: '700-01-0046',
  });
  expect(datosEscritos(prisma.empresa.create)).toMatchObject({ numeroPatronal: '700-01-', regionalPatronal: '01' });
});

describe('formato de los campos de empresa', () => {
  it.each([
    ['mpr_razon_social', 'Empresa 1'],
    ['mpr_razon_social', 'Empresa S.A.'],
    ['mpr_nit', '00A123'],
    ['mpr_telefono', '+59171234567'],
    ['mpr_telefono_representante', '70A11223'],
    ['mpr_seprec', '00123456;'],
    ['mpr_nro_resolucion_asuss', 'ASUSS/RA/0123;'],
  ])('rechaza un valor inválido en %s al crear o editar', async (campo, valor) => {
    await expect(service.crear(nueva({ [campo]: valor }))).rejects.toMatchObject({ status: 400 });
    await expect(service.actualizar(1, { [campo]: valor })).rejects.toMatchObject({ status: 400 });
    expect(prisma.empresa.create).not.toHaveBeenCalled();
    expect(prisma.empresa.update).not.toHaveBeenCalled();
  });

  it('conserva los ceros iniciales y los separadores admitidos en SEPREC', async () => {
    await service.crear(nueva({ mpr_razon_social: 'Compañía Íntegra', mpr_nit: '00123', mpr_seprec: 'LP-001/2026.1' }));
    expect(datosEscritos(prisma.empresa.create)).toMatchObject({
      razonSocial: 'Compañía Íntegra', nit: '00123', seprec: 'LP-001/2026.1',
    });
  });

  it('permite editar otros datos de una empresa con una razón social histórica', async () => {
    await service.actualizar(1, { mpr_razon_social: empresa().razonSocial, mpr_direccion: 'Av. Sucre' });
    expect(datosEscritos(prisma.empresa.update)).toEqual({ direccion: 'Av. Sucre' });
  });
});

describe('campos nuevos de la empresa', () => {
  it('guarda resolución, licencia y representante legal', async () => {
    await service.crear(nueva({
      mpr_tipo_empleador: 'PRIVADO',
      mpr_nro_resolucion_asuss: 'ASUSS/RA/0123/2026',
      mpr_fecha_emision_licencia: '2026-01-10',
      mpr_representante_legal: 'Juan Carlos Mamani Quispe',
    }));
    const data = datosEscritos(prisma.empresa.create);
    expect(data.nroResolucionAsuss).toBe('ASUSS/RA/0123/2026');
    expect(data.fechaEmisionLicencia).toEqual(new Date('2026-01-10'));
    expect(data.representanteLegal).toBe('JUAN CARLOS MAMANI QUISPE');
  });

  it('los devuelve en la respuesta, con la fecha como AAAA-MM-DD', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa({
      nroResolucionAsuss: 'ASUSS/RA/0123/2026',
      fechaEmisionLicencia: new Date('2026-01-10T00:00:00.000Z'),
      representanteLegal: 'Juan Carlos Mamani Quispe',
    })]);
    const [e] = await service.listar();
    expect(e.mpr_nro_resolucion_asuss).toBe('ASUSS/RA/0123/2026');
    expect(e.mpr_fecha_emision_licencia).toBe('2026-01-10');
    expect(e.mpr_representante_legal).toBe('Juan Carlos Mamani Quispe');
  });

  it('una empresa sin esos datos los devuelve como null, no como cadena vacía', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa()]);
    const [e] = await service.listar();
    expect(e.mpr_nro_resolucion_asuss).toBeNull();
    expect(e.mpr_fecha_emision_licencia).toBeNull();
    expect(e.mpr_representante_legal).toBeNull();
  });

  it('una resolución en blanco se guarda como null, no como cadena vacía', async () => {
    await service.crear(nueva({ mpr_nro_resolucion_asuss: '   ' }));
    expect(datosEscritos(prisma.empresa.create).nroResolucionAsuss).toBeNull();
  });

  it('rechaza una fecha de licencia que no es una fecha', async () => {
    await expect(service.crear(nueva({ mpr_fecha_emision_licencia: 'el martes' })))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });
});

describe('catálogo institucional de tipos de empresa', () => {
  it.each(['PRIVADO', 'PUBLICO', 'MICROEMPRESA', 'PASIVO', 'VOLUNTARIO'])('guarda %s al crear', async (tipo) => {
    await service.crear(nueva({ mpr_tipo_empleador: tipo, mpr_representante_legal: 'Ana Bozo' }));
    expect(datosEscritos(prisma.empresa.create).tipoEmpleador).toBe(tipo);
  });

  it.each(['MIXTO', 'INDEPENDIENTE', 'NO_ESPECIFICADO', ''])('rechaza %s en nuevas empresas', async (tipo) => {
    await expect(service.crear(nueva({ mpr_tipo_empleador: tipo }))).rejects.toMatchObject({ status: 400 });
    expect(prisma.empresa.create).not.toHaveBeenCalled();
  });

  it('permite conservar el tipo histórico al editar', async () => {
    prisma.empresa.findUnique.mockResolvedValue(empresa({ tipoEmpleador: 'NO_ESPECIFICADO' }));
    await service.actualizar(1, { mpr_tipo_empleador: 'NO_ESPECIFICADO', mpr_telefono: '70011223' });
    expect(datosEscritos(prisma.empresa.update).tipoEmpleador).toBe('NO_ESPECIFICADO');
  });

  it('se devuelve en la respuesta', async () => {
    prisma.empresa.findMany.mockResolvedValue([empresa({ tipoEmpleador: 'MIXTO' })]);
    const [e] = await service.listar();
    expect(e.mpr_tipo_empleador).toBe('MIXTO');
  });
});

describe('representante legal según el tipo de empleador', () => {
  it('un INDEPENDIENTE histórico no lo tiene: se guarda null aunque el cliente lo mande', async () => {
    prisma.empresa.findUnique.mockResolvedValue(empresa({ tipoEmpleador: 'INDEPENDIENTE' }));
    await service.actualizar(1, {
      mpr_tipo_empleador: 'INDEPENDIENTE',
      mpr_representante_legal: 'Alguien',
    });
    expect(datosEscritos(prisma.empresa.update).representanteLegal).toBeNull();
  });

  it('no permite reclasificar una empresa como INDEPENDIENTE', async () => {
    prisma.empresa.findUnique.mockResolvedValue(empresa({ representanteLegal: 'Elsa Rojas' }));
    await expect(service.actualizar(1, { mpr_tipo_empleador: 'INDEPENDIENTE' })).rejects.toMatchObject({ status: 400 });
    expect(prisma.empresa.update).not.toHaveBeenCalled();
  });

  it('usa el tipo guardado cuando la edición no lo manda', async () => {
    prisma.empresa.findUnique.mockResolvedValue(empresa({ tipoEmpleador: 'INDEPENDIENTE' }));
    await service.actualizar(1, { mpr_telefono: '70011223' });
    expect(datosEscritos(prisma.empresa.update).representanteLegal).toBeNull();
  });

  it('no deja vaciar el representante de una persona jurídica', async () => {
    await expect(service.actualizar(1, { mpr_representante_legal: '  ' }))
      .rejects.toMatchObject({ status: 400, code: 'datos_invalidos' });
  });

  it('una edición que no menciona el representante no lo toca', async () => {
    await service.actualizar(1, { mpr_telefono: '70011223' });
    expect(datosEscritos(prisma.empresa.update)).not.toHaveProperty('representanteLegal');
  });
});

describe('estado, constitución, SEPREC y contacto del representante', () => {
  it('guarda los campos nuevos y los devuelve con la fecha como AAAA-MM-DD', async () => {
    const r = await service.crear(nueva({
      mpr_tipo_empleador: 'PRIVADO',
      mpr_representante_legal: 'Ana Rojas',
      mpr_fecha_constitucion: '2010-05-20',
      mpr_seprec: '00123456',
      mpr_telefono_representante: '70112233',
      mpr_correo_representante: 'ana@empresa.bo',
      mpr_estado: 'baja_temporal',
    }));
    const data = datosEscritos(prisma.empresa.create);
    expect(data.fechaConstitucion).toEqual(new Date('2010-05-20'));
    expect(data.seprec).toBe('00123456');
    expect(data.estado).toBe('baja_temporal');
    expect(r.mpr_fecha_constitucion).toBe('2010-05-20');
    expect(r.mpr_correo_representante).toBe('ana@empresa.bo');
    expect(r.mpr_telefono_representante).toBe('70112233');
  });

  it('una empresa nueva queda en alta por defecto', async () => {
    await service.crear(nueva({ mpr_tipo_empleador: 'PRIVADO', mpr_representante_legal: 'Ana Rojas' }));
    expect(datosEscritos(prisma.empresa.create).estado).toBe('alta');
  });

  it('acepta los estados antiguos y los convierte', async () => {
    await service.actualizar(1, { mpr_estado: 'inactivo' });
    expect(datosEscritos(prisma.empresa.update).estado).toBe('baja');
  });

  it('rechaza un estado desconocido', async () => {
    await expect(service.actualizar(1, { mpr_estado: 'suspendida' })).rejects.toMatchObject({ status: 400 });
    expect(prisma.empresa.update).not.toHaveBeenCalled();
  });

  it.each(['sin-arroba', 'nombre@@empresa.com', 'nombre@empresa', 'nombre@.com', ['nombre@empresa.com']])('rechaza el correo inválido %j', async (correo) => {
    await expect(service.crear(nueva({ mpr_correo_representante: correo }))).rejects.toMatchObject({ status: 400 });
    await expect(service.actualizar(1, { mpr_correo_representante: correo })).rejects.toMatchObject({ status: 400 });
  });

  it('un independiente histórico no guarda contacto de representante', async () => {
    prisma.empresa.findUnique.mockResolvedValue(empresa({ tipoEmpleador: 'INDEPENDIENTE' }));
    await service.actualizar(1, {
      mpr_tipo_empleador: 'INDEPENDIENTE',
      mpr_telefono_representante: '70112233',
      mpr_correo_representante: 'ana@empresa.bo',
    });
    const data = datosEscritos(prisma.empresa.update);
    expect(data.telefonoRepresentante).toBeNull();
    expect(data.correoRepresentante).toBeNull();
  });

  it('los campos opcionales en blanco se guardan como NULL', async () => {
    await service.actualizar(1, { mpr_seprec: '  ', mpr_fecha_constitucion: '', mpr_telefono_representante: '' });
    const data = datosEscritos(prisma.empresa.update);
    expect(data.seprec).toBeNull();
    expect(data.fechaConstitucion).toBeNull();
    expect(data.telefonoRepresentante).toBeNull();
  });
});
