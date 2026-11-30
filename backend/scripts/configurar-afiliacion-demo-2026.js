/**
 * Configura fechas de afiliación patronal entre enero y mayo de 2026 para las 11 empresas,
 * sincroniza las fechas de inicio de sus trabajadores dependientes y completa los períodos
 * mensuales de 2026 desde cada fecha de afiliación con escenarios variados de prueba
 * (Al día, Nota de Aviso, Nota de Cargo, Proceso Coactivo, Plan de Pagos, Saldo parcial y Rechazo).
 */
require('dotenv').config();
const crypto = require('crypto');
const prisma = require('../src/config/prisma-client');
const { calcularFechaLimite, SMN_VIGENTE } = require('../src/modules/cotizaciones/cotizaciones.service');

const SMN = Number(SMN_VIGENTE || 3300);

const CONFIG_EMPRESAS = [
  {
    id: 1,
    fechaAfiliacion: '2026-01-12',
    mesesAlDia: [1, 2],
    mesesMora: [8, 9], // 3..6 ya tienen BORRADOR, 7 PRESENTADA, 10 RECHAZADA, 11 BORRADOR
    forzarMoraExistentes: [3, 4, 5, 6],
  },
  {
    id: 2,
    fechaAfiliacion: '2026-02-10',
    mesesAlDia: [2, 3, 4, 5, 6],
    mesesConvenio: [7, 8, 9], // Tiene convenio vigente -> Plan de Pagos; 10 PRESENTADA, 11 APROBADA
  },
  {
    id: 3,
    fechaAfiliacion: '2026-03-05',
    mesesAlDia: [3, 4, 5, 6, 7, 8, 9], // 10 y 11 ya están APROBADAS -> Empresa 100% AL DÍA
  },
  {
    id: 4,
    fechaAfiliacion: '2026-04-08',
    mesesAlDia: [4, 5, 6, 7, 8], // 9 APROBADA, 10 y 11 con boleta complementaria
  },
  {
    id: 5,
    fechaAfiliacion: '2026-05-04',
    mesesAlDia: [5, 6, 7, 8],
    mesesMora: [9], // Sep 2026 (venc. 2026-10-30 -> 20 días hábiles -> NOTA DE CARGO)
  },
  {
    id: 7,
    fechaAfiliacion: '2026-05-18',
    mesesAlDia: [],
    mesesMora: [5, 6, 7, 8, 9, 10], // Sin ningún pago desde su afiliación -> PROCESO COACTIVO (declarable desde mayo)
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-20', estadoAporte: 'EN_MORA' } },
  },
  {
    id: 8,
    fechaAfiliacion: '2026-02-20',
    mesesAlDia: [2, 3, 4, 5, 6, 7], // 8 y 9 ya APROBADAS; 10 PRESENTADA -> venc. 2026-11-20 -> NOTA DE AVISO
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-20', estadoAporte: 'EN_MORA' } },
  },
  {
    id: 9,
    fechaAfiliacion: '2026-03-16',
    mesesAlDia: [3, 4, 5, 6, 7, 8], // 9 ya APROBADA; 10 EN_MORA -> venc. 2026-11-18 -> NOTA DE AVISO (declarable)
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-18', estadoAporte: 'EN_MORA' } },
  },
  {
    id: 10,
    fechaAfiliacion: '2026-01-20',
    mesesAlDia: [1, 2, 3, 4, 5, 6], // 7 APROBADA, 8 y 9 EN_MORA + 10 EN_MORA -> PROCESO COACTIVO / NOTA DE CARGO
    mesesMora: [10],
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-20', estadoAporte: 'EN_MORA' } },
  },
  {
    id: 11,
    fechaAfiliacion: '2026-04-15',
    mesesAlDia: [4], // 5 APROBADA; 6..9 COACTIVO + 10 COACTIVO -> PROCESO COACTIVO
    mesesCoactivo: [10],
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-18', estadoAporte: 'COACTIVO' } },
  },
  {
    id: 12,
    fechaAfiliacion: '2026-01-28',
    mesesAlDia: [1, 2, 3, 4, 5], // 6 APROBADA; 7..8 EN_CONVENIO; 9 PRESENTADA; 10 EN_MORA -> PLAN DE PAGOS
    mesesMora: [10],
    ajustarVencimientoMatriz: { 10: { fechaVencimiento: '2026-11-20', estadoAporte: 'EN_MORA' } },
  },
];

