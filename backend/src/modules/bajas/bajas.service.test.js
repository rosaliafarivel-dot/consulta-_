jest.mock('../../config/prisma-client', () => {
  const tx = {
    baja: { create: jest.fn(), update: jest.fn() },
    afiliacion: { update: jest.fn() },
    relacionFamiliar: { update: jest.fn(), updateMany: jest.fn() },
    auditoriaAfiliacion: { create: jest.fn() },
  };
  return {
    bajaTemporalEmpleador: { findMany: jest.fn() },
    loteDesvinculacion: { findMany: jest.fn() },
    archivoAdjunto: { findFirst: jest.fn() },
    persona: { findUnique: jest.fn() },
    afiliacion: { findFirst: jest.fn(), update: jest.fn() },
    relacionFamiliar: { findFirst: jest.fn(), findMany: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
    baja: { findUnique: jest.fn(), findMany: jest.fn(), create: jest.fn(), update: jest.fn() },
    auditoriaAfiliacion: { create: jest.fn(), createMany: jest.fn() },
    usuario: { findUnique: jest.fn() },
    $transaction: jest.fn(async (fn) => fn(tx)),
    __tx: tx,
  };
});

const prisma = require('../../config/prisma-client');
const service = require('./bajas.service');
const tx = prisma.__tx;

const afiliacionVigente = {
  id: 7, personaId: 1, estado: 'ACTIVA', empleadorId: 2,
  fechaInicio: new Date('2020-03-01'), fechaFin: null,
};

const bajaGuardada = (extra = {}) => ({
  id: 50, personaId: 1, tipo: 'TITULAR', causal: 'RENUNCIA', causalDetalle: null,
  fechaHechoGenerador: new Date('2026-09-01'), fechaPresentacion: new Date('2026-09-10'),
  empresaId: 2, afiliacionId: 7, relacionId: null, mesesCotizados: 12,
  cesantiaHasta: new Date('2026-11-01'), bajaOrigenId: null, estado: 'REGISTRADA',
  observacion: null, persona: null, empresa: null, documentos: [], arrastradas: [],
  ...extra,
});

const alta = (extra = {}) => ({
  personaId: 1, causal: 'RENUNCIA',
  fechaHechoGenerador: '2026-09-01', fechaPresentacion: '2026-09-10',
  mesesCotizados: 12,
  documentos: [{ tipoDocumento: 'AVC_04' }, { tipoDocumento: 'CARTA_RENUNCIA' }],
  ...extra,
});

beforeEach(() => {
  jest.clearAllMocks();
  prisma.persona.findUnique.mockResolvedValue({ id: 1, nombres: 'Juan' });
  prisma.afiliacion.findFirst.mockResolvedValue(afiliacionVigente);
  prisma.relacionFamiliar.findMany.mockResolvedValue([]);
  prisma.relacionFamiliar.findFirst.mockResolvedValue(null);
  prisma.baja.findUnique.mockResolvedValue(bajaGuardada());
  tx.baja.create.mockResolvedValue(bajaGuardada());
  tx.baja.update.mockResolvedValue(bajaGuardada());
  tx.afiliacion.update.mockResolvedValue({});
  tx.relacionFamiliar.update.mockResolvedValue({});
});

it('incluye el día en que cumple 19 años en Bolivia, excepto con ampliación vigente', async () => {
  jest.useFakeTimers().setSystemTime(new Date('2026-12-15T02:00:00Z'));
  try {
    const hija = { id: 1, parentesco: ' Hijo / Hija ', beneficiario: { fechaNacimiento: new Date('2007-12-14') } };
    prisma.relacionFamiliar.findMany.mockResolvedValue([hija,
      { ...hija, id: 2, prorrogaEstudiosHasta: new Date('2027-04-10') }]);
    const { vencidos } = await service.vencimientos();
    expect(vencidos.map(r => r.rlf_id)).toEqual([1]);
  } finally { jest.useRealTimers(); }
});

it('separa bajas reales de empresas, titulares y beneficiarios en el Excel diario', async () => {
  const fecha = new Date('2026-09-10');
  prisma.baja.findMany.mockResolvedValue([bajaGuardada({ persona: {} }),
    bajaGuardada({ id: 51, tipo: 'BENEFICIARIO', persona: {} })]);
  prisma.bajaTemporalEmpleador.findMany.mockResolvedValue([{ id: 3, fecha }]);
  prisma.loteDesvinculacion.findMany.mockResolvedValue([{ id: 1, procesadoEn: new Date('2026-09-11T02:00:00Z') }]);
  const libro = new (require('exceljs').Workbook)();
  await libro.xlsx.load(await service.reporteCorrelativos({ gestion: 2026, mes: 9, dia: 10 }));
  expect(libro.getWorksheet('Total del día').getRow(2).values.slice(1)).toEqual(['2026-09-10', 1, 1, 1, 1, 4]);
  expect(libro.getWorksheet('Afiliados').getCell('A2').value).toBe('BAJ-2026-000050');
  expect(libro.getWorksheet('Empresas').getCell('A3').value).toBe('DES-2026-000001');
});

it('limita la exportación mensual a afiliados y no consulta empresas', async () => {
  prisma.baja.findMany.mockResolvedValue([bajaGuardada({ persona: {} })]);
  const libro = new (require('exceljs').Workbook)();
  await libro.xlsx.load(await service.reporteCorrelativos({ gestion: 2026, mes: 9, tipo: 'afiliados' }));
  expect(libro.getWorksheet('Bajas mensuales').getRow(2).values.slice(1)).toEqual(['2026-09', 1, 0, 1]);
  expect(libro.getWorksheet('Empresas')).toBeUndefined();
  expect(prisma.loteDesvinculacion.findMany).not.toHaveBeenCalled();
  expect(prisma.bajaTemporalEmpleador.findMany).not.toHaveBeenCalled();
});

describe('ampliación de prestación de servicios', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-12-07T16:00:00Z'));
    prisma.archivoAdjunto.findFirst.mockResolvedValue({ id: 4 });
    prisma.relacionFamiliar.findUnique.mockResolvedValue({
      id: 1, parentesco: 'HIJO', fechaFin: null, prorrogaEstudiosHasta: null,
      beneficiario: { fechaNacimiento: new Date('2006-09-01') },
    });
    tx.relacionFamiliar.updateMany.mockResolvedValue({ count: 1 });
  });
  afterEach(() => jest.useRealTimers());

  it.each([
    ['INSTITUTO','CERTIFICADO','2027-03-07'],
    ['PRIVADA','CERTIFICADO','2027-06-07'],
    ['PUBLICA','MATRICULA','2027-12-07'],
    ['PUBLICA','CERTIFICADO','2027-12-07'],
  ])('registra la fecha y el respaldo de %s con %s', async (institucion, tipoRespaldo, fecha) => {
    const resultado = await service.prorrogarPorEstudios(1, { institucion, tipoRespaldo, archivoId: 4, observacion: 'Presentado' });
    expect(resultado.prorrogaEstudiosHasta).toBe(fecha);
    expect(tx.auditoriaAfiliacion.create.mock.calls[0][0].data.motivo).toContain('Adjunto 4');
  });

  it('rechaza matrícula de universidad privada y adjuntos de otra relación', async () => {
    await expect(service.prorrogarPorEstudios(1,{ institucion:'PRIVADA',tipoRespaldo:'MATRICULA',archivoId:4 }))
      .rejects.toMatchObject({code:'respaldo_invalido'});
    prisma.archivoAdjunto.findFirst.mockResolvedValue(null);
    await expect(service.prorrogarPorEstudios(1,{ institucion:'PUBLICA',tipoRespaldo:'MATRICULA',archivoId:4 }))
      .rejects.toMatchObject({code:'respaldo_invalido'});
    expect(tx.relacionFamiliar.updateMany).not.toHaveBeenCalled();
  });
});

