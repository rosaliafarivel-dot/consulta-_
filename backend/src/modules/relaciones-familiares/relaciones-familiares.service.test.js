jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  relacionFamiliar: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn(), update: jest.fn() },
  documentoRespaldo: { create: jest.fn() },
  $transaction: jest.fn(),
  auditoriaAfiliacion: { create: jest.fn(), createMany: jest.fn() },
  usuario: { findUnique: jest.fn() },
}));

const prisma = require('../../config/prisma-client');
const service = require('./relaciones-familiares.service');

const titularConAfiliacion = {
  id: 1, nombres: 'Juan', primerApellido: 'Mamani', segundoApellido: 'Quispe',
  afiliaciones: [{ id: 1, estado: 'ACTIVA', fechaFin: null }],
};
const beneficiario = { id: 4, nombres: 'Rosa', primerApellido: 'Mamani', segundoApellido: 'Chura' };

const datosValidos = {
  titularPersonaId: 1, beneficiarioPersonaId: 4, parentesco: 'CONYUGE', fechaInicio: '2026-01-01',
};

describe('relaciones-familiares.service.crear', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.$transaction.mockImplementation(async cb => cb(prisma));
    prisma.persona.findUnique
      .mockResolvedValueOnce(titularConAfiliacion)
      .mockResolvedValueOnce(beneficiario);
    prisma.relacionFamiliar.findMany.mockResolvedValue([]);
    prisma.relacionFamiliar.create.mockResolvedValue({
      id: 1, ...datosValidos, estado: 'PENDIENTE', fechaFin: null, documentoRespaldoId: null,
    });
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
  });

  it.each([true, false])('guarda los respaldos solo con discapacidad activa (%s)', async discapacidad => {
    await service.crear({ ...datosValidos, discapacidad,
      numeroCertificadoDiscapacidad: ' 001-A ', resolucionProcedencia: ' 007 ' });
    expect(prisma.relacionFamiliar.create.mock.calls[0][0].data).toMatchObject({
      discapacidad, numeroCertificadoDiscapacidad: discapacidad ? '001-A' : null,
      resolucionProcedencia: discapacidad ? '007' : null,
    });
  });

  it('rechaza que una persona sea beneficiaria de sí misma', async () => {
    await expect(service.crear({ ...datosValidos, beneficiarioPersonaId: 1 }))
      .rejects.toMatchObject({ status: 400, code: 'relacion_invalida' });
  });

  it('rechaza un parentesco fuera del catálogo', async () => {
    await expect(service.crear({ ...datosValidos, parentesco: 'PRIMO' }))
      .rejects.toMatchObject({ status: 400, code: 'parentesco_invalido' });
  });

  it('exige que el titular tenga afiliación vigente', async () => {
    prisma.persona.findUnique.mockReset();
    prisma.persona.findUnique
      .mockResolvedValueOnce({ ...titularConAfiliacion, afiliaciones: [] })
      .mockResolvedValueOnce(beneficiario);
    await expect(service.crear(datosValidos))
      .rejects.toMatchObject({ status: 409, code: 'titular_sin_afiliacion' });
  });

  it('Regla 4: rechaza un segundo cónyuge vigente', async () => {
    prisma.relacionFamiliar.findMany.mockResolvedValue([{
      titularPersonaId: 99, beneficiarioPersonaId: 4, parentesco: 'CONYUGE', fechaFin: null,
      titular: { nombres: 'Otro', primerApellido: 'Titular', segundoApellido: null },
    }]);
    await expect(service.crear(datosValidos))
      .rejects.toMatchObject({ status: 409, code: 'relacion_incompatible' });
  });

  it('Regla 4: rechaza duplicar el mismo vínculo con el mismo titular', async () => {
    prisma.relacionFamiliar.findMany.mockResolvedValue([{
      titularPersonaId: 1, beneficiarioPersonaId: 4, parentesco: 'CONYUGE', fechaFin: null,
      titular: titularConAfiliacion,
    }]);
    await expect(service.crear(datosValidos))
      .rejects.toMatchObject({ status: 409, code: 'relacion_duplicada' });
  });

  it.each([['CIE', 'CERT_NAC'], ['CERT_NAC', 'CIE'], ['CI', 'CIE'], ['CI', 'CERT_NAC']])('permite titular %s y beneficiario %s si la afiliación está activa', async (tipoTitular, tipoBeneficiario) => {
    prisma.persona.findUnique.mockReset().mockResolvedValueOnce({ ...titularConAfiliacion, tipoDocumento: tipoTitular }).mockResolvedValueOnce({ ...beneficiario, tipoDocumento: tipoBeneficiario });
    await expect(service.crear(datosValidos)).resolves.toMatchObject({ estado: 'PENDIENTE' });
  });
  it('rechaza una afiliación inactiva aunque no tenga fecha final', async () => {
    prisma.persona.findUnique.mockReset().mockResolvedValueOnce({ ...titularConAfiliacion, afiliaciones: [{ fechaFin: null, estado: 'INACTIVA' }] }).mockResolvedValueOnce(beneficiario);
    await expect(service.crear(datosValidos)).rejects.toMatchObject({ code: 'titular_sin_afiliacion' });
    expect(prisma.relacionFamiliar.create).not.toHaveBeenCalled();
  });

  it('sin documento de respaldo el vínculo nace PENDIENTE', async () => {
    await service.crear(datosValidos);
    expect(prisma.relacionFamiliar.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'PENDIENTE' }),
    }));
  });
});