function redondear(n) {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

function isoFecha(d) {
  return new Date(d).toISOString().slice(0, 10);
}

function calcularNominaEmpresa(afiliados) {
  const detalles = [];
  let totalSalario = 0;
  let totalGeneral10 = 0;
  let totalNivelacion10 = 0;

  for (const af of afiliados) {
    const p = af.persona || {};
    const ciBase = p.numeroDocumento || p.ci || '';
    const ci = `${ciBase}${p.complemento ? `-${p.complemento}` : ''}${p.lugarExpedicion ? ` ${p.lugarExpedicion}` : ''}`.trim() || `CI-${af.id}`;
    const nombre = [p.primerApellido, p.segundoApellido, p.nombres].filter(Boolean).join(' ').trim().toUpperCase() || `TRABAJADOR ${af.id}`;
    const esRentista = af.condicion === 'RENTISTA';
    const tg = redondear(Number(af.totalGanado || 3500));
    const hb = redondear(tg);
    const porcentaje = esRentista ? 3 : 10;
    const aporteGeneral = redondear(tg * (porcentaje / 100));

    totalSalario = redondear(totalSalario + tg);
    totalGeneral10 = redondear(totalGeneral10 + aporteGeneral);

    detalles.push({
      ciTrabajador: ci,
      nombreTrabajador: nombre,
      totalGanado: tg,
      haberBasico: hb,
      smnVigente: SMN,
      esPlanillaDiferencia: false,
      baseCalculo: tg,
      porcentajeAporte: porcentaje,
      montoAporte: aporteGeneral,
      cargo: af.cargo || 'DEPENDIENTE',
      observacion: null,
    });

    if (!esRentista && hb < SMN) {
      const dif = redondear(SMN - hb);
      const apDif = redondear(dif * 0.10);
      totalNivelacion10 = redondear(totalNivelacion10 + apDif);
      detalles.push({
        ciTrabajador: ci,
        nombreTrabajador: nombre,
        totalGanado: tg,
        haberBasico: hb,
        smnVigente: SMN,
        esPlanillaDiferencia: true,
        baseCalculo: dif,
        porcentajeAporte: 10,
        montoAporte: apDif,
        cargo: af.cargo || 'DEPENDIENTE',
        observacion: 'Nivelación al SMN Bs 3.300,00',
      });
    }
  }

  const totalConsolidado = redondear(totalGeneral10 + totalNivelacion10);
  return {
    numeroEmpleados: afiliados.length,
    totalSalario,
    totalGeneral10,
    totalNivelacion10,
    totalConsolidado,
    detalles,
  };
}

async function crearMesAlDia(empresa, gestion, mes, nomina, adminId) {
  const existente = await prisma.planillaSalarios.findUnique({
    where: {
      empresaId_periodoGestion_periodoMes: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
      },
    },
  });
  if (existente) return;

  const periodoStr = `${gestion}-${String(mes).padStart(2, '0')}`;
  const fechaLim = calcularFechaLimite(gestion, mes);
  const fechaLimIso = isoFecha(fechaLim);
  const mesPago = mes < 12 ? mes + 1 : 12;
  const fechaPagoIso = `${gestion}-${String(mesPago).padStart(2, '0')}-15`;
  const fechaPagoDate = new Date(`${fechaPagoIso}T14:00:00.000Z`);
  const codigoCut = `NTC-DEMO-26-${String(empresa.id).padStart(2, '0')}${String(mes).padStart(2, '0')}`;
  const comprobante = `DEP-2026-E${String(empresa.id).padStart(2, '0')}-M${String(mes).padStart(2, '0')}`;

  // 1. Crear planilla en BORRADOR (presentadaEn = null) para insertar detalles sin activar bloqueo de nómina presentada
  const planilla = await prisma.planillaSalarios.create({
    data: {
      empresaId: empresa.id,
      periodoGestion: gestion,
      periodoMes: mes,
      fechaPresentacion: new Date(`${fechaPagoIso}T00:00:00.000Z`),
      numeroEmpleados: nomina.numeroEmpleados,
      tipoPlanilla: 'MENSUAL',
      estado: 'BORRADOR',
      totalAporte: nomina.totalConsolidado,
      observaciones: `Declaración mensual ${periodoStr} aprobada y conciliada.`,
      usuarioRegistroId: adminId,
    },
  });

  if (nomina.detalles.length > 0) {
    await prisma.detalleAporte.createMany({
      data: nomina.detalles.map((d) => ({ ...d, planillaId: planilla.id })),
    });
  }

  // 2. Marcar como presentada
  await prisma.planillaSalarios.update({
    where: { id: planilla.id },
    data: {
      estado: 'PRESENTADA',
      codigoTramite: codigoCut,
      presentadaEn: fechaPagoDate,
      clavePresentacion: `CLAVE-${codigoCut}`,
      versionPortal: 1,
    },
  });

  const pagoObj = {
    banco: 'Banco Unión S.A.',
    monto: nomina.totalConsolidado.toFixed(2),
    fechaPago: fechaPagoIso,
    usuarioId: adminId,
    comprobante,
    funcionario: 'Administrador Sistema',
    verificadoEn: fechaPagoDate.toISOString(),
    fechaPresencial: fechaPagoIso,
  };

  // 3. Crear expediente PENDIENTE con pagoVerificado
  const decId = crypto.randomUUID();
  const decisionId = crypto.randomUUID();
  const reciboId = crypto.randomUUID();
  const numeroRecibo = `REC-${decisionId.toUpperCase()}`;

  await prisma.declaracionGestion.create({
    data: {
      id: decId,
      envioId: `ENV-${codigoCut}`,
      codigo: codigoCut,
      empresaId: empresa.id,
      planillaId: planilla.id,
      periodo: periodoStr,
      recibidoEn: fechaPagoDate,
      diaPresentacion: fechaPagoIso,
      fechaLimite: fechaLimIso,
      fueraPlazo: false,
      estado: 'PENDIENTE',
      revision: 1,
      total: nomina.totalConsolidado.toFixed(2),
      pagoVerificado: pagoObj,
      datos: {
        portal: { version: 1, periodo: periodoStr, codigoTramite: codigoCut },
        resumen: {
          trabajadores: nomina.numeroEmpleados,
          totalGanado: nomina.totalSalario,
          aporteGeneral10: nomina.totalGeneral10,
          aporteDiferenciaSmn10: nomina.totalNivelacion10,
          totalConsolidado: nomina.totalConsolidado,
        },
      },
    },
  });

  // 4. Registrar decisión APROBADA mientras el expediente sigue PENDIENTE
  await prisma.decisionGestion.create({
    data: {
      id: decisionId,
      declaracionId: decId,
      claveOperacion: `OP-${codigoCut}`,
      tipo: 'APROBADA',
      usuarioId: adminId,
      funcionario: 'Administrador Sistema',
      fecha: fechaPagoDate,
      motivo: 'Conciliación bancaria exacta verificada en ventanilla.',
      checklist: [
        { tipo: 'COT01', verificado: true },
        { tipo: 'PLANILLAS', verificado: true },
        { tipo: 'PAGO', verificado: true },
      ],
    },
  });

  // 5. Cerrar expediente como APROBADA
  await prisma.declaracionGestion.update({
    where: { id: decId },
    data: { estado: 'APROBADA' },
  });

  // 6. Emitir recibo oficial
  const datosRecibo = {
    nit: empresa.nit,
    af06: {
      aporte: nomina.totalConsolidado.toFixed(2),
      general: nomina.totalGeneral10.toFixed(2),
      salario: nomina.totalSalario.toFixed(2),
      diasMora: 0,
      recargos: '0.00',
      regional: empresa.regionalPatronal || 'REGIONAL LA PAZ',
      intereses: '0.00',
      nivelacion: nomina.totalNivelacion10.toFixed(2),
      desgloseMora: false,
      trabajadores: nomina.numeroEmpleados,
      actualizacion: '0.00',
      multaIntereses: '0.00',
      multaPlanillas: '0.00',
      complementarios: '0.00',
      conceptoAportes: 'Enfermedad, maternidad, riesgo profesional',
    },
    pago: pagoObj,
    fecha: fechaPagoDate.toISOString(),
    saldo: '0.00',
    codigo: codigoCut,
    numero: numeroRecibo,
    pagado: nomina.totalConsolidado.toFixed(2),
    periodo: periodoStr,
    version: 2,
    patronal: empresa.accesoPortal?.numeroPatronal || empresa.numeroPatronal,
    empresaId: empresa.id,
    decisionId,
    funcionario: 'Administrador Sistema',
    razonSocial: empresa.razonSocial,
    declaracionId: decId,
    totalDeclarado: nomina.totalConsolidado.toFixed(2),
    numeroComplementaria: null,
  };
  const sello = crypto.createHash('sha256').update(JSON.stringify(datosRecibo)).digest('hex');

  await prisma.reciboGestion.create({
    data: {
      id: reciboId,
      decisionId,
      numero: numeroRecibo,
      fecha: fechaPagoDate,
      total: nomina.totalConsolidado.toFixed(2),
      datos: datosRecibo,
      sello,
    },
  });

  // 7. Sincronizar estado de planilla y matriz de control de aportes
  await prisma.planillaSalarios.update({
    where: { id: planilla.id },
    data: { estado: 'APROBADA' },
  });

  await prisma.matrizControlAportes.upsert({
    where: {
      empresaId_periodoGestion_periodoMes: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
      },
    },
    update: {
      estadoAporte: 'VIGENTE',
      fechaVencimiento: fechaLim,
      fechaPago: new Date(`${fechaPagoIso}T00:00:00.000Z`),
      planillaSalariosId: planilla.id,
      montoAdeudado: 0,
      observaciones: `Recibo oficial ${numeroRecibo} (${codigoCut}).`,
    },
    create: {
      empresaId: empresa.id,
      periodoGestion: gestion,
      periodoMes: mes,
      estadoAporte: 'VIGENTE',
      fechaVencimiento: fechaLim,
      fechaPago: new Date(`${fechaPagoIso}T00:00:00.000Z`),
      planillaSalariosId: planilla.id,
      montoAdeudado: 0,
      observaciones: `Recibo oficial ${numeroRecibo} (${codigoCut}).`,
    },
  });
}