describe('requisitos documentales', () => {
  it('no deja registrar una renuncia sin el AVC-04', async () => {
    await expect(service.crear(alta({ documentos: [{ tipoDocumento: 'CARTA_RENUNCIA' }] })))
      .rejects.toMatchObject({ status: 400, code: 'requisitos_incompletos' });
    expect(tx.baja.create).not.toHaveBeenCalled();
  });

  it('con los obligatorios presentes registra y los guarda', async () => {
    await service.crear(alta());
    const data = tx.baja.create.mock.calls[0][0].data;
    expect(data.documentos.create.map((d) => d.tipoDocumento))
      .toEqual(['AVC_04', 'CARTA_RENUNCIA']);
  });

  it('una causal que no existe se rechaza', async () => {
    await expect(service.crear(alta({ causal: 'ABANDONO' })))
      .rejects.toMatchObject({ code: 'causal_invalida' });
  });

  it('el arrastre no se puede elegir a mano: lo genera el sistema', async () => {
    await expect(service.crear(alta({ causal: 'ARRASTRE_TITULAR' })))
      .rejects.toMatchObject({ code: 'causal_invalida' });
  });

  it('la causal OTRO exige detalle', async () => {
    await expect(service.crear(alta({ causal: 'OTRO', documentos: [] })))
      .rejects.toMatchObject({ code: 'detalle_requerido' });
  });
});

