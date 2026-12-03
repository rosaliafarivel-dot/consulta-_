const bcrypt = require('bcrypt');
const prisma = require('../src/config/prisma-client');
const cotizacionesService = require('../src/modules/cotizaciones/cotizaciones.service');

async function ejecutar() {
  const NIT = '304996020';
  const NUMERO_PATRONAL = '927-01555';
  const RAZON_SOCIAL = 'BOLIVIAN TRAFFIC SOLUTIONS S.R.L.';
  const REPRESENTANTE = 'CARLOS ALBERTO MENDOZA QUIROGA';
  const DIRECCION = 'Av. Mariscal Santa Cruz N° 2150, Edif. Illimani Piso 4, La Paz';

  const passwordHash = await bcrypt.hash('12345678', 12);

  // 1. Crear o actualizar Empresa en el padrón oficial
  const empresa = await prisma.empresa.upsert({
    where: { nit: NIT },
    update: {
      razonSocial: RAZON_SOCIAL,
      numeroPatronal: NUMERO_PATRONAL,
      celularOficial: '71548210',
      correoOficial: 'administracion@boliviantraffic.bo',
      empleadoContacto: REPRESENTANTE,
      regionalPatronal: '01',
      tipoEmpleador: 'PRIVADO',
      direccion: DIRECCION,
      telefono: '22448910',
      sector: 'CONSTRUCCION Y VIALIDAD',
      estado: 'alta',
      fechaAfiliacion: new Date('2024-01-15T00:00:00.000Z'),
      fechaConstitucion: new Date('2021-06-10T00:00:00.000Z'),
      seprec: '00458912-01',
      nroResolucionAsuss: 'RA-ASUSS-0155/2024',
      fechaEmisionLicencia: new Date('2024-01-10T00:00:00.000Z'),
      representanteLegal: REPRESENTANTE,
      telefonoRepresentante: '71548210',
      correoRepresentante: 'cmendoza@boliviantraffic.bo',
      correoNotificaciones: 'administracion@boliviantraffic.bo',
      celularNotificaciones: '+591 71548210',
    },
    create: {
      razonSocial: RAZON_SOCIAL,
      nit: NIT,
      numeroPatronal: NUMERO_PATRONAL,
      celularOficial: '71548210',
      correoOficial: 'administracion@boliviantraffic.bo',
      empleadoContacto: REPRESENTANTE,
      regionalPatronal: '01',
      tipoEmpleador: 'PRIVADO',
      direccion: DIRECCION,
      telefono: '22448910',
      sector: 'CONSTRUCCION Y VIALIDAD',
      estado: 'alta',
      fechaAfiliacion: new Date('2024-01-15T00:00:00.000Z'),
      fechaConstitucion: new Date('2021-06-10T00:00:00.000Z'),
      seprec: '00458912-01',
      nroResolucionAsuss: 'RA-ASUSS-0155/2024',
      fechaEmisionLicencia: new Date('2024-01-10T00:00:00.000Z'),
      representanteLegal: REPRESENTANTE,
      telefonoRepresentante: '71548210',
      correoRepresentante: 'cmendoza@boliviantraffic.bo',
      correoNotificaciones: 'administracion@boliviantraffic.bo',
      celularNotificaciones: '+591 71548210',
    },
  });

  // 2. Acceso al Portal del Empleador (927-01555 / 12345678)
  await prisma.accesoPortal.upsert({
    where: { empresaId: empresa.id },
    update: {
      numeroPatronal: NUMERO_PATRONAL,
      passwordHash,
      debeCambiarPassword: false,
      activo: true,
    },
    create: {
      empresaId: empresa.id,
      numeroPatronal: NUMERO_PATRONAL,
      passwordHash,
      debeCambiarPassword: false,
      activo: true,
    },
  });

  // 3. Trabajadores reales afiliados en Afiliaciones (nombres normales bolivianos)
  const trabajadores = [
    {
      ci: '4829101', exp: 'LP', nombres: 'LUIS FERNANDO', ap1: 'VARGAS', ap2: 'CHOQUE',
      nac: '1982-03-14', sexo: 'M', matricula: '82-0314-VCL',
      cargo: 'GERENTE DE OPERACIONES VIALES', hb: 16500, bonoAnt: 1500, extraBase: 0, horasDia: 8,
    },
    {
      ci: '5918202', exp: 'LP', nombres: 'MARIA ELENA', ap1: 'FLORES', ap2: 'MAMANI',
      nac: '1986-07-22', sexo: 'F', matricula: '86-5722-FMM',
      cargo: 'INGENIERA RESIDENTE DE OBRA', hb: 13800, bonoAnt: 1200, extraBase: 0, horasDia: 8,
    },
    {
      ci: '6142303', exp: 'CB', nombres: 'JORGE ANTONIO', ap1: 'ROJAS', ap2: 'CONDORI',
      nac: '1984-11-05', sexo: 'M', matricula: '84-1105-RCJ',
      cargo: 'JEFE DE SEÑALIZACION VIAL', hb: 11500, bonoAnt: 900, extraBase: 0, horasDia: 8,
    },
    {
      ci: '6734404', exp: 'LP', nombres: 'PATRICIA GABRIELA', ap1: 'ZEBALLOS', ap2: 'TORREZ',
      nac: '1988-04-18', sexo: 'F', matricula: '88-5418-ZTP',
      cargo: 'CONTADORA GENERAL', hb: 9800, bonoAnt: 700, extraBase: 0, horasDia: 8,
    },
    {
      ci: '7125505', exp: 'OR', nombres: 'ROBERTO CARLOS', ap1: 'GUTIERREZ', ap2: 'APAZA',
      nac: '1985-09-12', sexo: 'M', matricula: '85-0912-GAR',
      cargo: 'TOPOGRAFO VIAL', hb: 9200, bonoAnt: 600, extraBase: 0, horasDia: 8,
    },
    {
      ci: '7486606', exp: 'LP', nombres: 'CLAUDIA VERONICA', ap1: 'SALAZAR', ap2: 'QUISPE',
      nac: '1990-02-25', sexo: 'F', matricula: '90-5225-SQC',
      cargo: 'ENCARGADA DE RECURSOS HUMANOS', hb: 8400, bonoAnt: 500, extraBase: 0, horasDia: 8,
    },
    {
      ci: '7897707', exp: 'SC', nombres: 'MIGUEL ANGEL', ap1: 'CAMACHO', ap2: 'ARCE',
      nac: '1989-06-30', sexo: 'M', matricula: '89-0630-CAM',
      cargo: 'TECNICO ELECTROMECANICO', hb: 7600, bonoAnt: 400, extraBase: 0, horasDia: 8,
    },
    {
      ci: '8318808', exp: 'LP', nombres: 'DANIELA ALEJANDRA', ap1: 'AGUILAR', ap2: 'POMA',
      nac: '1993-08-19', sexo: 'F', matricula: '93-5819-APD',
      cargo: 'ASISTENTE ADMINISTRATIVA', hb: 6500, bonoAnt: 300, extraBase: 0, horasDia: 8,
    },
    {
      ci: '8649909', exp: 'LP', nombres: 'HECTOR HUGO', ap1: 'PEREDO', ap2: 'VILLARROEL',
      nac: '1987-12-09', sexo: 'M', matricula: '87-1209-PVH',
      cargo: 'OPERADOR DE EQUIPO VIAL', hb: 8200, bonoAnt: 0, extraBase: 637, horasDia: 8,
    },
    {
      ci: '9152010', exp: 'LP', nombres: 'SILVIA EUGENIA', ap1: 'MEDINA', ap2: 'LOZA',
      nac: '1996-05-14', sexo: 'F', matricula: '96-5514-MLS',
      cargo: 'AUXILIAR DE ALMACEN', hb: 2800, bonoAnt: 0, extraBase: 0, horasDia: 4,
    },
  ];

  const estab = await prisma.establecimiento.findFirst({ orderBy: { id: 'asc' } });
  const sedeId = estab?.id || 1;

  for (const t of trabajadores) {
    let persona = await prisma.persona.findFirst({
      where: { tipoDocumento: 'CI', numeroDocumento: t.ci },
    });
    if (!persona) {
      persona = await prisma.persona.create({
        data: {
          establecimientoId: sedeId,
          tipoDocumento: 'CI',
          numeroDocumento: t.ci,
          lugarExpedicion: t.exp,
          nombres: t.nombres,
          primerApellido: t.ap1,
          segundoApellido: t.ap2,
          fechaNacimiento: new Date(`${t.nac}T00:00:00.000Z`),
          sexo: t.sexo,
          nacionalidad: 'Bolivia',
          estadoCivil: 'CASADO(A)',
          matricula: t.matricula,
          telefonoMovil: '71500000',
          direccion: 'Zona Sopocachi, La Paz',
          estadoIdentidad: 'VERIFICADA',
        },
      });
    } else {
      persona = await prisma.persona.update({
        where: { id: persona.id },
        data: {
          nombres: t.nombres,
          primerApellido: t.ap1,
          segundoApellido: t.ap2,
          lugarExpedicion: t.exp,
          nacionalidad: 'Bolivia',
        },
      });
    }

    const totalGanadoBase = t.hb + t.bonoAnt + t.extraBase;
    const afilExist = await prisma.afiliacion.findFirst({
      where: { personaId: persona.id, empleadorId: empresa.id, fechaFin: null },
    });
    if (!afilExist) {
      await prisma.afiliacion.create({
        data: {
          sedeId,
          personaId: persona.id,
          enteGestor: 'CSCyRA',
          empleadorId: empresa.id,
          condicion: 'TRABAJADOR',
          numeroPatronal: NUMERO_PATRONAL,
          totalGanado: totalGanadoBase,
          cargo: t.cargo,
          regional: 'LA PAZ',
          fechaInicio: new Date('2024-02-01T00:00:00.000Z'),
          estado: 'ACTIVA',
          motivo: 'ALTA PATRONAL TITULAR',
        },
      });
    } else {
      await prisma.afiliacion.update({
        where: { id: afilExist.id },
        data: {
          numeroPatronal: NUMERO_PATRONAL,
          totalGanado: totalGanadoBase,
          cargo: t.cargo,
          estado: 'ACTIVA',
        },
      });
    }
  }

  // 4. Verificar si ya tiene planillas creadas para idempotencia
  await prisma.notaCargo.deleteMany({ where: { empresaId: empresa.id } });
  await prisma.notaAviso.deleteMany({ where: { empresaId: empresa.id } });

  // Función auxiliar para construir los 10 detalles de planilla (MinTrabajo + Nivelación SMN)
  const construirDetallesMes = (ajusteCentavosExtra = 0) => {
    let sumaAportes = 0;
    const detalles = trabajadores.map((t, idx) => {
      const extra = idx === 8 ? Number((t.extraBase + ajusteCentavosExtra).toFixed(2)) : t.extraBase;
      const tg = Number((t.hb + t.bonoAnt + extra).toFixed(2));
      const difSmn = t.hb < 3300 ? Number((3300 - t.hb).toFixed(2)) : 0;
      const baseCalc = Number((tg + difSmn).toFixed(2));
      const aporte = Number((baseCalc * 0.1).toFixed(2));
      sumaAportes = Number((sumaAportes + aporte).toFixed(2));
      const sexoPlanilla = t.sexo === 'F' ? 'M' : 'V';
      return {
        ciTrabajador: `${t.ci} ${t.exp}`,
        nombreTrabajador: `${t.ap1} ${t.ap2} ${t.nombres}`,
        totalGanado: tg,
        haberBasico: t.hb,
        smnVigente: 3300,
        esPlanillaDiferencia: t.hb < 3300,
        baseCalculo: baseCalc,
        porcentajeAporte: 10,
        montoAporte: aporte,
        cargo: t.cargo,
        observacion: `Días: 30 | Horas: ${t.horasDia} | Sexo: ${sexoPlanilla} | Nac: ${t.nac} | Ingreso: 01/02/2024 | Antig: ${t.bonoAnt} | Extra: ${extra}`,
      };
    });
    return { detalles, sumaAportes };
  };

  // 5. Crear Abril 2026 como última planilla PAGADA / APROBADA (primero BORRADOR con detalles, luego APROBADA)
  {
    const { detalles, sumaAportes } = construirDetallesMes(0);
    let plAbril = await prisma.planillaSalarios.findFirst({
      where: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: 4 },
    });
    if (!plAbril) {
      const borrador = await prisma.planillaSalarios.create({
        data: {
          empresaId: empresa.id,
          periodoGestion: 2026,
          periodoMes: 4,
          fechaPresentacion: new Date('2026-05-22T00:00:00.000Z'),
          numeroEmpleados: detalles.length,
          tipoPlanilla: 'ACTIVO_10',
          estado: 'BORRADOR',
          totalAporte: sumaAportes,
          observaciones: 'Planilla mensual pagada en plazo legal',
          detalles: { create: detalles },
        },
      });
      plAbril = await prisma.planillaSalarios.update({
        where: { id: borrador.id },
        data: {
          codigoTramite: 'NTC-LP-26-015504',
          presentadaEn: new Date('2026-05-22T14:20:00.000Z'),
          estado: 'APROBADA',
        },
      });
    }
    await prisma.matrizControlAportes.upsert({
      where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: 4 } },
      update: {
        planillaSalariosId: plAbril.id,
        estadoAporte: 'VIGENTE',
        montoAdeudado: 0,
      },
      create: {
        empresaId: empresa.id,
        periodoGestion: 2026,
        periodoMes: 4,
        planillaSalariosId: plAbril.id,
        fechaVencimiento: new Date('2026-05-31T00:00:00.000Z'),
        fechaPago: new Date('2026-05-22T00:00:00.000Z'),
        estadoAporte: 'VIGENTE',
        montoAdeudado: 0,
        observaciones: 'Aporte cancelado en plazo legal',
      },
    });
  }

  // 6. Crear los 6 meses en MORA (Mayo a Octubre 2026) cuya suma exacta es Bs 60.922,22:
  //    Mayo, Junio, Julio, Agosto = 10.153,70 c/u (40.614,80)
  //    Septiembre, Octubre        = 10.153,71 c/u (20.307,42) -> TOTAL EXACTO = 60.922,22
  const mesesMora = [
    { mes: 5, ajusteTg: 0, fVenc: '2026-06-30', tramite: 'NTC-LP-26-015505' },
    { mes: 6, ajusteTg: 0, fVenc: '2026-07-31', tramite: 'NTC-LP-26-015506' },
    { mes: 7, ajusteTg: 0, fVenc: '2026-08-31', tramite: 'NTC-LP-26-015507' },
    { mes: 8, ajusteTg: 0, fVenc: '2026-09-30', tramite: 'NTC-LP-26-015508' },
    { mes: 9, ajusteTg: 0.1, fVenc: '2026-10-31', tramite: 'NTC-LP-26-015509' },
    { mes: 10, ajusteTg: 0.1, fVenc: '2026-11-30', tramite: 'NTC-LP-26-015510' },
  ];

  let totalAcumuladoMora = 0;
  for (const m of mesesMora) {
    const { detalles, sumaAportes } = construirDetallesMes(m.ajusteTg);
    totalAcumuladoMora = Number((totalAcumuladoMora + sumaAportes).toFixed(2));
    let pl = await prisma.planillaSalarios.findFirst({
      where: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: m.mes },
    });
    if (!pl) {
      const borrador = await prisma.planillaSalarios.create({
        data: {
          empresaId: empresa.id,
          periodoGestion: 2026,
          periodoMes: m.mes,
          fechaPresentacion: new Date('2026-11-28T00:00:00.000Z'),
          numeroEmpleados: detalles.length,
          tipoPlanilla: 'ACTIVO_10',
          estado: 'BORRADOR',
          totalAporte: sumaAportes,
          observaciones: 'PLANILLA ENDEUDAMIENTO SUBIDA POR EMPLEADOR (COT-01 BLOQUEADO HASTA CANCELAR PLAN DE PAGOS)',
          detalles: { create: detalles },
        },
      });
      pl = await prisma.planillaSalarios.update({
        where: { id: borrador.id },
        data: {
          codigoTramite: m.tramite,
          presentadaEn: new Date('2026-11-28T15:00:00.000Z'),
          estado: 'PRESENTADA',
        },
      });
    }
    await prisma.matrizControlAportes.upsert({
      where: { empresaId_periodoGestion_periodoMes: { empresaId: empresa.id, periodoGestion: 2026, periodoMes: m.mes } },
      update: {
        planillaSalariosId: pl.id,
        estadoAporte: 'EN_MORA',
        montoAdeudado: sumaAportes,
      },
      create: {
        empresaId: empresa.id,
        periodoGestion: 2026,
        periodoMes: m.mes,
        planillaSalariosId: pl.id,
        fechaVencimiento: new Date(`${m.fVenc}T00:00:00.000Z`),
        estadoAporte: 'EN_MORA',
        montoAdeudado: sumaAportes,
        observaciones: 'Período en mora con planilla subida para Convenio de Pago',
      },
    });
  }

  // 7. Emitir Nota de Aviso escalada + Nota de Cargo activa (habilita el 3% Gastos Judiciales automático)
  const notaAviso = await prisma.notaAviso.create({
    data: {
      empresaId: empresa.id,
      numeroNota: 'NAV-2026-01555',
      fechaEmision: new Date('2026-11-10T00:00:00.000Z'),
      fechaVencimiento: new Date('2026-11-24T00:00:00.000Z'),
      periodosDeudores: 'mayo 2026 a octubre 2026',
      montoNotificado: totalAcumuladoMora,
      estado: 'NOTIFICADA',
      observaciones: 'Notificada a representante legal Carlos Alberto Mendoza Quiroga',
    },
  });

  await prisma.notaCargo.create({
    data: {
      empresaId: empresa.id,
      notaAvisoId: notaAviso.id,
      periodoMora: '2026-10',
      numeroNota: 'NCA-2026-01555',
      fechaEmision: new Date('2026-11-30T00:00:00.000Z'),
      montoBase: totalAcumuladoMora,
      recargo3Pct: 0, // 0 para que calcule dinámicamente el 3% exacto sobre (Aportes + Actualizaciones) a cualquier fecha
      totalConRecargo: Number((totalAcumuladoMora * 1.03).toFixed(2)),
      estado: 'NOTIFICADA',
      observaciones: 'Nota de Cargo emitida previo a suscripción de Convenio de Plan de Pagos (D.S. 25714)',
    },
  });

  // 8. Dejar habilitada en Habilitar Planillas de Endeudamiento
  await cotizacionesService.configurarHabilitacionPlanillasEmpresa({
    empresaId: empresa.id,
    habilitado: true,
    avisoAfiliacionesConfirmado: true,
    observaciones: 'Empresa verificada en Afiliaciones con 10 trabajadores titulares activos y planillas subidas.',
  });

  const desglose = await cotizacionesService.obtenerDesgloseDeudaConvenioEmpresa(empresa.id, '2026-12-01');
  console.log(JSON.stringify({
    ok: true,
    empresaId: empresa.id,
    razonSocial: empresa.razonSocial,
    nit: empresa.nit,
    numeroPatronal: NUMERO_PATRONAL,
    representanteLegal: REPRESENTANTE,
    trabajadoresAfiliados: trabajadores.length,
    aportesDevengadosExactos: desglose.aportesDevengados,
    actualizaciones: desglose.actualizaciones,
    intereses: desglose.intereses,
    multas: desglose.multas,
    gastosJudiciales: desglose.gastosJudiciales,
    subtotalDeuda: desglose.subtotalDeuda,
    deposito30: desglose.cuotaInicial30,
    importeTotal70: desglose.importeTotalFinanciar,
    periodosSubidos: desglose.detallePeriodos.map((d) => ({
      periodo: d.periodo,
      aporte: d.aporteDevengado,
      subida: d.planillaPresentada,
    })),
  }, null, 2));

  await prisma.$disconnect();
}

ejecutar().catch(async (err) => {
  console.error(err);
  await prisma.$disconnect();
  process.exit(1);
});
