jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  especialidad: { findUnique: jest.fn(), findFirst: jest.fn() },
  medico: { findFirst: jest.fn() },
  consultorio: { findFirst: jest.fn() },
  reserva: { findMany: jest.fn(), create: jest.fn() },
  consultorExterno: { findUnique: jest.fn(), findMany: jest.fn() },
  carpetaGarantiaCarnet: { create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
  interconsulta: { create: jest.fn(), update: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const { validarAfiliadoParaConsulta, validarReglaDerivacion } = require('./afiliado-consulta.helper');
const consultaExternaService = require('./consulta-externa.service');

describe('Consulta Externa — Afiliaciones, Garantía de Carnet y Reglas de Derivación', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function personaMock({ activa = false, cesantiaHasta = null, numeroDocumento = '7891234' } = {}) {
    return {
      id: 10,
      tipoDocumento: 'CI',
      numeroDocumento,
      complemento: null,
      nombres: 'Juan',
      primerApellido: 'Pérez',
      segundoApellido: 'López',
      fechaNacimiento: new Date('1988-04-12'),
      sexo: 'M',
      matricula: '88-0412-JPL',
      estadoIdentidad: 'VALIDADO',
      afiliaciones: activa
        ? [{ id: 1, estado: 'ACTIVA', fechaInicio: new Date('2025-01-01'), fechaFin: null, empleador: { id: 2, razonSocial: 'Empresa Test' } }]
        : cesantiaHasta
          ? [{ id: 2, estado: 'BAJA', fechaInicio: new Date('2025-01-01'), fechaFin: new Date('2026-11-30'), cesantiaHasta, empleador: { id: 2, razonSocial: 'Empresa Test' } }]
          : [],
      relacionComoBeneficiario: [],
      validaciones: [],
    };
  }

  test('rechaza atención cuando el paciente no existe o no tiene derechos vigentes en Afiliaciones', async () => {
    await expect(validarAfiliadoParaConsulta(null)).rejects.toMatchObject({ status: 400, code: 'afiliado_requerido' });

    prisma.persona.findUnique.mockResolvedValueOnce(personaMock({ activa: false }));
    await expect(validarAfiliadoParaConsulta(10)).rejects.toMatchObject({ status: 409, code: 'sin_derechos_vigentes' });
  });

  test('habilita atención a afiliado vigente y a asegurado en período de cesantía', async () => {
    prisma.persona.findUnique.mockResolvedValueOnce(personaMock({ activa: true }));
    const resAct = await validarAfiliadoParaConsulta(10);
    expect(resAct.derechos.vigente).toBe(true);
    expect(resAct.derechos.enCesantia).toBe(false);

    const futuro = new Date(Date.now() + 20 * 86400000);
    prisma.persona.findUnique.mockResolvedValueOnce(personaMock({ activa: false, cesantiaHasta: futuro }));
    const resCes = await validarAfiliadoParaConsulta(10);
    expect(resCes.derechos.vigente).toBe(true);
    expect(resCes.derechos.enCesantia).toBe(true);
  });

  test('exige dejar Carnet de Identidad en garantía al entregar historia base o en cesantía, y permite devolverlo', async () => {
    const futuro = new Date(Date.now() + 15 * 86400000);
    prisma.persona.findUnique.mockResolvedValue(personaMock({ activa: false, cesantiaHasta: futuro }));

    await expect(
      consultaExternaService.abrirCarpetaGarantia({ personaId: 10, carnetRetenido: false })
    ).rejects.toMatchObject({ status: 422, code: 'carnet_garantia_requerido' });

    prisma.carpetaGarantiaCarnet.create.mockResolvedValueOnce({
      id: 77,
      personaId: 10,
      reservaId: null,
      numeroCarpeta: 'HB-88-0412-JPL',
      estadoCarpeta: 'ENTREGADA_PACIENTE',
      enCesantia: true,
      carnetRetenido: true,
      numeroDocumentoCarnet: '7891234',
      motivoRetencion: 'CESANTIA',
      fechaApertura: new Date('2026-12-10'),
      fechaRetencion: new Date('2026-12-10'),
      fechaDevolucion: null,
      observaciones: null,
      persona: { nombres: 'Juan', primerApellido: 'Pérez', segundoApellido: 'López', numeroDocumento: '7891234', matricula: '88-0412-JPL' },
    });

    const abierta = await consultaExternaService.abrirCarpetaGarantia({
      personaId: 10,
      entregarFichaClinica: true,
      carnetRetenido: true,
      numeroDocumentoCarnet: '7891234',
    }, 1);
    expect(abierta.cgc_carnet_retenido).toBe(true);
    expect(abierta.cgc_motivo_retencion).toBe('CESANTIA');

    prisma.carpetaGarantiaCarnet.findUnique.mockResolvedValueOnce({
      id: 77, carnetRetenido: true, estadoCarpeta: 'ENTREGADA_PACIENTE', interconsultaId: 50, observaciones: null,
    });
    await expect(
      consultaExternaService.devolverCarnetGarantia(77, { fileDevuelto: false })
    ).rejects.toMatchObject({ status: 422, code: 'file_no_devuelto' });

    prisma.carpetaGarantiaCarnet.findUnique.mockResolvedValueOnce({
      id: 77, carnetRetenido: true, estadoCarpeta: 'ENTREGADA_PACIENTE', interconsultaId: 50, observaciones: null,
    });
    const icUpdateMany = jest.fn().mockResolvedValue({ count: 1 });
    prisma.$transaction.mockImplementationOnce(async (cb) => {
      const tx = {
        carpetaGarantiaCarnet: {
          update: jest.fn().mockResolvedValue({
            id: 77,
            personaId: 10,
            reservaId: null,
            interconsultaId: 50,
            numeroCarpeta: 'HB-88-0412-JPL',
            estadoCarpeta: 'DEVUELTA',
            enCesantia: true,
            carnetRetenido: false,
            fileDevuelto: true,
            informeRecibido: 'Contrareferencia recibida original y copia',
            numeroDocumentoCarnet: '7891234',
            motivoRetencion: 'CESANTIA',
            fechaApertura: new Date('2026-12-10'),
            fechaRetencion: new Date('2026-12-10'),
            fechaLimiteRetorno: new Date('2026-12-25'),
            fechaDevolucion: new Date('2026-12-12'),
            observaciones: 'Carpeta/ficha retornada; carnet devuelto al asegurado.',
            persona: { nombres: 'Juan', primerApellido: 'Pérez', segundoApellido: 'López', numeroDocumento: '7891234', matricula: '88-0412-JPL' },
          }),
        },
        interconsulta: { updateMany: icUpdateMany },
      };
      return cb(tx);
    });

    const devuelta = await consultaExternaService.devolverCarnetGarantia(77, {
      fileDevuelto: true,
      informeRecibido: 'Contrareferencia recibida original y copia',
    });
    expect(devuelta.cgc_carnet_retenido).toBe(false);
    expect(devuelta.cgc_estado_carpeta).toBe('DEVUELTA');
    expect(devuelta.cgc_file_devuelto).toBe(true);
    expect(icUpdateMany).toHaveBeenCalled();
  });

  test('Medicina General deriva a especialidades internas pero NO a Neurología ni a Consultores Externos', async () => {
    const mg = { id: 1, codigo: 'MG', nombre: 'Medicina General' };
    const mi = { id: 26, codigo: 'MI', nombre: 'Medicina Interna' };
    const gin = { id: 3, codigo: 'GIN', nombre: 'Ginecología' };
    const odo = { id: 15, codigo: 'ODO', nombre: 'Odontología' };
    const neu = { id: 5, codigo: 'NEU', nombre: 'Neurología' };
    const psi = { id: 27, codigo: 'PSI', nombre: 'Psiquiatría' };
    const drSalguedo = { id: 5, nombreCompleto: 'Dra. Samadhi Salguedo', especialidadNombre: 'Psiquiatría', activo: true, convenioVigente: true };

    // MG -> MI / GIN / ODO permitidos
    for (const dst of [mi, gin, odo]) {
      prisma.especialidad.findUnique.mockResolvedValueOnce(mg).mockResolvedValueOnce(dst);
      const ok = await validarReglaDerivacion({ especialidadOrigenId: 1, especialidadDestinoId: dst.id, tipoDerivacion: 'INTERNA' });
      expect(ok.destino.codigo).toBe(dst.codigo);
    }

    // MG -> NEU bloqueado
    prisma.especialidad.findUnique.mockResolvedValueOnce(mg).mockResolvedValueOnce(neu);
    await expect(
      validarReglaDerivacion({ especialidadOrigenId: 1, especialidadDestinoId: 5, tipoDerivacion: 'INTERNA' })
    ).rejects.toMatchObject({ status: 422, code: 'derivacion_no_autorizada_mg' });

    // MG -> Consultor Externo bloqueado
    prisma.especialidad.findUnique.mockResolvedValueOnce(mg).mockResolvedValueOnce(psi);
    prisma.consultorExterno.findUnique.mockResolvedValueOnce(drSalguedo);
    await expect(
      validarReglaDerivacion({ especialidadOrigenId: 1, especialidadDestinoId: 27, tipoDerivacion: 'EXTERNA', consultorExternoId: 5 })
    ).rejects.toMatchObject({ status: 422, code: 'derivacion_no_autorizada_mg' });

    // Medicina Interna -> Neurología y Consultor Externo permitidos
    prisma.especialidad.findUnique.mockResolvedValueOnce(mi).mockResolvedValueOnce(neu);
    const miNeu = await validarReglaDerivacion({ especialidadOrigenId: 26, especialidadDestinoId: 5, tipoDerivacion: 'INTERNA' });
    expect(miNeu.destino.codigo).toBe('NEU');

    prisma.especialidad.findUnique.mockResolvedValueOnce(mi).mockResolvedValueOnce(psi);
    prisma.consultorExterno.findUnique.mockResolvedValueOnce(drSalguedo);
    const miExt = await validarReglaDerivacion({ especialidadOrigenId: 26, especialidadDestinoId: 27, tipoDerivacion: 'EXTERNA', consultorExternoId: 5 });
    expect(miExt.consultorExterno.nombreCompleto).toBe('Dra. Samadhi Salguedo');
  });

  test('emitirSolicitudDm11 exige carnet en garantía y genera correlativo DM11 con tipo VALORACION/CONTROL', async () => {
    prisma.persona.findUnique.mockResolvedValue(personaMock({ activa: true }));
    prisma.consultorExterno.findUnique.mockResolvedValue({
      id: 9,
      nombreCompleto: 'Dr. Gregorio Gardeazabal',
      especialidadNombre: 'Cirugía Vascular',
      especialidadId: 32,
      direccion: 'Av. 6 de Agosto',
      activo: true,
      convenioVigente: true,
    });
    prisma.carpetaGarantiaCarnet.findFirst.mockResolvedValueOnce(null);

    await expect(
      consultaExternaService.emitirSolicitudDm11({
        personaId: 10,
        consultorExternoId: 9,
        tipoAtencionDm11: 'VALORACION',
        carnetRetenido: false,
      })
    ).rejects.toMatchObject({ status: 422, code: 'carnet_garantia_requerido' });

    prisma.carpetaGarantiaCarnet.findFirst.mockResolvedValueOnce(null);
    const carpetaCreada = {
      id: 88,
      personaId: 10,
      reservaId: null,
      numeroCarpeta: 'HB-88-0412-JPL',
      estadoCarpeta: 'ENTREGADA_PACIENTE',
      enCesantia: false,
      carnetRetenido: true,
      numeroDocumentoCarnet: '7891234',
      motivoRetencion: 'DERIVACION_EXTERNA',
      fechaApertura: new Date('2026-12-10'),
      fechaRetencion: new Date('2026-12-10'),
      fechaDevolucion: null,
      observaciones: 'Retención por Form. DM-11',
    };
    const icActualizada = {
      id: 15,
      pacienteId: 10,
      pacienteNombre: 'Pérez López Juan',
      medicoSolicitante: 'Dr. Juan Luna Aguilar',
      especialidadId: 32,
      especialidad: { id: 32, nombre: 'Cirugía Vascular', codigo: 'CIRVAS' },
      motivo: 'VALORACIÓN POR ESPECIALIDAD - CIRUGÍA VASCULAR',
      urgente: false,
      estado: 'pendiente',
      fechaSolicitud: new Date('2026-12-10'),
      tipoDerivacion: 'EXTERNA',
      tipoAtencionDm11: 'VALORACION',
      numeroDm11: 'DM11-2026-00015',
      codigoDerivacion: 'DM11-2026-00015',
      lugarFunciones: 'LA PAZ',
      carpetaGarantiaId: 88,
      consultorExternoId: 9,
      consultorExterno: {
        id: 9,
        nombreCompleto: 'Dr. Gregorio Gardeazabal',
        especialidadNombre: 'Cirugía Vascular',
        especialidadId: 32,
        direccion: 'Av. 6 de Agosto',
        edificio: 'Edif. Medicentro',
        pisoOficina: 'Piso 2',
        telefono: '2441717',
        horarios: 'Atención externa previa emisión de Form. DM-11',
        atencionEnPoliclinico: false,
        convenioVigente: true,
        activo: true,
        observaciones: null,
      },
    };
    prisma.$transaction.mockImplementationOnce(async (cb) => {
      const tx = {
        carpetaGarantiaCarnet: {
          create: jest.fn().mockResolvedValue(carpetaCreada),
          update: jest.fn().mockResolvedValue({ ...carpetaCreada, interconsultaId: 15 }),
        },
        interconsulta: {
          create: jest.fn().mockResolvedValue({ id: 15 }),
          update: jest.fn().mockResolvedValue(icActualizada),
        },
      };
      return cb(tx);
    });

    const emitido = await consultaExternaService.emitirSolicitudDm11({
      personaId: 10,
      consultorExternoId: 9,
      medicoSolicitante: 'Dr. Juan Luna Aguilar',
      tipoAtencionDm11: 'VALORACION',
      carnetRetenido: true,
      numeroDocumentoCarnet: '7891234',
    }, { id: 1, establecimientoId: 1 });

    expect(emitido.interconsulta.itc_numero_dm11).toBe('DM11-2026-00015');
    expect(emitido.interconsulta.itc_tipo_atencion_dm11).toBe('VALORACION');
    expect(emitido.carpeta.cgc_carnet_retenido).toBe(true);
  });

  test('admisionDirectaAfiliado consulta Medico con estado activo y crea reserva + carpeta con plazo de 15 días', async () => {
    prisma.persona.findUnique.mockResolvedValue(personaMock({ activa: true }));
    prisma.especialidad.findFirst.mockResolvedValue({ id: 1, codigo: 'MG', nombre: 'Medicina General' });
    prisma.medico.findFirst.mockResolvedValue({ id: 3, especialidadId: 1, estado: 'activo' });
    prisma.consultorio.findFirst.mockResolvedValue({ id: 4, especialidadId: 1, establecimientoId: 1, activo: true });
    prisma.reserva.findMany.mockResolvedValue([]);
    prisma.$transaction.mockImplementation(async (fn) => {
      const tx = {
        reserva: {
          create: jest.fn().mockResolvedValue({
            id: 501, personaId: 10, medicoId: 3, consultorioId: 4, especialidadId: 1,
            establecimientoId: 1, hora: '10:00', modalidad: 'presencial', estado: 'atendida',
          }),
        },
        carpetaGarantiaCarnet: {
          create: jest.fn().mockResolvedValue({
            id: 601, personaId: 10, reservaId: 501, numeroCarpeta: 'HB-88-0412-JPL',
            estadoCarpeta: 'ENTREGADA_PACIENTE', enCesantia: false, carnetRetenido: true,
            numeroDocumentoCarnet: '7891234', motivoRetencion: 'ENTREGA_HISTORIA_BASE',
            fileEntregadoDetalle: 'Historia Clínica Base',
            fechaApertura: new Date('2026-12-10'),
            fechaRetencion: new Date('2026-12-10'),
            fechaLimiteRetorno: new Date('2026-12-25'),
            fechaDevolucion: null,
          }),
        },
      };
      return fn(tx);
    });

    const res = await consultaExternaService.admisionDirectaAfiliado({
      personaId: 10,
      entregarFichaClinica: true,
      carnetRetenido: true,
      numeroDocumentoCarnet: '7891234',
      fileEntregadoDetalle: 'Historia Clínica Base',
    }, { id: 1, establecimientoId: 1 });

    expect(prisma.medico.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ estado: 'activo' }),
    }));
    expect(res.reserva.rsr_id).toBe(501);
    expect(res.carpeta.cgc_carnet_retenido).toBe(true);
    expect(res.carpeta.cgc_file_detalle).toBe('Historia Clínica Base');
    expect(res.carpeta.cgc_fecha_limite_retorno).toBeTruthy();
  });
});