describe('baja del titular', () => {
  it('cierra la afiliación en la fecha del hecho y la marca DESAFILIADA', async () => {
    await service.crear(alta());
    const data = tx.afiliacion.update.mock.calls[0][0].data;
    expect(data.estado).toBe('DESAFILIADA');
    expect(data.fechaFin.toISOString().slice(0, 10)).toBe('2026-09-01');
  });

  it('escribe la cesantía en la afiliación, que es lo que miran los derechos', async () => {
    await service.crear(alta());
    const data = tx.afiliacion.update.mock.calls[0][0].data;
    expect(data.cesantiaHasta.toISOString().slice(0, 10)).toBe('2026-11-01');
  });

  it('sin los meses cotizados mínimos no concede cesantía', async () => {
    await service.crear(alta({ mesesCotizados: 1 }));
    expect(tx.afiliacion.update.mock.calls[0][0].data.cesantiaHasta).toBeNull();
  });

  it('no deja dar de baja a quien no tiene afiliación vigente', async () => {
    prisma.afiliacion.findFirst.mockResolvedValue(null);
    await expect(service.crear(alta())).rejects.toMatchObject({ code: 'sin_afiliacion_vigente' });
  });

  it('rechaza una baja anterior al inicio de la afiliación', async () => {
    await expect(service.crear(alta({ fechaHechoGenerador: '2019-01-01' })))
      .rejects.toMatchObject({ code: 'fecha_invalida' });
  });
});

describe('la baja del titular arrastra a sus beneficiarios', () => {
  beforeEach(() => {
    prisma.relacionFamiliar.findMany.mockResolvedValue([
      { id: 11, beneficiarioPersonaId: 21, titularPersonaId: 1, fechaFin: null },
      { id: 12, beneficiarioPersonaId: 22, titularPersonaId: 1, fechaFin: null },
    ]);
  });

  it('cierra cada relación vigente', async () => {
    await service.crear(alta());
    expect(tx.relacionFamiliar.update).toHaveBeenCalledTimes(2);
    expect(tx.relacionFamiliar.update.mock.calls[0][0].data.estado).toBe('BAJA');
  });

  it('deja una constancia por beneficiario, apuntando a la baja del titular', async () => {
    await service.crear(alta());
    // la primera creación es la del titular; las siguientes, las arrastradas
    const arrastradas = tx.baja.create.mock.calls.slice(1).map((c) => c[0].data);
    expect(arrastradas).toHaveLength(2);
    arrastradas.forEach((b) => {
      expect(b.causal).toBe('ARRASTRE_TITULAR');
      expect(b.tipo).toBe('BENEFICIARIO');
      expect(b.bajaOrigenId).toBe(50);
    });
    expect(arrastradas.map((b) => b.personaId)).toEqual([21, 22]);
  });

  it('les traslada la misma cesantía del titular', async () => {
    await service.crear(alta());
    const arrastrada = tx.baja.create.mock.calls[1][0].data;
    expect(arrastrada.cesantiaHasta.toISOString().slice(0, 10)).toBe('2026-11-01');
  });
});

