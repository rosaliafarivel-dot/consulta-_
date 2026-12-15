const { Prisma } = require('.prisma/integra-app-client');

function mockPrisma() {
  const estado = {
    declaracion: {
      id: 'dec-qa-1',
      envioId: 'PORTAL:55',
      codigo: 'NTC-LP-26-000099',
      empresaId: 20,
      planillaId: 55,
      periodo: '2026-11',
      recibidoEn: new Date('2026-12-01T14:00:00Z'),
      diaPresentacion: '2026-12-01',
      fechaLimite: '2026-12-31',
      fueraPlazo: false,
      estado: 'PENDIENTE',
      revision: 16,
      total: new Prisma.Decimal('2190.00'),
      excepcional: false,
      justificacionExcepcional: null,
      pagoVerificado: {
        banco: 'Banco Unión S.A.',
        comprobante: '85858585',
        fechaPago: '2026-12-01',
        fechaPresencial: '2026-12-09',
        monto: '2190.00',
      },
      empresa: { id: 20, razonSocial: 'Empresa Prueba QA S.R.L.', nit: '123456789', tipoEmpleador: 'PRIVADO', sector: 'PRIVADO' },
      documentos: [],
      verificaciones: [
        { tipo: 'COT01', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date() },
        { tipo: 'PLANILLAS', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date() },
        { tipo: 'LIQUIDACION', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date() },
        { tipo: 'GESTORA', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date() },
        { tipo: 'PAGO_GESTORA', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date() },
        {
          tipo: 'PAGO', instancia: 'principal', secuencia: 1, verificado: true, inconsistencia: false, faltante: false, retirado: false, presentado: true, observaciones: '', fecha: new Date(),
          pago: { banco: 'Banco Unión S.A.', comprobante: '85858585', fechaPago: '2026-12-01', fechaPresencial: '2026-12-09', monto: '2190.00' },
        },
      ],
      decision: null,
      datos: {
        razonSocial: 'Empresa Prueba QA S.R.L.',
        nit: '123456789',
        codigoPatronal: '910-01-0003',
        dependientes: 2,
        aporte: '2190.00',
        recargos: '0.00',
        detalles: [
          { ciTrabajador: '111', nombreTrabajador: 'Ana', haberBasico: '3300.00', totalGanado: '3300.00', montoAporte: '330.00', porcentajeAporte: '10.00' },
          { ciTrabajador: '222', nombreTrabajador: 'Luis', haberBasico: '18600.00', totalGanado: '18600.00', montoAporte: '1860.00', porcentajeAporte: '10.00' },
        ],
        portal: {
          origen: 'PORTAL_EMPLEADOR',
          formulario: { regionalMora: 'REGIONAL LA PAZ', seccionC: { totalCotizaciones: { totalPlanilla: 21900 } } },
          liquidacion: { resultado: { diasRetrasoMora: 0, actualizacionMora: 0, interesMora: 0, multa10InteresMora: 0, multa1PorcientoPlazoMora: 0 } },
        },
        original: {
          id: 55,
          codigoTramite: 'NTC-LP-26-000099',
          empresaId: 20,
          periodoGestion: 2026,
          periodoMes: 11,
          presentadaEn: '2026-12-01T14:00:00Z',
          portalDatos: {
            origen: 'PORTAL_EMPLEADOR',
            empresa: { id: 20 },
            totales: { totalGanadoGlobal: 21900 },
            trabajadores: [{ ci: '111', apellidosNombres: 'Ana', haberBasico: 3300 }],
            formulario: { regionalMora: 'REGIONAL LA PAZ', seccionC: { totalCotizaciones: { totalPlanilla: 21900 } } },
            liquidacion: { resultado: { diasRetrasoMora: 0, actualizacionMora: 0, interesMora: 0, multa10InteresMora: 0, multa1PorcientoPlazoMora: 0 }, parametrosInstitucionales: {} },
          },
        },
      },
    },
    decisionCreada: null,
    planillaActualizada: null,
    matrizActualizada: null,
    eventos: [],
    emitidos: [],
    reciboCreado: null,
  };

  const prismaMock = {
    usuario: {
      findUnique: jest.fn(async () => ({ id: 1, nombre: 'Administrador', apellido: 'Sistema', estado: 'activo', rolId: 1, rol: { codigo: 'admin', estado: 'activo' } })),
    },
    moduloRol: { findFirst: jest.fn(async () => ({ id: 1 })) },
    decisionGestion: {
      findUnique: jest.fn(async () => estado.decisionCreada),
      create: jest.fn(async ({ data }) => {
        estado.decisionCreada = { id: 'decision-qa-1', fecha: new Date('2026-12-09T17:00:00Z'), ...data, recibo: null, operacion: null };
        estado.declaracion.decision = estado.decisionCreada;
        return estado.decisionCreada;
      }),
    },
    declaracionGestion: {
      findUnique: jest.fn(async () => estado.declaracion),
      findMany: jest.fn(async () => [estado.declaracion]),
      updateMany: jest.fn(async ({ where, data }) => {
        if (where.id === estado.declaracion.id && where.revision === estado.declaracion.revision && estado.declaracion.estado === where.estado) {
          estado.declaracion.revision += data.revision.increment;
          return { count: 1 };
        }
        return { count: 0 };
      }),
      update: jest.fn(async ({ data }) => {
        Object.assign(estado.declaracion, data);
        return estado.declaracion;
      }),
      count: jest.fn(async () => 1),
    },
    planillaSalarios: {
      update: jest.fn(async (args) => {
        estado.planillaActualizada = args;
        return { id: 55, ...args.data };
      }),
    },
    matrizControlAportes: {
      upsert: jest.fn(async (args) => {
        estado.matrizActualizada = args;
        return args.create;
      }),
    },
    eventoGestion: {
      create: jest.fn(async ({ data }) => {
        estado.eventos.push(data);
        return data;
      }),
    },
    representantePagadorGestion: {
      findFirst: jest.fn(async () => ({ declaracionId: 'dec-qa-1', version: 1, tipo: 'OTRO', nombre: 'Representante QA', documento: '910001', complemento: null, fecha: new Date('2026-12-01T14:00:00Z') })),
      findMany: jest.fn(async () => ([
        { declaracionId: 'dec-qa-1', version: 1, tipo: 'OTRO', nombre: 'Representante QA', documento: '910001', complemento: null, fecha: new Date('2026-12-01T14:00:00Z') },
      ])),
    },
    reciboGestion: {
      create: jest.fn(async ({ data }) => {
        estado.reciboCreado = data;
        if (estado.decisionCreada) estado.decisionCreada.recibo = data;
        return data;
      }),
    },
    documentoEmitido: {
      findMany: jest.fn(async ({ where } = {}) => {
        const permitidos = where?.tipo?.in;
        return estado.emitidos
          .filter(e => !permitidos || permitidos.includes(e.tipo))
          .map((e, i) => ({ uuid: `uuid-${i + 1}`, tipo: e.tipo, titulo: e.titulo }));
      }),
    },
    $transaction: jest.fn(async (fn) => fn(prismaMock)),
  };

  return { estado, prismaMock };
}