async function crearMesImpago(empresa, gestion, mes, nomina, estadoMatriz = 'EN_MORA', fechaVencOverride = null) {
  const fechaLim = fechaVencOverride
    ? new Date(`${fechaVencOverride}T00:00:00.000Z`)
    : calcularFechaLimite(gestion, mes);

  let planilla = await prisma.planillaSalarios.findUnique({
    where: {
      empresaId_periodoGestion_periodoMes: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
      },
    },
  });

  if (!planilla) {
    planilla = await prisma.planillaSalarios.create({
      data: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
        fechaPresentacion: fechaLim,
        numeroEmpleados: nomina.numeroEmpleados,
        tipoPlanilla: 'MENSUAL',
        estado: 'EN_MORA',
        totalAporte: nomina.totalConsolidado,
        presentadaEn: null, // Permite que el empleador declare este período en el Portal sin bloqueo de inmutabilidad
        observaciones: `Período ${gestion}-${String(mes).padStart(2, '0')} pendiente de regularización.`,
      },
    });
    if (nomina.detalles.length > 0) {
      await prisma.detalleAporte.createMany({
        data: nomina.detalles.map((d) => ({ ...d, planillaId: planilla.id })),
      });
    }
  }

  const importeDeuda = Number(planilla.totalAporte || nomina.totalConsolidado);

  await prisma.matrizControlAportes.upsert({
    where: {
      empresaId_periodoGestion_periodoMes: {
        empresaId: empresa.id,
        periodoGestion: gestion,
        periodoMes: mes,
      },
    },
    update: {
      estadoAporte: estadoMatriz,
      fechaVencimiento: fechaLim,
      fechaPago: null,
      planillaSalariosId: planilla.id,
      montoAdeudado: importeDeuda,
    },
    create: {
      empresaId: empresa.id,
      periodoGestion: gestion,
      periodoMes: mes,
      estadoAporte: estadoMatriz,
      fechaVencimiento: fechaLim,
      fechaPago: null,
      planillaSalariosId: planilla.id,
      montoAdeudado: importeDeuda,
      observaciones: `Obligación patronal pendiente (${estadoMatriz}).`,
    },
  });
}

