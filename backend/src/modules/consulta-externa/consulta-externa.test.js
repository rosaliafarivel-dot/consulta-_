jest.mock('../../config/prisma-client', () => ({
  persona: { findUnique: jest.fn() },
  especialidad: { findUnique: jest.fn(), findFirst: jest.fn() },
  medico: { findFirst: jest.fn() },
  consultorio: { findFirst: jest.fn() },
  reserva: { findMany: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
  consultorExterno: { findUnique: jest.fn(), findMany: jest.fn() },
  carpetaGarantiaCarnet: { create: jest.fn(), findUnique: jest.fn(), findFirst: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  interconsulta: { create: jest.fn(), findMany: jest.fn(), update: jest.fn() },
  notaConsulta: { findMany: jest.fn() },
  diagnostico: { findUnique: jest.fn() },
  $transaction: jest.fn(),
}));

const prisma = require('../../config/prisma-client');
const { validarAfiliadoParaConsulta, validarReglaDerivacion } = require('./afiliado-consulta.helper');
const consultaExternaService = require('./consulta-externa.service');

describe('Consulta Externa — Afiliaciones, Admisión Directa y Reglas de Derivación', () => {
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

  test('emitirSolicitudDm11 genera correlativo DM11 con tipo VALORACION/CONTROL sin requerir carnet en garantía', async () => {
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
      carpetaGarantiaId: null,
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
    }, { id: 1, establecimientoId: 1 });

    expect(emitido.interconsulta.itc_numero_dm11).toBe('DM11-2026-00015');
    expect(emitido.interconsulta.itc_tipo_atencion_dm11).toBe('VALORACION');
    expect(emitido.carpeta).toBeNull();
  });

  test('admisionDirectaAfiliado consulta Medico con estado activo y crea reserva + carpeta base sin retención de carnet', async () => {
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
            estadoCarpeta: 'ABIERTA', enCesantia: false, carnetRetenido: false,
            numeroDocumentoCarnet: null, motivoRetencion: null,
            fileEntregadoDetalle: null,
            fechaApertura: new Date('2026-12-10'),
            fechaRetencion: null,
            fechaLimiteRetorno: null,
            fechaDevolucion: null,
          }),
        },
      };
      return fn(tx);
    });

    const res = await consultaExternaService.admisionDirectaAfiliado({
      personaId: 10,
    }, { id: 1, establecimientoId: 1 });

    expect(prisma.medico.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ estado: 'activo' }),
    }));
    expect(res.reserva.rsr_id).toBe(501);
    expect(res.carpeta.cgc_carnet_retenido).toBe(false);
    expect(res.carpeta.cgc_estado_carpeta).toBe('ABIERTA');
  });

  test('obtenerEstadoAfiliado incluye ultimaAtencionDiagnostico con CIE-10 y médico tratante', async () => {
    prisma.persona.findUnique.mockResolvedValue(personaMock({ activa: true }));
    prisma.carpetaGarantiaCarnet.findMany.mockResolvedValue([]);
    prisma.interconsulta.findMany.mockResolvedValue([]);
    prisma.notaConsulta.findMany.mockResolvedValue([
      {
        id: 88,
        pacienteId: 10,
        reservaId: 39,
        fecha: new Date('2026-12-14T15:00:00.000Z'),
        subjetivo: 'Dolor torácico',
        objetivo: 'PA 140/90',
        analisis: 'Hipertensión arterial en estudio',
        plan: 'Valoración cardiológica externa',
        indicaciones: null,
        diagnosticoId: 1,
        diagnosticoTipo: 'definitivo',
      },
    ]);
    prisma.diagnostico.findUnique.mockResolvedValue({ id: 1, codigoCie10: 'I10', nombre: 'Hipertensión esencial' });
    prisma.reserva.findUnique.mockResolvedValue({
      id: 39,
      especialidadId: 4,
      especialidad: { nombre: 'Cardiología' },
      medico: { nombre: 'Carlos', apellidoPaterno: 'Mendoza' },
    });

    const estado = await consultaExternaService.obtenerEstadoAfiliado(10);

    expect(estado.ultimaAtencionDiagnostico).toMatchObject({
      notaId: 88,
      diagnosticoCodigo: 'I10',
      diagnosticoNombre: 'Hipertensión esencial',
      especialidadNombre: 'Cardiología',
      medicoNombre: 'Carlos Mendoza',
    });
  });
});