describe('baja de un beneficiario con el titular activo', () => {
  beforeEach(() => {
    prisma.relacionFamiliar.findFirst.mockResolvedValue({
      id: 11, beneficiarioPersonaId: 21, titularPersonaId: 1, fechaFin: null, estado: 'VALIDADA',
    });
    prisma.baja.findUnique.mockResolvedValue(bajaGuardada({ tipo: 'BENEFICIARIO', causal: 'DIVORCIO' }));
  });

  it('el divorcio exige la sentencia', async () => {
    await expect(service.crear({ personaId: 21, causal: 'DIVORCIO', fechaHechoGenerador: '2026-09-01', documentos: [] }))
      .rejects.toMatchObject({ code: 'requisitos_incompletos' });
  });

  it('con la sentencia cierra sólo su relación, sin tocar la afiliación del titular', async () => {
    await service.crear({
      personaId: 21, causal: 'DIVORCIO', fechaHechoGenerador: '2026-09-01',
      documentos: [{ tipoDocumento: 'SENTENCIA_DIVORCIO' }],
    });
    expect(tx.relacionFamiliar.update).toHaveBeenCalledTimes(1);
    expect(tx.afiliacion.update).not.toHaveBeenCalled();
  });

  it('no deja dar de baja a quien no es beneficiario vigente', async () => {
    prisma.relacionFamiliar.findFirst.mockResolvedValue(null);
    await expect(service.crear({
      personaId: 21, causal: 'DIVORCIO', fechaHechoGenerador: '2026-09-01',
      documentos: [{ tipoDocumento: 'SENTENCIA_DIVORCIO' }],
    })).rejects.toMatchObject({ code: 'sin_relacion_vigente' });
  });
});

describe('anulación', () => {
  it('exige motivo', async () => {
    await expect(service.anular(50, {})).rejects.toMatchObject({ code: 'motivo_requerido' });
  });

  it('reabre la afiliación y borra la cesantía', async () => {
    prisma.baja.findUnique.mockResolvedValue({ ...bajaGuardada(), arrastradas: [] });
    await service.anular(50, { motivo: 'Cargada por error' });
    const data = tx.afiliacion.update.mock.calls[0][0].data;
    expect(data.fechaFin).toBeNull();
    expect(data.estado).toBe('ACTIVA');
    expect(data.cesantiaHasta).toBeNull();
  });

  it('reabre también a los beneficiarios que había arrastrado', async () => {
    prisma.baja.findUnique.mockResolvedValue({
      ...bajaGuardada(),
      arrastradas: [{ id: 51, relacionId: 11 }, { id: 52, relacionId: 12 }],
    });
    await service.anular(50, { motivo: 'Cargada por error' });
    expect(tx.relacionFamiliar.update).toHaveBeenCalledTimes(2);
    expect(tx.relacionFamiliar.update.mock.calls[0][0].data.fechaFin).toBeNull();
  });

  it('una baja arrastrada no se anula sola: se anula la del titular', async () => {
    prisma.baja.findUnique.mockResolvedValue(bajaGuardada({ causal: 'ARRASTRE_TITULAR' }));
    await expect(service.anular(51, { motivo: 'x' }))
      .rejects.toMatchObject({ code: 'baja_arrastrada' });
  });

  it('no se anula dos veces', async () => {
    prisma.baja.findUnique.mockResolvedValue(bajaGuardada({ estado: 'ANULADA' }));
    await expect(service.anular(50, { motivo: 'x' }))
      .rejects.toMatchObject({ code: 'baja_anulada' });
  });
});