async function main() {
  const admin = await prisma.usuario.findFirst({
    where: { estado: 'activo', rol: { codigo: 'admin' } },
  });
  const adminId = admin ? admin.id : 1;

  for (const cfg of CONFIG_EMPRESAS) {
    const empresa = await prisma.empresa.findUnique({
      where: { id: cfg.id },
      include: {
        accesoPortal: true,
        afiliaciones: {
          where: { estado: { in: ['ACTIVA', 'ACTIVO', 'PENDIENTE'] } },
          include: { persona: true },
          orderBy: { id: 'asc' },
        },
      },
    });
    if (!empresa) continue;

    const fechaAfDate = new Date(`${cfg.fechaAfiliacion}T00:00:00.000Z`);

    // 1. Actualizar fechaAfiliacion de la empresa (enero–mayo 2026)
    await prisma.empresa.update({
      where: { id: cfg.id },
      data: { fechaAfiliacion: fechaAfDate },
    });

    // 2. Sincronizar fechaInicio de los trabajadores dependientes con la fechaAfiliacion de la empresa
    await prisma.afiliacion.updateMany({
      where: { empleadorId: cfg.id },
      data: { fechaInicio: fechaAfDate },
    });

    const nomina = calcularNominaEmpresa(empresa.afiliaciones);

    // 3. Crear meses pagados al día desde fechaAfiliacion
    for (const mes of cfg.mesesAlDia || []) {
      await crearMesAlDia(empresa, 2026, mes, nomina, adminId);
    }

    // 4. Crear meses en mora / convenio / coactivo con importe base según padrón y presentadaEn = null
    for (const mes of cfg.mesesMora || []) {
      const aj = cfg.ajustarVencimientoMatriz?.[mes];
      await crearMesImpago(empresa, 2026, mes, nomina, aj?.estadoAporte || 'EN_MORA', aj?.fechaVencimiento || null);
    }
    for (const mes of cfg.mesesConvenio || []) {
      await crearMesImpago(empresa, 2026, mes, nomina, 'EN_CONVENIO');
    }
    for (const mes of cfg.mesesCoactivo || []) {
      const aj = cfg.ajustarVencimientoMatriz?.[mes];
      await crearMesImpago(empresa, 2026, mes, nomina, aj?.estadoAporte || 'COACTIVO', aj?.fechaVencimiento || null);
    }

    // 5. Asegurar estado EN_MORA en meses con borradores vencidos (ej. empresa #1 mar–jun)
    for (const mes of cfg.forzarMoraExistentes || []) {
      const pl = await prisma.planillaSalarios.findUnique({
        where: { empresaId_periodoGestion_periodoMes: { empresaId: cfg.id, periodoGestion: 2026, periodoMes: mes } },
      });
      const fechaLim = calcularFechaLimite(2026, mes);
      const monto = pl && Number(pl.totalAporte) > 0 ? Number(pl.totalAporte) : nomina.totalConsolidado;
      if (pl && Number(pl.totalAporte) <= 0 && !pl.presentadaEn) {
        await prisma.planillaSalarios.update({
          where: { id: pl.id },
          data: { totalAporte: monto, numeroEmpleados: nomina.numeroEmpleados },
        });
      }
      await prisma.matrizControlAportes.upsert({
        where: { empresaId_periodoGestion_periodoMes: { empresaId: cfg.id, periodoGestion: 2026, periodoMes: mes } },
        update: {
          estadoAporte: 'EN_MORA',
          fechaVencimiento: fechaLim,
          planillaSalariosId: pl?.id ?? null,
          montoAdeudado: monto,
        },
        create: {
          empresaId: cfg.id,
          periodoGestion: 2026,
          periodoMes: mes,
          estadoAporte: 'EN_MORA',
          fechaVencimiento: fechaLim,
          planillaSalariosId: pl?.id ?? null,
          montoAdeudado: monto,
          observaciones: `Borrador vencido pendiente de presentación (2026-${String(mes).padStart(2, '0')}).`,
        },
      });
    }

    // 6. Ajustar vencimientos específicos en matriz (para etapas Nota de Aviso / Cargo / Coactivo)
    if (cfg.ajustarVencimientoMatriz) {
      for (const [mesStr, aj] of Object.entries(cfg.ajustarVencimientoMatriz)) {
        const mes = Number(mesStr);
        await prisma.matrizControlAportes.updateMany({
          where: { empresaId: cfg.id, periodoGestion: 2026, periodoMes: mes },
          data: {
            fechaVencimiento: new Date(`${aj.fechaVencimiento}T00:00:00.000Z`),
            estadoAporte: aj.estadoAporte,
          },
        });
      }
    }

    console.log(`✔ #${empresa.id} ${empresa.numeroPatronal} | ${empresa.razonSocial} -> fechaAfiliacion=${cfg.fechaAfiliacion} (aporte base Bs ${nomina.totalConsolidado.toFixed(2)})`);
  }

  // Actualizar textos de períodos en notas de aviso demo para coherencia documental
  await prisma.notaAviso.updateMany({
    where: { numeroNota: 'NAV-DEMO-2026-002' },
    data: { periodosDeudores: 'agosto 2026 - octubre 2026' },
  });
  await prisma.notaAviso.updateMany({
    where: { numeroNota: 'NAV-DEMO-2026-003' },
    data: { periodosDeudores: 'junio 2026 - octubre 2026' },
  });
  await prisma.informeCoactivo.updateMany({
    where: { empresaId: 11 },
    data: { detallePeriodos: 'junio 2026 - octubre 2026 (5 meses)' },
  });
}

main()
  .catch((err) => {
    console.error('Error configurando afiliación demo 2026:', err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