describe('relaciones-familiares.service — saneamiento y cierre', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    prisma.usuario.findUnique.mockResolvedValue({ usuario: 'admin' });
  });

  it('no permite validar un vínculo sin documento que lo acredite', async () => {
    prisma.relacionFamiliar.findUnique.mockResolvedValue({ id: 1, estado: 'PENDIENTE', documentoRespaldoId: null });
    await expect(service.cambiarEstado(1, { estado: 'VALIDADA' }))
      .rejects.toMatchObject({ status: 409, code: 'documento_requerido' });
  });

  it.each([
    ['HIJO', 'CERTIFICADO_NACIMIENTO'],
    ['HIJO', 'CI'],
    ['HIJO', 'PAS'],
    ['HIJO', 'CIE'],
    ['PADRE', 'CERTIFICADO_NACIMIENTO'],
    ['CONYUGE', 'CERTIFICADO_MATRIMONIO'],
  ])('acredita el vínculo %s con %s', async (parentesco, tipoDocumento) => {
    const antes = {
      id: 1, estado: 'PENDIENTE', fechaFin: null, beneficiarioPersonaId: 4,
      parentesco, fechaInicio: new Date('2026-01-01'), titularPersonaId: 1,
    };
    const despues = { ...antes, estado: 'VALIDADA', documentoRespaldoId: 9 };
    const tx = {
      relacionFamiliar: {
        findUnique: jest.fn().mockResolvedValue(antes),
        update: jest.fn().mockResolvedValue(despues),
      },
      documentoRespaldo: { create: jest.fn().mockResolvedValue({ id: 9 }) },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await service.acreditar(1, {
      tipoDocumento,
      numeroDocumento: '123456',
    });

    expect(tx.documentoRespaldo.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ personaId: 4, tipoDocumento, numeroDocumento: '123456', estadoValidacion: 'VALIDADO' }),
    }));
    expect(tx.relacionFamiliar.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'VALIDADA', documentoRespaldoId: 9 }),
    }));
  });

  it.each(['PADRE', 'CONYUGE'])('rechaza una sentencia judicial para %s antes de escribir', async (parentesco) => {
    const tx = {
      relacionFamiliar: {
        findUnique: jest.fn().mockResolvedValue({ id: 1, parentesco, estado: 'PENDIENTE', fechaFin: null }),
        update: jest.fn(),
      },
      documentoRespaldo: { create: jest.fn() },
    };
    prisma.$transaction.mockImplementation((callback) => callback(tx));

    await expect(service.acreditar(1, { tipoDocumento: 'SENTENCIA_JUDICIAL', numeroDocumento: '123' }))
      .rejects.toMatchObject({ status: 400, code: 'documento_invalido' });
    expect(tx.documentoRespaldo.create).not.toHaveBeenCalled();
    expect(tx.relacionFamiliar.update).not.toHaveBeenCalled();
  });

  it('incluye el tipo y número del documento de la persona beneficiaria', async () => {
    prisma.relacionFamiliar.findMany.mockResolvedValue([{
      beneficiario: { ...beneficiario, tipoDocumento: 'CI', numeroDocumento: '001234' },
    }]);
    const [relacion] = await service.listar();
    expect(relacion).toMatchObject({ beneficiarioTipoDocumento: 'CI', beneficiarioNumeroDocumento: '001234' });
  });

  it('terminar exige motivo y cierra con fecha en vez de borrar', async () => {
    prisma.relacionFamiliar.findUnique.mockResolvedValue({ id: 1, estado: 'VALIDADA', fechaFin: null });
    await expect(service.terminar(1, {})).rejects.toMatchObject({ status: 400, code: 'motivo_requerido' });

    prisma.relacionFamiliar.update.mockResolvedValue({
      id: 1, estado: 'TERMINADA', fechaFin: new Date('2026-09-30'), parentesco: 'HIJO',
      fechaInicio: new Date('2020-01-01'), titularPersonaId: 1, beneficiarioPersonaId: 4,
    });
    await service.terminar(1, { motivo: 'Mayoría de edad', fechaFin: '2026-09-30' });

    expect(prisma.relacionFamiliar.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'TERMINADA' }),
    }));
  });
});