describe('gestion.service.decidir aprobación directa', () => {
  beforeEach(() => {
    jest.resetModules();
  });

  test('aprueba directamente una declaración del Portal dentro de una transacción atómica sin requerir revisionRecibos', async () => {
    const { estado, prismaMock } = mockPrisma();
    jest.doMock('../../config/prisma-client', () => prismaMock);
    jest.doMock('./correlatividad', () => ({ bloquearEmpresa: jest.fn(async () => {}) }));
    jest.doMock('./operaciones', () => ({
      selectRecibo: { numero: true, total: true, fecha: true },
      contextoExpediente: jest.fn(async () => null),
    }));
    jest.doMock('../trazabilidad-documental/documentos.service', () => ({
      emitir: jest.fn(async (args) => {
        const contenido = await args.renderizar();
        estado.emitidos.push({ tipo: args.tipo, titulo: args.titulo, origen: args.origen, bytes: contenido.length });
        return { uuid: `uuid-${estado.emitidos.length}`, contenido };
      }),
    }));

    const servicio = require('./gestion.service');
    const resultado = await servicio.decidir('dec-qa-1', {
      revision: 16,
      tipo: 'APROBADA',
      motivo: '',
      confirmado: true,
      claveOperacion: 'clave-operacion-qa-0001',
    }, { id: 1 }, true);

    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    expect(resultado.estado).toBe('APROBADA');
    expect(estado.decisionCreada).toMatchObject({ tipo: 'APROBADA', usuarioId: 1, funcionario: 'Administrador Sistema' });
    expect(estado.planillaActualizada).toMatchObject({ where: { id: 55 }, data: { estado: 'APROBADA' } });
    expect(estado.matrizActualizada.update).toMatchObject({ estadoAporte: 'VIGENTE', montoAdeudado: '0.00' });
    expect(estado.reciboCreado.numero).toBe('REC-DECISION-QA-1');
    expect(estado.emitidos.map(e => e.tipo)).toEqual(expect.arrayContaining([
      'RECIBO_COTIZACIONES',
      'RECIBO_INGRESO_OFICIAL',
      'RECIBO_PAGO_APORTES',
    ]));
    expect(estado.eventos).toEqual(expect.arrayContaining([
      expect.objectContaining({ declaracionId: 'dec-qa-1', usuarioId: 1, operacion: 'APROBADA', resultado: 'OK' }),
    ]));
  });

  test('aprueba sin conflicto 409 aunque se envíe revisionRecibos tras incrementar revision en transaccion()', async () => {
    const { estado, prismaMock } = mockPrisma();
    jest.doMock('../../config/prisma-client', () => prismaMock);
    jest.doMock('./correlatividad', () => ({ bloquearEmpresa: jest.fn(async () => {}) }));
    jest.doMock('./operaciones', () => ({
      selectRecibo: { numero: true, total: true, fecha: true },
      contextoExpediente: jest.fn(async () => null),
    }));
    jest.doMock('../trazabilidad-documental/documentos.service', () => ({
      emitir: jest.fn(async (args) => {
        const contenido = await args.renderizar();
        estado.emitidos.push({ tipo: args.tipo, titulo: args.titulo, origen: args.origen, bytes: contenido.length });
        return { uuid: `uuid-${estado.emitidos.length}`, contenido };
      }),
    }));

    const servicio = require('./gestion.service');
    const vista = await servicio.previsualizarRecibosIndividual('dec-qa-1', 16, { id: 1 });
    expect(vista.archivos).toHaveLength(2);

    const resultado = await servicio.decidir('dec-qa-1', {
      revision: 16,
      tipo: 'APROBADA',
      motivo: 'Aprobación directa',
      confirmado: true,
      claveOperacion: 'clave-operacion-qa-0002',
      revisionRecibos: vista.confirmacion,
    }, { id: 1 }, true);

    expect(resultado.estado).toBe('APROBADA');
    expect(resultado.recibosInstitucionales).toHaveLength(2);
    expect(estado.eventos.some(e => e.operacion === 'OPERACION_RECHAZADA')).toBe(false);
  });

  test('archivo y documentosPortal permiten vista previa sin bloquear cuando req.query está vacío', async () => {
    const { estado, prismaMock } = mockPrisma();
    const docId = 'doc-adj-1';
    const pdfBytes = Buffer.from('%PDF-1.4 mock');
    const sha256 = require('crypto').createHash('sha256').update(pdfBytes).digest('hex');
    const contextoExpediente = jest.fn(async () => { throw new Error('NO_DEBERIA_BLOQUEAR_LECTURA'); });
    prismaMock.documentoGestion = {
      findFirst: jest.fn(async () => ({ id: docId, declaracionId: estado.declaracion.id, tipo: 'PAGO', nombre: 'boleta.pdf', mime: 'application/pdf', sha256, contenido: pdfBytes })),
    };
    jest.doMock('../../config/prisma-client', () => prismaMock);
    jest.doMock('./correlatividad', () => ({ bloquearEmpresa: jest.fn(async () => {}) }));
    jest.doMock('./operaciones', () => ({
      selectRecibo: { numero: true, total: true, fecha: true },
      contextoExpediente,
    }));

    const servicio = require('./gestion.service');
    const archivo = await servicio.archivo(estado.declaracion.id, docId, { id: 1 }, {});
    expect(archivo.nombre).toBe('boleta.pdf');
    expect(archivo.mime).toBe('application/pdf');
    const expediente = await servicio.documentosPortal(estado.declaracion.id, { id: 1 }, {});
    expect(expediente.codigo).toBe('NTC-LP-26-000099');
    expect(contextoExpediente).not.toHaveBeenCalled();
  });
});
