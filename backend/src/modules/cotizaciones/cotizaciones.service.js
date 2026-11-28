const { Prisma } = require('@prisma/client');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const UfvService = require('../../services/ufv.service');
const LiquidacionPortal = require('../../services/liquidacion-portal.service');
const { rechazarUfvManual } = require('../../services/liquidacion-portal');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const portalPeriodos = require('./portal-empleador-periodos.service');

/**
 * Módulo de Cotizaciones, Planillas y Control de Mora (CSC / ASUSS / DS 25714).
 *
 * Modelos Prisma cubiertos:
 * - PlanillaSalarios (pls_)
 * - DetalleAporte (dap_)
 * - MatrizControlAportes (mca_)
 * - LiquidacionMora (lqm_)
 * - SancionPlanilla (spl_)
 * - NotaAviso (nav_)
 * - NotaCargo (nca_)
 * - InformeCoactivo (ipc_)
 * - ConvenioPago (cvp_)
 * - CuotaConvenio (cuc_)
 * - BloqueoMora (blm_)
 */

const TIPOS_PLANILLA = ['ACTIVO_10', 'PASIVO_3', 'DIFERENCIA_SMN'];
const ESTADOS_PLANILLA = ['BORRADOR', 'PRESENTADA', 'OBSERVADA', 'APROBADA'];
const ESTADOS_APORTE = ['PENDIENTE', 'VIGENTE', 'EN_MORA', 'EN_CONVENIO', 'COACTIVO'];

const SMN_VIGENTE_DEFECTO = 3300.0;
const MONTO_MAXIMO = 999999999999.99;

const NOMBRES_MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

// ─────────────────────────────────────────────────────────────────────────────
// CÁLCULO Y SIMULACIÓN DE APORTES (SMN & LEY)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Simulador patronal (10 % activo, 3 % rentista, diferencia SMN).
 *
 * La nivelación al SMN (3.300 Bs) se evalúa estrictamente sobre el Haber Básico
 * (`haberBasico < 3300`) para trabajadores activos (excluye rentistas `PASIVO_3`),
 * incluso cuando los bonos eleven el `totalGanado` por encima del SMN:
 * - Tabla 1 (Planilla General): `aporteBase10 = totalGanado * 0.10`
 * - Tabla 2 (Diferencia SMN): `diferenciaSmn = 3300 - haberBasico`, `aporteDiferencia10 = diferenciaSmn * 0.10`
 * - Consolidado por trabajador (`ACTIVO_10`): `aporteTotalTrabajador = aporteBase10 + aporteDiferencia10`
 */
function calcularAporteIndividual({
  totalGanado,
  haberBasico,
  tipoPlanilla = 'ACTIVO_10',
  smnVigente = SMN_VIGENTE_DEFECTO,
}) {
  const tg = Number(totalGanado) || 0;
  const hb = haberBasico !== undefined && haberBasico !== null ? Number(haberBasico) || 0 : tg;
  const smn = Number(smnVigente) > 0 ? Number(smnVigente) : SMN_VIGENTE_DEFECTO;
  const tipo = String(tipoPlanilla).toUpperCase();
  const esRentista = tipo === 'PASIVO_3';

  const pct = esRentista ? 3.0 : 10.0;
  const esMenorSmn = !esRentista && hb < smn;

  const aporteBase10 = Number(((tg * pct) / 100).toFixed(2));
  const diferenciaSmn = esMenorSmn ? Number(Math.max(0, smn - hb).toFixed(2)) : 0;
  const aporteDiferencia10 = esMenorSmn ? Number(((diferenciaSmn * 10.0) / 100).toFixed(2)) : 0;
  const aporteTotalTrabajador = Number((aporteBase10 + aporteDiferencia10).toFixed(2));

  let esPlanillaDiferencia = false;
  let baseCalculo = tg;
  let montoAporte = aporteBase10;

  if (tipo === 'DIFERENCIA_SMN') {
    esPlanillaDiferencia = !esRentista && hb < smn;
    baseCalculo = esPlanillaDiferencia ? Math.max(0, smn - hb) : 0;
    montoAporte = Number(((baseCalculo * 10.0) / 100).toFixed(2));
  } else if (esMenorSmn) {
    esPlanillaDiferencia = true;
    baseCalculo = diferenciaSmn;
    montoAporte = aporteTotalTrabajador;
  }

  return {
    esPlanillaDiferencia,
    esMenorSmn,
    smnVigente: smn,
    baseCalculo: Number(baseCalculo.toFixed(2)),
    porcentajeAporte: pct,
    montoAporte,
    totalGanado: tg,
    haberBasico: hb,
    aporteBase10,
    diferenciaSmn,
    aporteDiferencia10,
    aporteTotalTrabajador,
  };
}

// Alias requerido por la especificación: calcularAporte(payload)
function calcularAporte(payload = {}) {
  return calcularAporteIndividual(payload);
}

// ─────────────────────────────────────────────────────────────────────────────
// PLANILLAS DE SALARIOS (CABECERA Y DETALLE)
// ─────────────────────────────────────────────────────────────────────────────

const includePlanilla = {
  detalles: { orderBy: { id: 'asc' } },
  sancion: true,
  liquidaciones: { orderBy: { id: 'desc' } },
  matrizControl: true,
};

async function listarPlanillas(empresaId, filtros = {}) {
  const where = {};
  if (empresaId) where.empresaId = enteroPositivo(empresaId, 'empresaId');
  if (filtros.periodoGestion) where.periodoGestion = Number(filtros.periodoGestion);
  if (filtros.periodoMes) where.periodoMes = Number(filtros.periodoMes);
  if (filtros.tipoPlanilla) where.tipoPlanilla = String(filtros.tipoPlanilla);
  if (filtros.estado) where.estado = String(filtros.estado);

  if (where.empresaId) {
    await validarEmpresa(where.empresaId);
  }

  const planillas = await prisma.planillaSalarios.findMany({
    where,
    include: includePlanilla,
    orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
  });

  return planillas.map(mapPlanillaSalarios);
}

// Alias listarPlanillasPorEmpresa
async function listarPlanillasPorEmpresa(empresaId) {
  return listarPlanillas(empresaId);
}

async function obtenerPlanilla(param1, param2) {
  let plsId;
  let empId = null;

  if (param2 !== undefined && param2 !== null) {
    empId = enteroPositivo(param1, 'empresaId');
    plsId = enteroPositivo(param2, 'planillaId');
  } else {
    plsId = enteroPositivo(param1, 'planillaId');
  }

  const where = { id: plsId };
  if (empId) where.empresaId = empId;

  const planilla = await prisma.planillaSalarios.findUnique({
    where,
    include: includePlanilla,
  });

  if (!planilla) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  return mapPlanillaSalarios(planilla);
}

/**
 * Valida la regla de correlatividad temporal (CSC / DS 25714):
 * No se permite registrar ni aprobar un período si el período inmediato anterior
 * se encuentra PENDIENTE o EN_MORA en la MatrizControlAportes.
 */
async function validarReglaCorrelatividad(empresaId, gestion, mes) {
  const mesAnterior = mes === 1 ? 12 : mes - 1;
  const gestionAnterior = mes === 1 ? gestion - 1 : gestion;

  const controlAnterior = await prisma.matrizControlAportes.findUnique({
    where: {
      empresaId_periodoGestion_periodoMes: {
        empresaId,
        periodoGestion: gestionAnterior,
        periodoMes: mesAnterior,
      },
    },
  });

  if (controlAnterior && (controlAnterior.estadoAporte === 'PENDIENTE' || controlAnterior.estadoAporte === 'EN_MORA')) {
    throw new ApiError(
      400,
      'regla_correlatividad',
      `Regla de Correlatividad violada: el período anterior (${mesAnterior}/${gestionAnterior}) está en estado ${controlAnterior.estadoAporte}. Regularice los aportes adeudados antes de presentar este período.`
    );
  }
}

/**
 * Calcula la fecha límite de presentación sin sanción (último día del mes siguiente).
 */
function calcularFechaLimite(gestion, mes) {
  return new Date(require('../../services/liquidacion-portal').fechaObligacion(gestion, mes));
}

async function crearPlanilla(empresaId, datos, req = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const cabecera = validarCabeceraPlanilla(datos);
  const lineasEntrada = datos.lineas || datos.detalles;
  if (!Array.isArray(lineasEntrada) || lineasEntrada.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La planilla debe contener al menos una línea de trabajador');
  }

  // Validar regla de correlatividad temporal contra MatrizControlAportes
  if (!datos.ignorarCorrelatividad) {
    await validarReglaCorrelatividad(id, cabecera.periodoGestion, cabecera.periodoMes);
  }

  // Procesar y calcular líneas de aporte
  let totalAporteCalculado = 0;
  const lineasProcesadas = lineasEntrada.map((linea, idx) => {
    const tg = monto(linea.totalGanado ?? linea.dap_total_ganado, `totalGanado de línea ${idx + 1}`);
    const hb = monto(linea.haberBasico ?? linea.dap_haber_basico, `haberBasico de línea ${idx + 1}`);
    const calc = calcularAporteIndividual({
      totalGanado: tg,
      haberBasico: hb,
      tipoPlanilla: cabecera.tipoPlanilla,
    });

    totalAporteCalculado += calc.montoAporte;

    return {
      ciTrabajador: textoOpcional(linea.ciTrabajador || linea.dap_ci_trabajador),
      nombreTrabajador: textoOpcional(linea.nombreTrabajador || linea.dap_nombre_trabajador),
      cargo: textoOpcional(linea.cargo || linea.dap_cargo),
      totalGanado: tg,
      haberBasico: hb,
      smnVigente: calc.smnVigente,
      esPlanillaDiferencia: calc.esPlanillaDiferencia,
      baseCalculo: calc.baseCalculo,
      porcentajeAporte: calc.porcentajeAporte,
      montoAporte: calc.montoAporte,
      observacion: textoOpcional(linea.observacion || linea.dap_observacion),
    };
  });

  totalAporteCalculado = redondear(totalAporteCalculado);

  const fechaPresentacion = cabecera.fechaPresentacion;
  const fechaLimite = calcularFechaLimite(cabecera.periodoGestion, cabecera.periodoMes);

  // Sanción DS 25714 si se presentó fuera de plazo
  let sancionData = null;
  if (fechaPresentacion > fechaLimite) {
    const diffMs = fechaPresentacion.getTime() - fechaLimite.getTime();
    const mesesAtraso = Math.max(1, Math.ceil(diffMs / (1000 * 60 * 60 * 24 * 30)));
    const montoMulta = redondear(totalAporteCalculado * 0.01 * mesesAtraso);

    sancionData = {
      fechaLimitePresentacion: fechaLimite,
      fechaPresentacion,
      mesesAtraso,
      montoBase: totalAporteCalculado,
      montoMulta,
      estado: 'PENDIENTE',
      observaciones: `Multa por presentación tardía (${mesesAtraso} mes(es) de atraso - DS 25714)`,
    };
  }

  const usuarioId = req?.usuario?.id ?? null;
  const estadoPlanilla = datos.estado ? String(datos.estado).toUpperCase() : 'PRESENTADA';
  if (!ESTADOS_PLANILLA.includes(estadoPlanilla)) {
    throw new ApiError(400, 'datos_invalidos', `Estado inválido. Valores aceptados: ${ESTADOS_PLANILLA.join(', ')}`);
  }
  if (estadoPlanilla === 'APROBADA') throw new ApiError(409, 'gestion_planillas_requerida', 'Registre la planilla y verifique el pago para aprobarla.');

  try {
    const planillaCreada = await prisma.$transaction(async (tx) => {
      await require('../gestion-planillas/correlatividad').bloquearEmpresa(tx, id);
      const p = await tx.planillaSalarios.create({
        data: {
          empresaId: id,
          periodoGestion: cabecera.periodoGestion,
          periodoMes: cabecera.periodoMes,
          fechaPresentacion,
          numeroEmpleados: lineasProcesadas.length,
          tipoPlanilla: cabecera.tipoPlanilla,
          estado: estadoPlanilla,
          totalAporte: totalAporteCalculado,
          observaciones: cabecera.observaciones,
          usuarioRegistroId: usuarioId,
          detalles: {
            create: lineasProcesadas,
          },
          ...(sancionData ? { sancion: { create: sancionData } } : {}),
        },
        include: includePlanilla,
      });

      // Crear o actualizar la fila correspondiente en la matriz de control de aportes
      await tx.matrizControlAportes.upsert({
        where: {
          empresaId_periodoGestion_periodoMes: {
            empresaId: id,
            periodoGestion: cabecera.periodoGestion,
            periodoMes: cabecera.periodoMes,
          },
        },
        create: {
          empresaId: id,
          periodoGestion: cabecera.periodoGestion,
          periodoMes: cabecera.periodoMes,
          estadoAporte: 'PENDIENTE',
          fechaVencimiento: fechaLimite,
          planillaSalariosId: p.id,
          montoAdeudado: totalAporteCalculado,
          observaciones: `Declarada mediante Planilla #${p.id}`,
        },
        update: {
          planillaSalariosId: p.id,
          montoAdeudado: totalAporteCalculado,
          observaciones: `Actualizada con Planilla #${p.id}`,
        },
      });

      return p;
    });

    return mapPlanillaSalarios(planillaCreada);
  } catch (err) {
    if (err?.code === 'P2002') {
      throw new ApiError(
        409,
        'periodo_duplicado',
        `Esta empresa ya tiene una planilla de salarios registrada para el período ${cabecera.periodoMes}/${cabecera.periodoGestion}`
      );
    }
    throw err;
  }
}

/**
 * Autenticación ligera para el Portal Externo del Empleador.
 */
async function autenticarEmpleadorPortal(body) {
  return require('../gestion-planillas/acceso-portal').autenticar(body);
}

async function cambiarPasswordPortal(body, token) {
  return require('../gestion-planillas/acceso-portal').cambiarPassword(body, token);
}

async function listarEmpresasDemoPortal() {
  try {
    const empresasDb = await prisma.empresa.findMany({
      take: 6,
      select: { id: true, razonSocial: true, nit: true, sector: true, tipoEmpleador: true, nroResolucionAsuss: true },
    });
    if (empresasDb && empresasDb.length > 0) {
      return empresasDb.map((e) => ({
        emp_id: e.id,
        id: e.id,
        razonSocial: e.razonSocial,
        nit: e.nit,
        numeroPatronal: e.nroResolucionAsuss || `01-${String(e.nit).slice(0, 7)}-01`,
        sector: e.sector,
        tipoEmpleador: e.tipoEmpleador || e.sector || 'PRIVADO',
      }));
    }
  } catch (_) {}
  return [];
}

async function listarMisDeclaracionesPortal(empresaId) {
  return require('../gestion-planillas/portal-integracion.service').historial(enteroPositivo(empresaId, 'empresaId'));
}

function formatearFechaOvt(valor, defecto = '') {
  if (!valor) return defecto;
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return defecto;
    const d = String(valor.getUTCDate()).padStart(2, '0');
    const m = String(valor.getUTCMonth() + 1).padStart(2, '0');
    const y = valor.getUTCFullYear();
    return `${d}/${m}/${y}`;
  }
  const s = String(valor).trim();
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  return s || defecto;
}

/**
 * Realiza el cálculo formal de nómina digital:
 * - Tabla 1: Planilla General de Sueldos (10% sobre Total Ganado real)
 * - Tabla 2 Lic. Yanine: Planilla Adicional por Diferencia al SMN (3.300 Bs)
 * - Cuadro Resumen Contable Oficial de 3 Renglones para depósito bancario
 */
function calcularLiquidacionNominaDigital(trabajadores = [], reglasPortal = false) {
  const SMN = SMN_VIGENTE_DEFECTO; // 3.300 Bs
  let totalGanadoGlobal = 0;
  let totalHaberBasico = 0;
  let totalBonoAntiguedad = 0;
  let totalBonoProduccion = 0;
  let totalSubsidioFrontera = 0;
  let totalTrabajoExtraordinario = 0;
  let totalPagoDominical = 0;
  let totalOtrosBonos = 0;
  let totalAporteGeneral10 = 0;
  let totalDiferenciaSmn = 0;
  let totalAporteDiferencia10 = 0;
  let totalAfp1271 = 0;
  let totalRcIva = 0;
  let totalOtrosDesc = 0;
  let totalDescuentosGlobal = 0;
  let totalLiquidoPagable = 0;

  const trabajadoresCalculados = trabajadores.map((t, idx) => {
    const hb = Number(t.haberBasico ?? t.dap_haber_basico ?? 0) || 0;
    const bAnt = Number(t.bonoAntiguedad ?? 0) || 0;
    const bProd = Number(t.bonoProduccion ?? 0) || 0;
    const sFron = Number(t.subsidioFrontera ?? 0) || 0;
    const tExt = Number(t.trabajoExtraordinario ?? 0) || 0;
    const pDom = Number(t.pagoDominical ?? 0) || 0;
    const oBon = Number(t.otrosBonos ?? 0) || 0;

    // Total Ganado: si viene definido o suma de columnas 1 a 7
    let tg = Number(t.totalGanado ?? t.dap_total_ganado);
    if (reglasPortal || isNaN(tg) || tg === 0) {
      tg = Number((hb + bAnt + bProd + sFron + tExt + pDom + oBon).toFixed(2));
      if (!reglasPortal && tg === 0 && hb > 0) tg = hb;
    }

    // Retención AFP 12.71%
    const afp = Number((tg * 0.1271).toFixed(2));
    const rcIva = Number(Number(t.rcIva || 0).toFixed(2));
    const oDesc = Number(Number(t.otrosDescuentos || 0).toFixed(2));
    const tDesc = Number((afp + rcIva + oDesc).toFixed(2));
    const liq = Number((tg - tDesc).toFixed(2));

    // Cálculos de las 2 Tablas (Lic. Yanine / Art. 7 DS 25714)
    // La nivelación al SMN se evalúa sobre el Haber Básico (haberBasico < 3.300 Bs), excluyendo rentistas (3%).
    const esRentistaPortal = t.tipoPersonal === 'RENTISTA' || Number(t.porcentajeAporte) === 3;
    const aporteGeneral10 = Number((tg * (esRentistaPortal ? 0.03 : 0.10)).toFixed(2));
    const esMenorSmn = !esRentistaPortal && hb < SMN;
    const diferenciaSmn = esMenorSmn ? Number(Math.max(0, SMN - hb).toFixed(2)) : 0;
    const aporteDiferencia10 = esMenorSmn ? Number((diferenciaSmn * 0.10).toFixed(2)) : 0;
    const aporteTotalTrabajador = Number((aporteGeneral10 + aporteDiferencia10).toFixed(2));

    totalGanadoGlobal += tg;
    totalHaberBasico += hb;
    totalBonoAntiguedad += bAnt;
    totalBonoProduccion += bProd;
    totalSubsidioFrontera += sFron;
    totalTrabajoExtraordinario += tExt;
    totalPagoDominical += pDom;
    totalOtrosBonos += oBon;
    totalAporteGeneral10 += aporteGeneral10;
    totalDiferenciaSmn += diferenciaSmn;
    totalAporteDiferencia10 += aporteDiferencia10;
    totalAfp1271 += afp;
    totalRcIva += rcIva;
    totalOtrosDesc += oDesc;
    totalDescuentosGlobal += tDesc;
    totalLiquidoPagable += liq;

    return {
      nro: idx + 1,
      ci: String(t.ci || t.ciTrabajador || t.dap_ci_trabajador || '').trim(),
      apellidosNombres: String(
        t.apellidosNombres || t.nombreTrabajador || t.dap_nombre_trabajador || ''
      ).trim(),
      paisNacionalidad: String(t.paisNacionalidad || t.pais || '').trim(),
      fechaNacimiento: formatearFechaOvt(t.fechaNacimiento || t.fNac, ''),
      sexo: String(t.sexo || '').trim().toUpperCase(),
      cargo: String(t.cargo || t.dap_cargo || 'EMPLEADO').trim(),
      fechaIngreso: formatearFechaOvt(t.fechaIngreso || t.fIng, ''),
      horasDia: Number(t.horasDia) || (esMenorSmn ? 4 : 8),
      diasPagados: Number(t.diasPagados) || 30,
      haberBasico: hb,
      bonoAntiguedad: bAnt,
      bonoProduccion: bProd,
      subsidioFrontera: sFron,
      trabajoExtraordinario: tExt,
      pagoDominical: pDom,
      otrosBonos: oBon,
      totalGanado: tg,
      afp,
      rcIva,
      otrosDescuentos: oDesc,
      totalDescuentos: tDesc,
      liquidoPagable: liq,
      firma: String(t.firma || '').trim(),
      tipoPersonal: t.tipoPersonal || 'PERMANENTE',
      // Dimensiones de Aporte Legal CSC:
      esMenorSmn,
      smnVigente: SMN,
      diferenciaSmn,
      aporteGeneral10,
      aporteDiferencia10,
      aporteTotalTrabajador,
      condicionLegal: esMenorSmn ? 'Aplica Art. 7 (HB < SMN 3.300 Bs)' : '>= SMN (Normal)',
    };
  });

  const subtotalPlanillaGeneral = Number(totalAporteGeneral10.toFixed(2));
  const subtotalPlanillaDiferencia = Number(totalAporteDiferencia10.toFixed(2));
  const totalConsolidadoAporte = Number((subtotalPlanillaGeneral + subtotalPlanillaDiferencia).toFixed(2));
  const trabajadoresMenoresSmn = trabajadoresCalculados.filter((t) => t.esMenorSmn);
  const totalHaberBasicoBajoSmn = Number(trabajadoresMenoresSmn.reduce((s, t) => s + t.haberBasico, 0).toFixed(2));
  const totalGanadoBajoSmn = Number(trabajadoresMenoresSmn.reduce((s, t) => s + t.totalGanado, 0).toFixed(2));
  const totalAporteEfectivoBajoSmn = Number(trabajadoresMenoresSmn.reduce((s, t) => s + t.aporteTotalTrabajador, 0).toFixed(2));

  return {
    trabajadores: trabajadoresCalculados,
    tabla1_planillaGeneral: {
      titulo: 'Tabla 1: Planilla General de Sueldos (10% sobre Total Ganado real)',
      trabajadores: trabajadoresCalculados,
      totalTrabajadores: trabajadoresCalculados.length,
      totalGanado: Number(totalGanadoGlobal.toFixed(2)),
      subtotalAporteGeneral10: subtotalPlanillaGeneral,
    },
    tabla2_diferenciaSmn: {
      titulo: 'Tabla 2 (Lic. Yanine): Planilla Adicional por Diferencia al SMN (3.300 Bs)',
      normativa: 'Art. 7 Reglamento de Cotizaciones CSC / DS 25714 (Haber Básico < Bs 3.300,00)',
      smnVigente: SMN,
      trabajadores: trabajadoresMenoresSmn,
      cantidadTrabajadoresAfectados: trabajadoresMenoresSmn.length,
      totalHaberBasicoBajoSmn,
      totalGanadoBajoSmn,
      totalDiferenciaSmn: Number(totalDiferenciaSmn.toFixed(2)),
      subtotalAporteDiferencia10: subtotalPlanillaDiferencia,
      totalAporteEfectivoBajoSmn,
    },
    cuadroContable3Renglones: {
      titulo: 'CUADRO RESUMEN DE LIQUIDACIÓN PATRONAL CSC (MONTO OFICIAL PARA DEPÓSITO BANCARIO)',
      renglon1: {
        num: 1,
        concepto: 'Subtotal Aporte Patronal 10% Planilla General de Sueldos (sobre Total Ganado real)',
        monto: subtotalPlanillaGeneral,
      },
      renglon2: {
        num: 2,
        concepto: 'Subtotal Aporte Patronal Adicional por Diferencia al SMN (10% sobre 3.300 - Haber Básico - Art. 7 DS 25714)',
        monto: subtotalPlanillaDiferencia,
      },
      renglon3: {
        num: 3,
        concepto: 'TOTAL APORTE PATRONAL CONSOLIDADO A PAGAR / DEPOSITAR EN BANCO A FAVOR DE LA CSC',
        monto: totalConsolidadoAporte,
      },
    },
    totales: {
      totalTrabajadores: trabajadoresCalculados.length,
      trabajadoresBajoSmn: trabajadoresMenoresSmn.length,
      totalHaberBasico: Number(totalHaberBasico.toFixed(2)),
      totalBonoAntiguedad: Number(totalBonoAntiguedad.toFixed(2)),
      totalBonoProduccion: Number(totalBonoProduccion.toFixed(2)),
      totalSubsidioFrontera: Number(totalSubsidioFrontera.toFixed(2)),
      totalTrabajoExtraordinario: Number(totalTrabajoExtraordinario.toFixed(2)),
      totalPagoDominical: Number(totalPagoDominical.toFixed(2)),
      totalOtrosBonos: Number(totalOtrosBonos.toFixed(2)),
      totalGanadoGlobal: Number(totalGanadoGlobal.toFixed(2)),
      subtotalPlanillaGeneral,
      subtotalPlanillaDiferencia,
      totalConsolidadoAporte,
      totalAfp1271: Number(totalAfp1271.toFixed(2)),
      totalRcIva: Number(totalRcIva.toFixed(2)),
      totalOtrosDesc: Number(totalOtrosDesc.toFixed(2)),
      totalDescuentosGlobal: Number(totalDescuentosGlobal.toFixed(2)),
      totalLiquidoPagable: Number(totalLiquidoPagable.toFixed(2)),
    },
  };
}

/**
 * Autogeneración inteligente de borrador de planilla para el Portal Moderno del Empleador.
 * Inspirado en SIAT en Línea / SIPRUNP / Previred:
 * 1. Busca si la empresa tiene una planilla declarada en el mes inmediato anterior (clonación mensual inteligente).
 * 2. Si no, consulta los trabajadores afiliados activos de esa empresa en el Padrón (Afiliacion).
 * 3. Si no tiene en BD, precarga la nómina base de la empresa con los 4 casos realistas de la CSC
 *    (incluyendo el caso < SMN 3.300 Bs para demostración obligatoria de la Lic. Yanine).
 * 4. Devuelve la nómina completa lista para edición en vivo en la grilla web con todos los campos
 *    oficiales del Ministerio de Trabajo y el cálculo en tiempo real.
 */
async function autogenerarBorradorPlanilla(empresaId, gestion, mes) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await validarEmpresa(id);

  const periodoGestion = Number(gestion) || new Date().getFullYear();
  const periodoMes = Number(mes) >= 1 && Number(mes) <= 12 ? Number(mes) : (new Date().getMonth() + 1);

  const mesAnterior = periodoMes === 1 ? 12 : periodoMes - 1;
  const gestionAnterior = periodoMes === 1 ? periodoGestion - 1 : periodoGestion;

  let origenDatos = 'PADRON_AFILIADOS';
  let descripcionOrigen = 'Sincronizada en vivo desde el Módulo de Afiliaciones de la CSC';
  let trabajadores = [];

  // 1. Sincronización prioritaria con el Padrón de Afiliados Reales de la Empresa en el Módulo de Afiliaciones
  try {
    const afiliados = await prisma.afiliacion.findMany({
      where: {
        empleadorId: id,
        estado: { in: ['ACTIVA', 'ACTIVO', 'PENDIENTE'] },
        condicion: { in: ['TRABAJADOR', 'RENTISTA', 'OTROS'] },
        OR: [
          { fechaFin: null },
          { fechaFin: { gte: new Date() } },
        ],
      },
      include: {
        persona: true,
      },
      orderBy: { id: 'asc' },
    });

    if (afiliados && afiliados.length > 0) {
      // Enriquecer con desglose salarial previo por trabajador si existiera planilla declarada
      const mapaSalariosPrevios = new Map();
      try {
        const planillaPrevia = await prisma.planillaSalarios.findFirst({
          where: { empresaId: id },
          orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
          include: { detalles: { orderBy: { id: 'asc' } } },
        });
        for (const det of planillaPrevia?.detalles || []) {
          if (det.ciTrabajador) {
            mapaSalariosPrevios.set(String(det.ciTrabajador).trim().toUpperCase(), det);
          }
        }
      } catch (_) {}

      origenDatos = 'PADRON_AFILIADOS';
      descripcionOrigen = `Sincronizada en vivo desde el Módulo de Afiliaciones INTEGRA (${afiliados.length} dependientes habilitados)`;
      trabajadores = afiliados.map((a, idx) => {
        const per = a.persona || {};
        const ciPart = per.numeroDocumento || per.ci || '';
        const compl = per.complemento ? `-${per.complemento}` : '';
        const exp = per.lugarExpedicion || per.expedicion || '';
        const ci = `${ciPart}${compl} ${exp}`.trim();

        const nombreCompleto =
          [per.primerApellido, per.segundoApellido, per.nombres]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase() || '';

        const prev = mapaSalariosPrevios.get(ci.toUpperCase())
          || mapaSalariosPrevios.get(String(ciPart).trim().toUpperCase())
          || null;

        const sexo = per.sexo === 'F' ? 'M' : per.sexo === 'M' ? 'V' : per.sexo || 'V';
        const paisNacionalidad = per.nacionalidad ? String(per.nacionalidad).trim() : 'Bolivia';
        const fechaNacimiento = formatearFechaOvt(per.fechaNacimiento, '');
        const cargo = prev?.cargo || a.cargo || 'EMPLEADO';
        const tipoPersonal =
          a.condicion === 'RENTISTA' || Number(prev?.porcentajeAporte) === 3
            ? 'RENTISTA'
            : 'PERMANENTE';
        const fechaIngreso = formatearFechaOvt(a.fechaInicio, '');

        let tg = prev && Number(prev.totalGanado) > 0
          ? Number(prev.totalGanado)
          : Number(a.totalGanado);
        if (!Number.isFinite(tg)) tg = 0;

        let hb;
        let bAnt;
        if (prev && prev.haberBasico !== null && prev.haberBasico !== undefined && Number(prev.haberBasico) > 0) {
          hb = Number(Math.min(tg, Number(prev.haberBasico)).toFixed(2));
          bAnt = Number(Math.max(0, tg - hb).toFixed(2));
        } else {
          hb = Number(tg.toFixed(2));
          bAnt = Number(Math.max(0, tg - hb).toFixed(2));
        }
        const horasDia = hb < SMN_VIGENTE_DEFECTO && tipoPersonal !== 'RENTISTA' ? 4 : 8;

        return {
          nro: idx + 1,
          ci,
          apellidosNombres: nombreCompleto,
          paisNacionalidad,
          fechaNacimiento,
          sexo,
          cargo,
          tipoPersonal,
          fechaIngreso,
          horasDia,
          diasPagados: 30,
          haberBasico: hb,
          bonoAntiguedad: bAnt,
          bonoProduccion: 0,
          subsidioFrontera: 0,
          trabajoExtraordinario: 0,
          pagoDominical: 0,
          otrosBonos: 0,
          totalGanado: tg,
          rcIva: 0,
          otrosDescuentos: 0,
        };
      });
    }
  } catch (err) {
    console.error('Error al consultar afiliados en autogenerarBorradorPlanilla:', err);
  }

  // La nómina digital anterior conserva el desglose; el padrón es la alternativa inicial.
  {
    try {
      let planillaAnterior = await prisma.planillaSalarios.findFirst({
        where: {
          empresaId: id,
          periodoGestion: gestionAnterior,
          periodoMes: mesAnterior,
        },
        include: {
          detalles: { orderBy: { id: 'asc' } },
        },
      });

      if (!planillaAnterior || !planillaAnterior.detalles || planillaAnterior.detalles.length === 0) {
        planillaAnterior = await prisma.planillaSalarios.findFirst({
          where: {
            empresaId: id,
            OR: [{ periodoGestion: { lt: periodoGestion } }, { periodoGestion, periodoMes: { lt: periodoMes } }],
          },
          orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
          include: {
            detalles: { orderBy: { id: 'asc' } },
          },
        });
      }

      if (planillaAnterior?.portalDatos?.trabajadores?.length) {
        origenDatos = 'CLONACION_MES_ANTERIOR';
        descripcionOrigen = `Clonada del período ${planillaAnterior.periodoMes}/${planillaAnterior.periodoGestion}, conservando datos y conceptos salariales.`;
        trabajadores = planillaAnterior.portalDatos.trabajadores.map((t, idx) => ({ ...t, nro: idx + 1 }));
      } else if (!trabajadores.length && planillaAnterior && planillaAnterior.detalles && planillaAnterior.detalles.length > 0) {
        origenDatos = 'CLONACION_MES_ANTERIOR';
        descripcionOrigen = `Clonada automáticamente del período ${planillaAnterior.periodoMes}/${planillaAnterior.periodoGestion} (${planillaAnterior.detalles.length} dependientes)`;
        trabajadores = planillaAnterior.detalles.map((d, idx) => {
          const tg = Number(d.totalGanado) || 0;
          const hb = Number(d.haberBasico) > 0 ? Number(Math.min(tg, Number(d.haberBasico)).toFixed(2)) : tg;
          const bAnt = Number(Math.max(0, tg - hb).toFixed(2));
          const tipoPersonal = Number(d.porcentajeAporte) === 3 ? 'RENTISTA' : 'PERMANENTE';

          return {
            nro: idx + 1,
            ci: d.ciTrabajador || '',
            apellidosNombres: d.nombreTrabajador || '',
            paisNacionalidad: 'Bolivia',
            fechaNacimiento: '',
            sexo: 'V',
            cargo: d.cargo || 'EMPLEADO',
            tipoPersonal,
            fechaIngreso: '',
            horasDia: hb < SMN_VIGENTE_DEFECTO && tipoPersonal !== 'RENTISTA' ? 4 : 8,
            diasPagados: 30,
            haberBasico: hb,
            bonoAntiguedad: bAnt,
            bonoProduccion: 0,
            subsidioFrontera: 0,
            trabajoExtraordinario: 0,
            pagoDominical: 0,
            otrosBonos: 0,
            totalGanado: tg,
            rcIva: 0,
            otrosDescuentos: 0,
          };
        });
      }
    } catch (_) {}
  }

  if (!trabajadores.length) { origenDatos = 'SIN_DATOS'; descripcionOrigen = 'No existen dependientes ni planillas previas en la fuente.'; }
  // Realizar el cálculo contable completo en vivo aplicando las reglas oficiales del portal (incluye Rentistas 3%)
  let liquidacion = calcularLiquidacionNominaDigital(trabajadores, true);
  const acceso = await prisma.accesoPortal.findUnique({ where: { empresaId: id } });
  const actual = await prisma.planillaSalarios.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId: id, periodoGestion, periodoMes } } });
  if (actual?.portalDatos?.trabajadores) liquidacion = calcularLiquidacionNominaDigital(actual.portalDatos.trabajadores, true);
  let codigoTramitePreliminar = (actual?.codigoTramite && !actual.codigoTramite.startsWith('MORA-')) ? actual.codigoTramite : null;
  if (!codigoTramitePreliminar) {
    try {
      codigoTramitePreliminar = await portalPeriodos.obtenerSiguienteCodigoNtcPreliminar(prisma, {
        regional: 'LP',
        gestion: periodoGestion,
      });
    } catch (_) {
      codigoTramitePreliminar = `NTC-LP-${String(periodoGestion).slice(-2)}-000001`;
    }
  }


  return {
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: acceso?.numeroPatronal || null,
      sector: empresa.sector || 'PRIVADO',
      tipoEmpleador: empresa.tipoEmpleador || empresa.sector || 'PRIVADO',
    },
    gestion: periodoGestion,
    mes: periodoMes,
    versionPortal: actual?.versionPortal || 0,
    estado: actual?.estado || null,
    codigoTramitePreliminar,
    origenDatos,
    descripcionOrigen,
    smnVigente: SMN_VIGENTE_DEFECTO,
    ...liquidacion,
  };
}

/**
 * Recibe el JSON de la grilla web editada en pantalla por el contador,
 * calcula las 2 tablas de la Lic. Yanine, genera código PRE-COT-2026-XXXX + SHA-256
 * y guarda la planilla en PlanillaSalarios con estado = 'BORRADOR'.
 */
async function previsualizarLiquidacionPortal(payload, empresaId = null) {
  rechazarUfvManual(payload);
  const trabajadores = payload.trabajadores || payload.lineas || payload.detalles;
  if (!Array.isArray(trabajadores) || !trabajadores.length || trabajadores.length > 10000) {
    throw new ApiError(400, 'datos_invalidos', 'Debe incluir una nómina válida.');
  }
  const empId = empresaId ?? payload.empresaId ?? null;
  return LiquidacionPortal.previsualizar(
    { ...payload, ...(empId ? { empresaId: empId } : {}) },
    calcularLiquidacionNominaDigital(trabajadores, true)
  );
}

async function declararPlanillaEnLineaPortal(empresaId, payload, req = null) {
  rechazarUfvManual(payload);
  const id = enteroPositivo(empresaId, 'empresaId');
  const integracion = require('../gestion-planillas/portal-integracion.service');
  const preparar = async periodo => prepararDeclaracionPortal(id, periodo, req);
  if (payload.accion === 'verificar') {
    return integracion.verificarPeriodo(id, payload.periodo, payload.seleccion, payload.anteriores, preparar);
  }
  if (payload.periodos !== undefined) {
    const filas = await integracion.guardarConjunto(id, payload, preparar);
    return { declaraciones: filas.map(respuestaDeclaracionPortal) };
  }
  if (payload.presentar === true) {
    const confirmado = await integracion.recuperarEnvio(id, payload);
    if (confirmado) return respuestaDeclaracionPortal(confirmado);
    const filas = await integracion.guardarConjunto(id, { ...payload, periodos: [payload] }, preparar);
    return respuestaDeclaracionPortal(filas[0]);
  }
  return respuestaDeclaracionPortal(await integracion.guardar(await preparar(payload)));
}

async function prepararDeclaracionPortal(id, payload, req) {
  rechazarUfvManual(payload);
  const empresa = await validarEmpresa(id);

  const periodoGestion = Number(payload.gestion || payload.periodoGestion) || new Date().getFullYear();
  const periodoMes = enteroMes(payload.mes || payload.periodoMes || (new Date().getMonth() + 1));
  const trabajadoresEntrada = payload.trabajadores || payload.lineas || payload.detalles;

  if (!Array.isArray(trabajadoresEntrada) || trabajadoresEntrada.length === 0 || trabajadoresEntrada.length > 10000 ||
      trabajadoresEntrada.some(t => !t || typeof t !== 'object' || Array.isArray(t))) {
    throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un trabajador en la planilla digital.');
  }

  // Recalcular formalmente todas las líneas
  const calculo = calcularLiquidacionNominaDigital(trabajadoresEntrada, true);
  const liquidacion = await LiquidacionPortal.previsualizar({ ...payload, empresaId: id, gestion: periodoGestion, mes: periodoMes }, calculo);
  if (!liquidacion.resultado) {
    throw new ApiError(422, 'ufv_no_disponible', liquidacion.mensaje + ' Fechas: ' + liquidacion.faltantes.join(', ') + '. Última fecha verificada: ' + (liquidacion.ultimaFechaDisponible || 'sin registros'));
  }
  const seccionC = resumenBasesCot01(calculo);
  const referenciaLiquidacion = {
    fechaPago: liquidacion.fechaPago,
    fechaObligacionFormal: liquidacion.fechaObligacionFormal,
    ufvObligacion: liquidacion.ufvObligacion,
    ufvPago: liquidacion.ufvPago,
    resultado: liquidacion.resultado,
    cot01: {
      regionalMora: payload.regionalMora || 'REGIONAL LA PAZ',
      tipoTramiteCot01: payload.tipoTramiteCot01 || 'REGULAR',
      formCot02Nro: payload.formCot02Nro || '',
      formCot03Nro: payload.formCot03Nro || '',
      formularioInspeccion: payload.formularioInspeccion || '',
      representanteLegal: payload.representanteLegal || null,
      empresaContacto: payload.empresaContacto || null,
      seccionC,
    },
  };

  // Generar hash SHA-256 de los datos declarados y código único de trámite
  const payloadString = JSON.stringify({
    empresaId: id,
    gestion: periodoGestion,
    mes: periodoMes,
    totales: calculo.totales,
    liquidacion: referenciaLiquidacion,
    trabajadores: calculo.trabajadores.map((t) => ({ ci: t.ci, hb: t.haberBasico, tg: t.totalGanado, dif: t.diferenciaSmn })),
  });
  const sha256 = crypto.createHash('sha256').update(payloadString).digest('hex');
  const codigoTramite = 'PENDIENTE_DE_CONFIRMACION';

  // Validar regla de correlatividad estricta y tope calendario en servidor
  // La correlatividad se valida bajo el bloqueo de empresa en guardar().

  // Mapear líneas para DetalleAporte
  const lineasProcesadas = calculo.trabajadores.map((t) => {
    return {
      ciTrabajador: String(t.ci || '').trim(),
      nombreTrabajador: String(t.apellidosNombres || t.nombreTrabajador || '').trim(),
      cargo: String(t.cargo || 'EMPLEADO').trim(),
      totalGanado: t.totalGanado,
      haberBasico: Number(t.haberBasico) || 0,
      smnVigente: t.smnVigente,
      esPlanillaDiferencia: t.esMenorSmn,
      baseCalculo: t.esMenorSmn ? t.diferenciaSmn : t.totalGanado,
      porcentajeAporte: t.tipoPersonal === 'RENTISTA' ? 3.0 : 10.0,
      montoAporte: t.aporteTotalTrabajador,
      observacion: `Días: ${t.diasPagados || 30} | Sexo: ${t.sexo || 'V'}${
        t.fechaIngreso ? ' | Ingreso: ' + t.fechaIngreso : ''
      }${t.esMenorSmn ? ' | Aplica Art. 7 (HB < SMN)' : ''}`,
    };
  });

  const usuarioId = req?.usuario?.id ?? null;
  const observaciones =
    payload.observaciones ||
    `Declaración Digital SIAT/En Línea | Trámite: ${codigoTramite} | Hash: ${sha256.slice(
      0,
      16
    )}... | ${calculo.totales.trabajadoresBajoSmn} caso(s) < SMN 3.300 Bs`;

  const acceso = await prisma.accesoPortal.findUnique({ where: { empresaId: id } });
  const numeroPatronal = acceso?.numeroPatronal || empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`;
  const datos = {
    ...calculo,
    liquidacion,
    sha256,
    empresa: {
      id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal,
      sector: empresa.sector || 'PRIVADO',
    },
    formulario: {
      tipoTramiteCot01: payload.tipoTramiteCot01,
      formCot02Nro: payload.formCot02Nro,
      formCot03Nro: payload.formCot03Nro,
      formularioInspeccion: payload.formularioInspeccion,
      seccionC,
      seccionD: payload.seccionD,
      representanteLegal: payload.representanteLegal,
      regionalMora: payload.regionalMora,
      empresaContacto: payload.empresaContacto,
    },
  };
  return {
    empresaId: id,
    gestion: periodoGestion,
    mes: periodoMes,
    lineas: lineasProcesadas,
    datos,
    observaciones: observaciones + '\nLIQUIDACION_PORTAL:' + JSON.stringify(referenciaLiquidacion),
    usuarioId,
    payload,
  };
}

function resumenBasesCot01({ trabajadores, totales, tabla2_diferenciaSmn: diferencia }) {
  const fila = (cod, aportePct) => ({ cod, aportePct, nro: 0, totalPlanilla: 0, importe: 0 });
  const permanentes = fila('02', 10);
  const eventuales = fila('03', 10);
  const rentistas = fila('04', 3);
  for (const t of trabajadores) {
    const grupo = t.tipoPersonal === 'RENTISTA' ? rentistas : t.tipoPersonal === 'EVENTUAL' ? eventuales : permanentes;
    grupo.nro++;
    grupo.totalPlanilla += t.totalGanado;
    grupo.importe += t.aporteGeneral10;
  }
  for (const grupo of [permanentes, eventuales, rentistas]) {
    grupo.totalPlanilla = redondear(grupo.totalPlanilla);
    grupo.importe = redondear(grupo.importe);
  }
  return {
    permanentes, eventuales, rentistas, voluntarios: fila('05', 10), transferencia: fila('06', 0),
    diferenciaSmn: { cod: '07', aportePct: 10, nro: diferencia.cantidadTrabajadoresAfectados,
      totalPlanilla: diferencia.totalDiferenciaSmn, importe: diferencia.subtotalAporteDiferencia10 },
    totalCotizaciones: { cod: '08', nro: trabajadores.length, totalPlanilla: redondear(totales.totalGanadoGlobal + diferencia.totalDiferenciaSmn),
      importe: totales.totalConsolidadoAporte },
  };
}

function respuestaDeclaracionPortal(planillaGuardada) {
  const resPlanilla = mapPlanillaSalarios(planillaGuardada);
  const portalDatos = planillaGuardada.portalDatos;

  return {
    ...resPlanilla,
    ...portalDatos,
    codigoTramite: planillaGuardada.codigoTramite,
    codigoTramiteCut: planillaGuardada.codigoTramite,
    hashDigital: portalDatos.sha256,
    sha256: portalDatos.sha256,
    versionPortal: planillaGuardada.versionPortal,
    presentadaEn: planillaGuardada.presentadaEn,
    importeTotalACancelar: portalDatos.liquidacion?.resultado?.totalLiquidacionMora ?? null,
    mensajeVentanilla:
      planillaGuardada.estado === 'PRESENTADA'
        ? 'DECLARACIÓN EN LÍNEA PRESENTADA (MODO SIAT/SIPRUNP). Imprima este comprobante con el Número de Trámite de Cotización (NTC) y preséntelo en Ventanilla de Cotizaciones de la CSC junto con su Boleta de Depósito Bancario para su verificación y sellado oficial.'
        : 'Borrador guardado. Aún no presentado.',
  };
}

async function actualizarPlanilla(id, datos, req = null) {
  const plsId = enteroPositivo(id, 'id');
  const existente = await prisma.planillaSalarios.findUnique({ where: { id: plsId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  const cabecera = validarCabeceraPlanilla(datos, true);
  const lineasEntrada = datos.lineas || datos.detalles;

  let lineasProcesadas = null;
  let totalAporteCalculado = existente.totalAporte;

  if (Array.isArray(lineasEntrada)) {
    if (lineasEntrada.length === 0) {
      throw new ApiError(400, 'datos_invalidos', 'La planilla no puede quedar sin líneas de aporte');
    }
    const tipo = cabecera.tipoPlanilla || existente.tipoPlanilla;
    let suma = 0;
    lineasProcesadas = lineasEntrada.map((linea, idx) => {
      const tg = monto(linea.totalGanado ?? linea.dap_total_ganado, `totalGanado de línea ${idx + 1}`);
      const hb = monto(linea.haberBasico ?? linea.dap_haber_basico, `haberBasico de línea ${idx + 1}`);
      const calc = calcularAporteIndividual({ totalGanado: tg, haberBasico: hb, tipoPlanilla: tipo });
      suma += calc.montoAporte;
      return {
        ciTrabajador: textoOpcional(linea.ciTrabajador || linea.dap_ci_trabajador),
        nombreTrabajador: textoOpcional(linea.nombreTrabajador || linea.dap_nombre_trabajador),
        cargo: textoOpcional(linea.cargo || linea.dap_cargo),
        totalGanado: tg,
        haberBasico: hb,
        smnVigente: calc.smnVigente,
        esPlanillaDiferencia: calc.esPlanillaDiferencia,
        baseCalculo: calc.baseCalculo,
        porcentajeAporte: calc.porcentajeAporte,
        montoAporte: calc.montoAporte,
        observacion: textoOpcional(linea.observacion || linea.dap_observacion),
      };
    });
    totalAporteCalculado = redondear(suma);
  }

  const actualizada = await prisma.$transaction(async (tx) => {
    await require('../gestion-planillas/correlatividad').bloquearEmpresa(tx, existente.empresaId);
    if (await tx.declaracionGestion.findFirst({ where: { planillaId: plsId }, select: { id: true } })) {
      throw new ApiError(409, 'gestion_planillas_requerida', 'La planilla ya tiene un expediente recibido. Use la subsanación para cambiar su declaración.');
    }
    if (lineasProcesadas) {
      await tx.detalleAporte.deleteMany({ where: { planillaId: plsId } });
    }

    const res = await tx.planillaSalarios.update({
      where: { id: plsId },
      data: {
        ...(cabecera.periodoGestion ? { periodoGestion: cabecera.periodoGestion } : {}),
        ...(cabecera.periodoMes ? { periodoMes: cabecera.periodoMes } : {}),
        ...(cabecera.fechaPresentacion ? { fechaPresentacion: cabecera.fechaPresentacion } : {}),
        ...(cabecera.tipoPlanilla ? { tipoPlanilla: cabecera.tipoPlanilla } : {}),
        ...(cabecera.observaciones !== undefined ? { observaciones: cabecera.observaciones } : {}),
        ...(lineasProcesadas
          ? {
              totalAporte: totalAporteCalculado,
              numeroEmpleados: lineasProcesadas.length,
              detalles: { create: lineasProcesadas },
            }
          : {}),
      },
      include: includePlanilla,
    });

    await tx.matrizControlAportes.updateMany({
      where: { planillaSalariosId: plsId },
      data: { montoAdeudado: totalAporteCalculado },
    });

    return res;
  });

  return mapPlanillaSalarios(actualizada);
}

async function cambiarEstadoPlanilla(id, nuevoEstado, req = null) {
  const plsId = enteroPositivo(id, 'id');
  const estado = String(nuevoEstado || '').toUpperCase();
  if (!ESTADOS_PLANILLA.includes(estado)) {
    throw new ApiError(400, 'datos_invalidos', `Estado inválido. Valores aceptados: ${ESTADOS_PLANILLA.join(', ')}`);
  }
  if (estado === 'APROBADA') throw new ApiError(409, 'gestion_planillas_requerida', 'Verifique el pago desde Gestión de Planillas o desde la ventanilla habilitada.');

  const existente = await prisma.planillaSalarios.findUnique({ where: { id: plsId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  const actualizada = await prisma.$transaction(async tx => {
    await require('../gestion-planillas/correlatividad').bloquearEmpresa(tx, existente.empresaId);
    const actual = await tx.planillaSalarios.findUnique({ where: { id: plsId } });
    if (actual.estado === 'APROBADA' || await tx.declaracionGestion.findFirst({ where: { planillaId: plsId }, select: { id: true } })) {
      throw new ApiError(409, 'gestion_planillas_requerida', 'El estado de este expediente se resuelve en Gestión de Planillas.');
    }
    return tx.planillaSalarios.update({ where: { id: plsId }, data: { estado }, include: includePlanilla });
  });

  return mapPlanillaSalarios(actualizada);
}

/**
 * Pre-Recepción de Planilla (Ventanilla de Cotizaciones):
 * Registra la planilla en estado BORRADOR previo a la constatación de la boleta de depósito físico.
 */
async function preRecepcionarPlanilla(empresaId, datos, req = null) {
  const datosBorrador = {
    ...datos,
    estado: 'BORRADOR',
    observaciones:
      datos.observaciones ||
      datos.pls_observaciones ||
      'Pre-Recepción de Planilla (Borrador en Ventanilla pendiente de sello oficial)',
  };
  return await crearPlanilla(empresaId, datosBorrador, req);
}

/**
 * Aprobación y Sellado en Ventanilla (Ventanilla de Cotizaciones):
 * Pasa la planilla de BORRADOR a APROBADA al verificar la boleta física y estampa el sello del encargado.
 */
/**
 * Búsqueda ágil de trámite o planilla por Código Único de Trámite (CUT), N° Patronal o NIT.
 */
async function buscarPlanillaPorCut(codigoCut) {
  const cutLimpio = String(codigoCut || '').trim();
  if (!cutLimpio) {
    throw new ApiError(400, 'cut_requerido', 'Debe proporcionar un Código CUT, N° de trámite o ID');
  }

  // 1. Buscar en PlanillaSalarios por coincidencia en observaciones o ID directo
  let planilla = await prisma.planillaSalarios.findFirst({
    where: {
      OR: [
        { observaciones: { contains: cutLimpio, mode: 'insensitive' } },
        ...(Number.isInteger(Number(cutLimpio)) ? [{ id: Number(cutLimpio) }] : []),
      ],
    },
    include: includePlanilla,
    orderBy: { id: 'desc' },
  });

  if (!planilla) {
    // 2. Buscar si es NIT o N° Patronal de la empresa
    const empresa = await prisma.empresa.findFirst({
      where: {
        OR: [
          { nit: { contains: cutLimpio } },
          { nroResolucionAsuss: { contains: cutLimpio, mode: 'insensitive' } },
          { razonSocial: { contains: cutLimpio, mode: 'insensitive' } },
        ],
      },
    });

    if (empresa) {
      planilla = await prisma.planillaSalarios.findFirst({
        where: { empresaId: empresa.id },
        include: includePlanilla,
        orderBy: { id: 'desc' },
      });
    }
  }

  if (!planilla) {
    throw new ApiError(404, 'tramite_no_encontrado', `No se encontró ningún trámite con la referencia: "${cutLimpio}". Verifique el código.`);
  }

  return mapPlanillaSalarios(planilla);
}

async function aprobarPlanillaVentanilla(planillaId, datos = {}, req = null, empresaId = null) {
  const plsId = enteroPositivo(planillaId, 'planillaId');
  const empId = empresaId == null ? null : enteroPositivo(empresaId, 'empresaId');
  const where = { id: plsId };
  if (empId) where.empresaId = empId;

  const existente = await prisma.planillaSalarios.findFirst({
    where,
    include: includePlanilla,
  });

  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  const expediente = await prisma.declaracionGestion.findFirst({ where: { planillaId: plsId }, select: { id: true } });
  if (expediente) {
    throw new ApiError(409, 'gestion_planillas_requerida', 'Apruebe el pago total desde Gestión de Planillas.');
  }
  const exigible = mapPlanillaSalarios(existente).totalAporteConsolidado;
  const montoDep = require('../gestion-planillas/reglas').validarPagoTotal(datos.montoDepositado ?? datos.monto, exigible);

  const usuario = req?.usuario
    ? req.usuario.nombreCompleto || req.usuario.srs_nombre || req.usuario.username || `Usuario #${req.usuario.id}`
    : 'Encargado de Ventanilla CSC';

  const obsVentanilla =
    datos.observaciones ||
    datos.pls_observaciones ||
    'Planilla verificada y sellada en ventanilla. Boleta física y aportes patronales constatados.';

  const obsActual = existente.observaciones ? `${existente.observaciones} | ` : '';
  const obsFinal = `${obsActual}[SELLO VENTANILLA CSC]: ${obsVentanilla} (Por: ${usuario})`;

  const actualizada = await prisma.$transaction(async (tx) => {
    const correlatividad = require('../gestion-planillas/correlatividad');
    await correlatividad.bloquearEmpresa(tx, existente.empresaId);
    const vigente = await tx.planillaSalarios.findUnique({ where: { id: plsId }, include: includePlanilla });
    if (!vigente || vigente.estado === 'APROBADA' || vigente.periodoGestion !== existente.periodoGestion || vigente.periodoMes !== existente.periodoMes ||
        mapPlanillaSalarios(vigente).totalAporteConsolidado !== exigible) {
      throw new ApiError(409, 'planilla_no_disponible', 'La planilla ya fue regularizada o cambió. Actualice la consulta.');
    }
    if (await tx.declaracionGestion.findFirst({ where: { planillaId: plsId }, select: { id: true } })) {
      throw new ApiError(409, 'gestion_planillas_requerida', 'Apruebe el pago total desde Gestión de Planillas.');
    }
    await correlatividad.validarIndividual(tx, { empresaId: existente.empresaId, periodo: correlatividad.periodo(existente.periodoGestion, existente.periodoMes) });
    const p = await tx.planillaSalarios.update({
      where: { id: plsId },
      data: {
        estado: 'APROBADA',
        observaciones: obsFinal,
      },
      include: includePlanilla,
    });

    const nroComprobante = await require('../gestion-planillas/comprobantes').reservarVentanilla(tx, p.id, datos.nroComprobanteDeposito ?? datos.nroComprobante);
    const banco = datos.bancoDeposito || datos.banco || 'BANCO UNIÓN S.A.';
    const fechaDep = datos.fechaDeposito ? new Date(datos.fechaDeposito) : new Date();

    await tx.matrizControlAportes.updateMany({
      where: { planillaSalariosId: plsId },
      data: {
        estadoAporte: 'VIGENTE',
        fechaPago: fechaDep,
        montoAdeudado: 0,
        observaciones: `Aprobada y sellada en ventanilla mediante Planilla #${p.id}. Depósito: ${nroComprobante} (${banco}) por Bs ${montoDep}.`,
      },
    });

    return p;
  }).catch(async error => {
    if (error.code === 'comprobante_duplicado') await prisma.eventoGestion.create({ data: {
      usuarioId: req?.usuario?.id ? Number(req.usuario.id) : null,
      operacion: 'COMPROBANTE_DUPLICADO', resultado: `Ventanilla: planilla #${plsId}`,
    } });
    throw error;
  });

  return mapPlanillaSalarios(actualizada);
}

async function eliminarPlanilla(id) {
  const plsId = enteroPositivo(id, 'id');
  const existente = await prisma.planillaSalarios.findUnique({ where: { id: plsId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  await prisma.$transaction(async (tx) => {
    await tx.matrizControlAportes.updateMany({
      where: { planillaSalariosId: plsId },
      data: { planillaSalariosId: null },
    });
    await tx.planillaSalarios.delete({ where: { id: plsId } });
  });

  return { ok: true };
}

// ─────────────────────────────────────────────────────────────────────────────
// MATRIZ DE CONTROL DE APORTES (GRILLA DE 12 MESES CRONOLÓGICOS)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Genera la grilla cronológica completa de 12 meses (Enero a Diciembre) para la gestión
 * especificada, vinculando los registros existentes en MatrizControlAportes.
 */
async function obtenerMatriz(empresaId, gestion = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const anio = gestion ? enteroPositivo(gestion, 'gestion') : new Date().getFullYear();

  const registrosMatriz = await prisma.matrizControlAportes.findMany({
    where: {
      empresaId: id,
      periodoGestion: anio,
    },
    orderBy: { periodoMes: 'asc' },
  });

  // Construir los 12 meses cronológicos
  const mesesGrilla = [];
  for (let mesNum = 1; mesNum <= 12; mesNum++) {
    const reg = registrosMatriz.find((r) => r.periodoMes === mesNum);
    const fechaLimite = calcularFechaLimite(anio, mesNum);

    if (reg) {
      mesesGrilla.push(mapMatriz(reg));
    } else {
      mesesGrilla.push({
        id: 0,
        mca_id: 0,
        empresaId: id,
        mca_empresa_id: id,
        periodoGestion: anio,
        mca_periodo_gestion: anio,
        periodoMes: mesNum,
        mca_periodo_mes: mesNum,
        mesNumero: mesNum,
        nombreMes: NOMBRES_MESES[mesNum - 1],
        estadoAporte: 'PENDIENTE',
        mca_estado_aporte: 'PENDIENTE',
        estado: 'PENDIENTE',
        fechaVencimiento: fechaLimite.toISOString().slice(0, 10),
        fechaPago: null,
        planillaSalariosId: null,
        montoAdeudado: 0,
        mca_monto_adeudado: 0,
        montoAporte: 0,
        observaciones: null,
      });
    }
  }

  return mesesGrilla;
}

// Alias
async function obtenerMatrizPorEmpresa(empresaId, gestion = null) {
  return obtenerMatriz(empresaId, gestion);
}

async function listarMatriz(filtros = {}) {
  const where = {};
  if (filtros.empresaId) where.empresaId = Number(filtros.empresaId);
  if (filtros.periodoGestion) where.periodoGestion = Number(filtros.periodoGestion);
  if (filtros.periodoMes) where.periodoMes = Number(filtros.periodoMes);
  if (filtros.estadoAporte) where.estadoAporte = String(filtros.estadoAporte);

  const matriz = await prisma.matrizControlAportes.findMany({
    where,
    orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
  });

  return matriz.map(mapMatriz);
}

async function registrarPago(empresaId, datos, req = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const periodoGestion = enteroPositivo(datos.periodoGestion, 'periodoGestion');
  const periodoMes = enteroMes(datos.periodoMes);
  const fechaPago = datos.fechaPago ? new Date(datos.fechaPago) : new Date();

  if (Number.isNaN(fechaPago.getTime())) {
    throw new ApiError(400, 'datos_invalidos', 'fechaPago no es una fecha válida');
  }

  const actualizado = await prisma.$transaction(async (tx) => {
    const correlatividad = require('../gestion-planillas/correlatividad');
    const periodo = correlatividad.periodo(periodoGestion, periodoMes);
    await correlatividad.bloquearEmpresa(tx, id);
    if (await tx.declaracionGestion.findFirst({ where: { empresaId: id, periodo }, select: { id: true } }) ||
        await tx.planillaSalarios.findUnique({ where: { empresaId_periodoGestion_periodoMes: { empresaId: id, periodoGestion, periodoMes } }, select: { id: true } })) {
      throw new ApiError(409, 'gestion_planillas_requerida', 'Registre y verifique el pago de la planilla desde Gestión de Planillas.');
    }
    await correlatividad.validarIndividual(tx, { empresaId: id, periodo });
    const registro = await tx.matrizControlAportes.upsert({
      where: {
        empresaId_periodoGestion_periodoMes: {
          empresaId: id,
          periodoGestion,
          periodoMes,
        },
      },
      create: {
        empresaId: id,
        periodoGestion,
        periodoMes,
        estadoAporte: 'VIGENTE',
        fechaVencimiento: calcularFechaLimite(periodoGestion, periodoMes),
        fechaPago,
        montoAdeudado: 0,
        observaciones: 'Pago de aporte registrado',
      },
      update: {
        estadoAporte: 'VIGENTE',
        fechaPago,
        montoAdeudado: 0,
        observaciones: 'Aporte regularizado y al día',
      },
    });

    // Si no quedan meses en mora, levantar automáticamente el bloqueo preventivo
    const mesesEnMora = await tx.matrizControlAportes.count({
      where: {
        empresaId: id,
        estadoAporte: 'EN_MORA',
      },
    });

    if (mesesEnMora === 0) {
      await tx.bloqueoMora.updateMany({
        where: {
          empresaId: id,
          estado: 'ACTIVO',
        },
        data: {
          estado: 'LEVANTADO',
          fechaFin: new Date(),
          motivoLevantamiento: 'Regularización de aportes por pago verificado',
          usuarioLevantaId: req?.usuario?.id ?? null,
        },
      });
    }

    return registro;
  });

  return { ok: true, registro: mapMatriz(actualizado) };
}

// ─────────────────────────────────────────────────────────────────────────────
// LIQUIDACIÓN DE MORA (DS 25714 / LEY 2434)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Practica la liquidación oficial de mora conforme al D.S. 25714 y Ley 2434:
 * 1. Factor UFV = ufvLiquidacion / ufvVencimiento
 * 2. Monto Actualizado UFV = montoOriginal * factorUfv
 * 3. Días de mora transcurridos
 * 4. Intereses por mora = montoActualizadoUfv * (tasaBcb / 365) * diasMora
 * 5. Multa del 10 % sobre los intereses devengados (DS 25714)
 * 6. Total a Pagar = montoActualizadoUfv + interesesMora + multaSobreIntereses
 */
async function liquidarMora(planillaId, params = {}, req = null) {
  rechazarUfvManual(params);
  const plsId = enteroPositivo(planillaId, 'planillaId');
  const planilla = await prisma.planillaSalarios.findUnique({
    where: { id: plsId },
    include: { matrizControl: true, empresa: true },
  });

  if (!planilla) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios especificada no existe');
  }

  const fechaLiquidacion = params.fechaLiquidacion ? new Date(params.fechaLiquidacion) : new Date();
  const fechaVencimiento = planilla.matrizControl?.fechaVencimiento
    ? new Date(planilla.matrizControl.fechaVencimiento)
    : calcularFechaLimite(planilla.periodoGestion, planilla.periodoMes);

  const ufvVencimiento = await UfvService.obtenerUfv(fechaVencimiento);
  const ufvLiquidacion = await UfvService.obtenerUfv(fechaLiquidacion);

  const factorUfv = Number((ufvLiquidacion / ufvVencimiento).toFixed(8));
  const montoOriginal = Number(planilla.totalAporte) > 0 ? Number(planilla.totalAporte) : 3300.0;
  const montoActualizadoUfv = redondear(montoOriginal * factorUfv);

  let diasMora = 45;
  if (params.diasMora) {
    diasMora = Math.max(1, Number(params.diasMora));
  } else {
    const diffDias = Math.round((fechaLiquidacion.getTime() - fechaVencimiento.getTime()) / (1000 * 60 * 60 * 24));
    diasMora = Math.max(1, diffDias > 0 ? diffDias : 45);
  }

  const tasaBcb = params.tasaBcb ?? params.tasaInteresBcb ?? 4.5;
  const interesesMora = redondear(montoActualizadoUfv * ((Number(tasaBcb) / 100) / 365) * diasMora);
  const multaSobreIntereses = redondear(interesesMora * 0.1); // 10 % sobre intereses devengados (DS 25714)
  const totalLiquidado = redondear(montoActualizadoUfv + interesesMora + multaSobreIntereses);

  const usuarioId = req?.usuario?.id ?? null;

  const resultado = await prisma.$transaction(async (tx) => {
    await require('../gestion-planillas/correlatividad').bloquearEmpresa(tx, planilla.empresaId);
    const fuente = await tx.planillaSalarios.findUnique({ where: { id: plsId }, select: { estado: true, totalAporte: true } });
    if (!fuente || fuente.estado === 'APROBADA' || !new Prisma.Decimal(fuente.totalAporte).eq(planilla.totalAporte)) {
      throw new ApiError(409, 'planilla_no_disponible', 'La planilla cambió o fue regularizada. Actualice la consulta.');
    }
    const liq = await tx.liquidacionMora.create({
      data: {
        planillaSalariosId: plsId,
        fechaLiquidacion,
        ufvVencimiento,
        ufvLiquidacion,
        factorUfv,
        montoOriginal,
        montoActualizadoUfv,
        diasMora,
        tasaInteresBcb: tasaBcb,
        interesesMora,
        multaSobreIntereses,
        totalLiquidado,
        estado: 'CALCULADA',
        observaciones: params.observaciones || 'Liquidación practicada por mora en aportes (DS 25714)',
        usuarioId,
      },
    });

    // Marcar período en EN_MORA
    await tx.matrizControlAportes.upsert({
      where: {
        empresaId_periodoGestion_periodoMes: {
          empresaId: planilla.empresaId,
          periodoGestion: planilla.periodoGestion,
          periodoMes: planilla.periodoMes,
        },
      },
      create: {
        empresaId: planilla.empresaId,
        periodoGestion: planilla.periodoGestion,
        periodoMes: planilla.periodoMes,
        estadoAporte: 'EN_MORA',
        fechaVencimiento,
        planillaSalariosId: plsId,
        montoAdeudado: totalLiquidado,
        observaciones: `En mora con Liquidación #${liq.id}`,
      },
      update: {
        estadoAporte: 'EN_MORA',
        montoAdeudado: totalLiquidado,
        observaciones: `En mora con Liquidación #${liq.id}`,
      },
    });

    // Activar bloqueo preventivo si no existiera uno activo (solo_emergencias = true)
    const bloqueoActivo = await tx.bloqueoMora.findFirst({
      where: {
        empresaId: planilla.empresaId,
        estado: 'ACTIVO',
      },
    });

    if (!bloqueoActivo) {
      await tx.bloqueoMora.create({
        data: {
          empresaId: planilla.empresaId,
          fechaInicio: new Date(),
          estado: 'ACTIVO',
          soloEmergencias: true,
          motivoBloqueo: `Mora registrada en período ${planilla.periodoMes}/${planilla.periodoGestion} (Liquidación #${liq.id})`,
          usuarioActivaId: usuarioId,
        },
      });
    }

    return liq;
  });

  return mapLiquidacionMora(resultado);
}

async function listarLiquidacionesPorPlanilla(planillaId) {
  const plsId = enteroPositivo(planillaId, 'planillaId');
  const items = await prisma.liquidacionMora.findMany({
    where: { planillaSalariosId: plsId },
    orderBy: { id: 'desc' },
  });
  return items.map(mapLiquidacionMora);
}

// ─────────────────────────────────────────────────────────────────────────────
// BLOQUEO PREVENTIVO DE PRESTACIONES (BLOQUEO MORA)
// ─────────────────────────────────────────────────────────────────────────────

async function consultarBloqueo(empresaId) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const bloqueo = await prisma.bloqueoMora.findFirst({
    where: {
      empresaId: id,
      estado: 'ACTIVO',
    },
    orderBy: { id: 'desc' },
  });

  return bloqueo ? mapBloqueo(bloqueo) : null;
}

async function listarBloqueosPorEmpresa(empresaId) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const bloqueos = await prisma.bloqueoMora.findMany({
    where: { empresaId: id },
    orderBy: { id: 'desc' },
  });

  return bloqueos.map(mapBloqueo);
}

async function activarBloqueo(empresaId, datos = {}, req = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const existente = await prisma.bloqueoMora.findFirst({
    where: { empresaId: id, estado: 'ACTIVO' },
  });

  if (existente) {
    return mapBloqueo(existente);
  }

  const nuevo = await prisma.bloqueoMora.create({
    data: {
      empresaId: id,
      fechaInicio: datos.fechaInicio ? new Date(datos.fechaInicio) : new Date(),
      estado: 'ACTIVO',
      soloEmergencias: true,
      motivoBloqueo: datos.motivoBloqueo || datos.motivo || 'Bloqueo preventivo por mora de aportes',
      usuarioActivaId: req?.usuario?.id ?? datos.usuarioId ?? null,
    },
  });

  return mapBloqueo(nuevo);
}

async function levantarBloqueo(empresaId, payload = {}, req = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const motivo = typeof payload === 'string' ? payload : (payload.motivo || payload.motivoLevantamiento || '');
  const usuarioId = req?.usuario?.id ?? (typeof payload === 'object' ? payload.usuarioId : null);

  const motivoLimpio = String(motivo).trim();
  if (!motivoLimpio) {
    throw new ApiError(400, 'datos_invalidos', 'Debe especificar el motivo legal o administrativo de levantamiento');
  }

  const bloqueoActivo = await prisma.bloqueoMora.findFirst({
    where: { empresaId: id, estado: 'ACTIVO' },
  });

  if (!bloqueoActivo) {
    throw new ApiError(404, 'bloqueo_no_encontrado', 'La empresa no cuenta con un bloqueo por mora activo');
  }

  const actualizado = await prisma.bloqueoMora.update({
    where: { id: bloqueoActivo.id },
    data: {
      estado: 'LEVANTADO',
      fechaFin: new Date(),
      motivoLevantamiento: motivoLimpio,
      usuarioLevantaId: usuarioId,
    },
  });

  return mapBloqueo(actualizado);
}

// ─────────────────────────────────────────────────────────────────────────────
// CONVENIOS DE PAGO Y COBRANZA COACTIVA
// ─────────────────────────────────────────────────────────────────────────────

async function crearConvenio(datos, req = null) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  await validarEmpresa(empresaId);

  const montoTotal = monto(datos.montoTotal, 'montoTotal');
  if (montoTotal <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'El monto total debe ser mayor a cero');
  }

  const cuotaInicial = monto(datos.cuotaInicial, 'cuotaInicial');
  const inicialMinima = redondear(montoTotal * 0.3);
  if (cuotaInicial < inicialMinima) {
    throw new ApiError(
      400,
      'cuota_inicial_insuficiente',
      `La cuota inicial debe ser de al menos el 30 % del monto total adeudado (${inicialMinima} Bs)`
    );
  }

  const numeroCuotas = enteroPositivo(datos.numeroCuotas, 'numeroCuotas');
  if (numeroCuotas > 60) {
    throw new ApiError(400, 'plazo_excedido', 'El plazo máximo para convenios de pago es de 60 cuotas (5 años)');
  }

  const tasaInteresMensual = datos.tasaInteresMensual ? Number(datos.tasaInteresMensual) : 1.0;
  const saldoInsoluto = redondear(Math.max(0, montoTotal - cuotaInicial));
  const r = tasaInteresMensual / 100;
  const n = numeroCuotas;

  // Cuota fija mensual francesa
  const cuotaMensual =
    r > 0 ? redondear((saldoInsoluto * (r * Math.pow(1 + r, n))) / (Math.pow(1 + r, n) - 1)) : redondear(saldoInsoluto / n);

  const cuotasData = [];
  let saldoActual = saldoInsoluto;
  const fechaHoy = datos.fechaSuscripcion ? new Date(datos.fechaSuscripcion) : new Date();

  for (let i = 1; i <= n; i++) {
    const interes = redondear(saldoActual * r);
    const esUltima = i === n;
    const capital = esUltima ? saldoActual : redondear(cuotaMensual - interes);
    const totalCuota = esUltima ? redondear(capital + interes) : cuotaMensual;

    const fechaVenc = new Date(fechaHoy);
    fechaVenc.setMonth(fechaVenc.getMonth() + i);

    cuotasData.push({
      numeroCuota: i,
      fechaVencimiento: fechaVenc,
      saldoInicialCuota: saldoActual,
      interesCuota: interes,
      capitalCuota: capital,
      totalCuota,
      estado: 'PENDIENTE',
    });

    saldoActual = Math.max(0, redondear(saldoActual - capital));
  }

  const numeroConvenio =
    textoOpcional(datos.numeroConvenio) ||
    `CONV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

  const usuarioId = req?.usuario?.id ?? datos.usuarioId ?? null;

  const creado = await prisma.$transaction(async (tx) => {
    const conv = await tx.convenioPago.create({
      data: {
        empresaId,
        numeroConvenio,
        fechaSuscripcion: fechaHoy,
        montoTotal,
        cuotaInicial,
        saldoInsoluto,
        numeroCuotas,
        tasaInteresMensual,
        estado: 'VIGENTE',
        cuotasIncumplidas: 0,
        aportesCorreientesAlDia: true,
        observaciones: datos.observaciones || 'Convenio de pago suscrito ante la CSC',
        usuarioId,
        cuotas: {
          create: cuotasData,
        },
      },
      include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
    });

    // Actualizar estado de períodos en mora de la matriz a EN_CONVENIO
    await tx.matrizControlAportes.updateMany({
      where: {
        empresaId,
        estadoAporte: 'EN_MORA',
      },
      data: {
        estadoAporte: 'EN_CONVENIO',
        observaciones: `Acogido a Convenio ${numeroConvenio}`,
      },
    });

    return conv;
  });

  return mapConvenio(creado);
}

async function listarConvenios(filtros = {}) {
  const where = {};
  if (filtros.empresaId) where.empresaId = Number(filtros.empresaId);
  if (filtros.estado) where.estado = String(filtros.estado);

  const convenios = await prisma.convenioPago.findMany({
    where,
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
    orderBy: { id: 'desc' },
  });

  return convenios.map(mapConvenio);
}

async function obtenerConvenio(id) {
  const cvpId = enteroPositivo(id, 'id');
  const convenio = await prisma.convenioPago.findUnique({
    where: { id: cvpId },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });

  if (!convenio) {
    throw new ApiError(404, 'convenio_no_encontrado', 'El convenio de pago no existe');
  }

  return mapConvenio(convenio);
}

async function pagarCuota(cuotaId, payload = {}, req = null) {
  const cucId = enteroPositivo(cuotaId, 'cuotaId');
  const cuota = await prisma.cuotaConvenio.findUnique({
    where: { id: cucId },
    include: { convenio: true },
  });

  if (!cuota) {
    throw new ApiError(404, 'cuota_no_encontrada', 'La cuota de convenio no existe');
  }

  const montoPagadoVal = typeof payload === 'number' ? payload : (payload.montoPagado ?? Number(cuota.totalCuota));
  const montoPagado = monto(montoPagadoVal, 'montoPagado');
  const fechaPago = payload.fechaPago ? new Date(payload.fechaPago) : new Date();

  const resultado = await prisma.$transaction(async (tx) => {
    const actualizada = await tx.cuotaConvenio.update({
      where: { id: cucId },
      data: {
        estado: 'PAGADA',
        fechaPago,
        montoPagado,
        observaciones: payload.observaciones || 'Pago de cuota verificado',
      },
    });

    // Amortizar saldo en el convenio padre si está cargado
    if (cuota.convenio) {
      const saldoActual = Number(cuota.convenio.saldoInsoluto ?? 0);
      const nuevoSaldo = Math.max(0, redondear(saldoActual - Number(cuota.capitalCuota ?? 0)));
      await tx.convenioPago.update({
        where: { id: cuota.convenioId },
        data: { saldoInsoluto: nuevoSaldo },
      });
    }

    // Verificar si se completaron todas las cuotas
    const cuotasPendientes = await tx.cuotaConvenio.count({
      where: {
        convenioId: cuota.convenioId,
        estado: { not: 'PAGADA' },
      },
    });

    if (cuotasPendientes === 0) {
      await tx.convenioPago.update({
        where: { id: cuota.convenioId },
        data: {
          estado: 'CUMPLIDO',
          saldoInsoluto: 0,
        },
      });
    }

    return actualizada;
  });

  return { ok: true, cuota: mapCuota(resultado) };
}

// ─────────────────────────────────────────────────────────────────────────────
// NOTAS DE AVISO, NOTAS DE CARGO E INFORMES COACTIVOS
// ─────────────────────────────────────────────────────────────────────────────

async function listarNotasAviso(filtros = {}) {
  const where = {};
  if (filtros.empresaId) where.empresaId = Number(filtros.empresaId);
  if (filtros.estado) where.estado = String(filtros.estado);

  const notas = await prisma.notaAviso.findMany({
    where,
    orderBy: { id: 'desc' },
  });

  return notas.map(mapNotaAviso);
}

async function crearNotaAviso(datos, req = null) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  await validarEmpresa(empresaId);

  const montoNotificado = monto(datos.montoNotificado, 'montoNotificado');
  const fechaEmision = datos.fechaEmision ? new Date(datos.fechaEmision) : new Date();
  const fechaVencimiento = new Date(fechaEmision);
  fechaVencimiento.setDate(fechaVencimiento.getDate() + 10); // 10 días hábiles

  const numeroNota =
    textoOpcional(datos.numeroNota) ||
    `NAV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

  const creada = await prisma.notaAviso.create({
    data: {
      empresaId,
      liquidacionMoraId: datos.liquidacionMoraId ? Number(datos.liquidacionMoraId) : null,
      numeroNota,
      fechaEmision,
      fechaVencimiento,
      montoNotificado,
      estado: 'EMITIDA',
      periodosDeudores: textoOpcional(datos.periodosDeudores),
      observaciones: textoOpcional(datos.observaciones),
      usuarioId: req?.usuario?.id ?? null,
    },
  });

  return mapNotaAviso(creada);
}

async function listarNotasCargo(filtros = {}) {
  const where = {};
  if (filtros.empresaId) where.empresaId = Number(filtros.empresaId);
  if (filtros.estado) where.estado = String(filtros.estado);

  const notas = await prisma.notaCargo.findMany({
    where,
    orderBy: { id: 'desc' },
  });

  return notas.map(mapNotaCargo);
}

async function crearNotaCargo(datos, req = null) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  await validarEmpresa(empresaId);

  const montoBase = monto(datos.montoBase, 'montoBase');
  const recargo3Pct = redondear(montoBase * 0.03); // 3 % gastos judiciales
  const totalConRecargo = redondear(montoBase + recargo3Pct);

  const fechaEmision = datos.fechaEmision ? new Date(datos.fechaEmision) : new Date();
  const numeroNota =
    textoOpcional(datos.numeroNota) ||
    `NCAR-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

  const creada = await prisma.notaCargo.create({
    data: {
      empresaId,
      liquidacionMoraId: datos.liquidacionMoraId ? Number(datos.liquidacionMoraId) : null,
      notaAvisoId: datos.notaAvisoId ? Number(datos.notaAvisoId) : null,
      numeroNota,
      fechaEmision,
      montoBase,
      recargo3Pct,
      totalConRecargo,
      estado: 'EMITIDA',
      observaciones: textoOpcional(datos.observaciones),
      usuarioId: req?.usuario?.id ?? null,
    },
  });

  return mapNotaCargo(creada);
}

async function listarInformesCoactivos(filtros = {}) {
  const where = {};
  if (filtros.empresaId) where.empresaId = Number(filtros.empresaId);
  if (filtros.estadoProceso) where.estadoProceso = String(filtros.estadoProceso);

  const informes = await prisma.informeCoactivo.findMany({
    where,
    orderBy: { id: 'desc' },
  });

  return informes.map(mapInformeCoactivo);
}

async function crearInformeCoactivo(datos, req = null) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  await validarEmpresa(empresaId);

  const montoCoactivo = monto(datos.montoCoactivo, 'montoCoactivo');
  const fechaEmision = datos.fechaEmision ? new Date(datos.fechaEmision) : new Date();
  const numeroInforme =
    textoOpcional(datos.numeroInforme) ||
    `INF-COAC-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

  const creado = await prisma.informeCoactivo.create({
    data: {
      empresaId,
      notaCargoId: datos.notaCargoId ? Number(datos.notaCargoId) : null,
      numeroInforme,
      fechaEmision,
      montoCoactivo,
      estadoProceso: 'EN_PROCESO',
      detallePeriodos: textoOpcional(datos.detallePeriodos),
      observaciones: textoOpcional(datos.observaciones),
      abogadoId: datos.abogadoId ? Number(datos.abogadoId) : null,
      usuarioId: req?.usuario?.id ?? null,
    },
  });

  return mapInformeCoactivo(creado);
}

async function listarSanciones(filtros = {}) {
  const where = {};
  if (filtros.estado) where.estado = String(filtros.estado);

  const sanciones = await prisma.sancionPlanilla.findMany({
    where,
    orderBy: { id: 'desc' },
  });

  return sanciones.map(mapSancion);
}

// ─────────────────────────────────────────────────────────────────────────────
// VALIDACIONES Y UTILITARIOS DE ENTRADA
// ─────────────────────────────────────────────────────────────────────────────

async function validarEmpresa(id) {
  const empresa = await prisma.empresa.findUnique({ where: { id } });
  if (!empresa) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  return empresa;
}

function enteroPositivo(valor, campo) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un entero positivo`);
  }
  return n;
}

function enteroMes(valor) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n < 1 || n > 12) {
    throw new ApiError(400, 'datos_invalidos', 'periodoMes debe ser un número entero entre 1 y 12');
  }
  return n;
}

function monto(valor, campo) {
  const n = Number(valor ?? 0);
  if (!Number.isFinite(n) || n < 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un monto numérico mayor o igual a cero`);
  }
  if (n > MONTO_MAXIMO) {
    throw new ApiError(400, 'datos_invalidos', `${campo} excede el valor máximo permitido`);
  }
  return Number(n.toFixed(2));
}

function textoOpcional(valor) {
  if (valor === null || valor === undefined) return null;
  const t = String(valor).trim();
  return t === '' ? null : t;
}

function validarCabeceraPlanilla(d = {}, parcial = false) {
  const res = {};
  if (!parcial || d.periodoMes !== undefined) {
    res.periodoMes = enteroMes(d.periodoMes ?? d.pls_periodo_mes);
  }
  if (!parcial || d.periodoGestion !== undefined) {
    const gestion = Number(d.periodoGestion ?? d.pls_periodo_gestion);
    const maxGestion = new Date().getFullYear() + 1;
    if (!Number.isInteger(gestion) || gestion < 1950 || gestion > maxGestion) {
      throw new ApiError(400, 'datos_invalidos', `periodoGestion debe ser un año entre 1950 y ${maxGestion}`);
    }
    res.periodoGestion = gestion;
  }
  if (!parcial || d.tipoPlanilla !== undefined) {
    const tipo = String(d.tipoPlanilla ?? d.pls_tipo_planilla ?? 'ACTIVO_10').toUpperCase();
    if (!TIPOS_PLANILLA.includes(tipo)) {
      throw new ApiError(400, 'datos_invalidos', `tipoPlanilla debe ser uno de: ${TIPOS_PLANILLA.join(', ')}`);
    }
    res.tipoPlanilla = tipo;
  }

  const fechaPresRaw = d.fechaPresentacion ?? d.pls_fecha_presentacion;
  if (!parcial || fechaPresRaw !== undefined) {
    const fecha = fechaPresRaw ? new Date(fechaPresRaw) : new Date();
    if (Number.isNaN(fecha.getTime())) {
      throw new ApiError(400, 'datos_invalidos', 'fechaPresentacion no es una fecha válida');
    }
    res.fechaPresentacion = fecha;
  }

  res.observaciones = textoOpcional(d.observaciones ?? d.pls_observaciones);
  return res;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAPEOS DE SALIDA (COMPATIBILIDAD DOBLE CAMELCASE Y PLS_/DAP_/LQM_ PREFIX)
// ─────────────────────────────────────────────────────────────────────────────

const aNumero = (val, dec = 2) => Number(Number(val ?? 0).toFixed(dec));
const redondear = (n) => Math.round(n * 100) / 100;
const aIsoFecha = (f) => (f instanceof Date ? f.toISOString().slice(0, 10) : f ? String(f).slice(0, 10) : null);

function mapDetalleAporte(d) {
  const tg = aNumero(d.totalGanado);
  const hb = d.haberBasico !== null && d.haberBasico !== undefined ? aNumero(d.haberBasico) : tg;
  const smn = aNumero(d.smnVigente) || SMN_VIGENTE_DEFECTO;
  const base = aNumero(d.baseCalculo);
  const pct = aNumero(d.porcentajeAporte) || 10.0;
  const montoAp = aNumero(d.montoAporte);
  const esRentista = pct === 3;

  const esMenorSmn = !esRentista && hb < smn;
  const aporteBase10 = Number(((tg * pct) / 100).toFixed(2));
  const diferenciaSmn = esMenorSmn ? Number(Math.max(0, smn - hb).toFixed(2)) : 0;
  const aporteDiferencia10 = esMenorSmn ? Number(((diferenciaSmn * 10.0) / 100).toFixed(2)) : 0;
  const aporteTotalTrabajador = Number((aporteBase10 + aporteDiferencia10).toFixed(2));

  return {
    id: d.id,
    dap_id: d.id,
    planillaId: d.planillaId,
    ciTrabajador: d.ciTrabajador || '',
    dap_ci_trabajador: d.ciTrabajador || '',
    nombreTrabajador: d.nombreTrabajador || '',
    dap_nombre_trabajador: d.nombreTrabajador || '',
    cargo: d.cargo || '',
    dap_cargo: d.cargo || '',
    totalGanado: tg,
    dap_total_ganado: tg,
    haberBasico: hb,
    dap_haber_basico: hb,
    smnVigente: smn,
    dap_smn_vigente: smn,
    esPlanillaDiferencia: Boolean(d.esPlanillaDiferencia),
    dap_es_planilla_diferencia: Boolean(d.esPlanillaDiferencia),
    esMenorSmn,
    dap_es_menor_smn: esMenorSmn,
    baseCalculo: base,
    dap_base_calculo: base,
    porcentajeAporte: pct,
    dap_porcentaje_aporte: pct,
    montoAporte: montoAp,
    dap_monto_aporte: montoAp,
    aporteBase10,
    dap_aporte_base_10: aporteBase10,
    diferenciaSmn,
    dap_diferencia_smn: diferenciaSmn,
    aporteDiferencia10,
    dap_aporte_diferencia_10: aporteDiferencia10,
    aporteTotalTrabajador,
    dap_aporte_total_trabajador: aporteTotalTrabajador,
    observacion: d.observacion || '',
    dap_observacion: d.observacion || '',
  };
}

function extraerLiquidacionPortal(observaciones) {
  const txt = String(observaciones || '');
  const marcador = 'LIQUIDACION_PORTAL:';
  const idx = txt.indexOf(marcador);
  if (idx === -1) return null;
  try {
    return JSON.parse(txt.slice(idx + marcador.length).trim());
  } catch (_) {
    return null;
  }
}

function mapPlanillaSalarios(p) {
  const detalles = (p.detalles || []).map(mapDetalleAporte);
  const totalAporte = aNumero(p.totalAporte);
  const fechaPres = aIsoFecha(p.fechaPresentacion);
  const liquidacionPortal = extraerLiquidacionPortal(p.observaciones);

  let subtotalAporteGeneral = 0;
  let subtotalAporteDiferenciaSmn = 0;
  let totalGanadoPlanilla = 0;
  let totalDiferenciaSmn = 0;
  let empleadosMenoresSmn = 0;

  detalles.forEach((d) => {
    subtotalAporteGeneral += d.aporteBase10;
    subtotalAporteDiferenciaSmn += d.aporteDiferencia10;
    totalGanadoPlanilla += d.totalGanado;
    totalDiferenciaSmn += d.diferenciaSmn;
    if (d.esMenorSmn) {
      empleadosMenoresSmn += 1;
    }
  });

  subtotalAporteGeneral = redondear(subtotalAporteGeneral);
  subtotalAporteDiferenciaSmn = redondear(subtotalAporteDiferenciaSmn);
  totalGanadoPlanilla = redondear(totalGanadoPlanilla);
  totalDiferenciaSmn = redondear(totalDiferenciaSmn);
  const totalAporteConsolidado = redondear(subtotalAporteGeneral + subtotalAporteDiferenciaSmn);

  return {
    id: p.id,
    pls_id: p.id,
    empresaId: p.empresaId,
    pls_empresa_id: p.empresaId,
    periodoGestion: p.periodoGestion,
    pls_periodo_gestion: p.periodoGestion,
    periodoMes: p.periodoMes,
    pls_periodo_mes: p.periodoMes,
    fechaPresentacion: fechaPres,
    pls_fecha_presentacion: fechaPres,
    numeroEmpleados: p.numeroEmpleados,
    pls_numero_empleados: p.numeroEmpleados,
    tipoPlanilla: p.tipoPlanilla,
    pls_tipo_planilla: p.tipoPlanilla,
    estado: p.estado,
    pls_estado: p.estado,
    totalAporte,
    pls_total_aporte: totalAporte,
    subtotalAporteGeneral,
    pls_subtotal_aporte_general: subtotalAporteGeneral,
    subtotalAporteDiferenciaSmn,
    pls_subtotal_aporte_diferencia_smn: subtotalAporteDiferenciaSmn,
    totalAporteConsolidado,
    pls_total_aporte_consolidado: totalAporteConsolidado,
    totalGanadoPlanilla,
    pls_total_ganado_planilla: totalGanadoPlanilla,
    totalDiferenciaSmn,
    pls_total_diferencia_smn: totalDiferenciaSmn,
    empleadosMenoresSmn,
    pls_empleados_menores_smn: empleadosMenoresSmn,
    observaciones: p.observaciones || null,
    pls_observaciones: p.observaciones || null,
    liquidacionPortal,
    detalles,
    sancion: p.sancion ? mapSancion(p.sancion) : null,
    liquidaciones: (p.liquidaciones || []).map(mapLiquidacionMora),
    creadoEn: p.creadoEn,
    actualizadoEn: p.actualizadoEn,
  };
}

function mapMatriz(m) {
  const adeudado = aNumero(m.montoAdeudado);
  const fVenc = aIsoFecha(m.fechaVencimiento);
  const fPago = aIsoFecha(m.fechaPago);
  const mesNum = m.periodoMes;
  const nombreMes = NOMBRES_MESES[mesNum - 1] || String(mesNum);

  return {
    id: m.id,
    mca_id: m.id,
    empresaId: m.empresaId,
    mca_empresa_id: m.empresaId,
    periodoGestion: m.periodoGestion,
    mca_periodo_gestion: m.periodoGestion,
    periodoMes: mesNum,
    mca_periodo_mes: mesNum,
    mesNumero: mesNum,
    nombreMes,
    estadoAporte: m.estadoAporte,
    mca_estado_aporte: m.estadoAporte,
    estado: m.estadoAporte,
    fechaVencimiento: fVenc,
    fechaPago: fPago,
    planillaSalariosId: m.planillaSalariosId ?? null,
    montoAdeudado: adeudado,
    mca_monto_adeudado: adeudado,
    montoAporte: adeudado,
    observaciones: m.observaciones ?? null,
  };
}

function mapLiquidacionMora(l) {
  const ufvV = aNumero(l.ufvVencimiento, 6);
  const ufvL = aNumero(l.ufvLiquidacion, 6);
  const factor = aNumero(l.factorUfv, 8);
  const orig = aNumero(l.montoOriginal);
  const act = aNumero(l.montoActualizadoUfv);
  const tasa = aNumero(l.tasaInteresBcb, 4);
  const inter = aNumero(l.interesesMora);
  const multa = aNumero(l.multaSobreIntereses);
  const tot = aNumero(l.totalLiquidado);
  const fLiq = aIsoFecha(l.fechaLiquidacion);

  return {
    id: l.id,
    lqm_id: l.id,
    planillaSalariosId: l.planillaSalariosId,
    lqm_planilla_salarios_id: l.planillaSalariosId,
    fechaLiquidacion: fLiq,
    lqm_fecha_liquidacion: fLiq,
    diasMora: l.diasMora,
    lqm_dias_mora: l.diasMora,
    ufvVencimiento: ufvV,
    lqm_ufv_vencimiento: ufvV,
    ufvLiquidacion: ufvL,
    lqm_ufv_liquidacion: ufvL,
    factorUfv: factor,
    montoOriginal: orig,
    lqm_monto_capital_original: orig,
    lqm_monto_original: orig,
    montoActualizadoUfv: act,
    lqm_monto_actualizado_ufv: act,
    tasaInteresBcb: tasa,
    tasaBcb: tasa,
    lqm_tasa_interes_bcb: tasa,
    interesesMora: inter,
    lqm_monto_intereses: inter,
    lqm_intereses_mora: inter,
    multaSobreIntereses: multa,
    lqm_monto_multa_mora: multa,
    lqm_multa_sobre_intereses: multa,
    totalLiquidado: tot,
    lqm_monto_total_deuda: tot,
    lqm_total_liquidado: tot,
    estado: l.estado,
    lqm_estado: l.estado,
    observaciones: l.observaciones || null,
  };
}

function mapSancion(s) {
  const base = aNumero(s.montoBase);
  const multa = aNumero(s.montoMulta);
  const fLim = aIsoFecha(s.fechaLimitePresentacion);
  const fPres = aIsoFecha(s.fechaPresentacion);

  return {
    id: s.id,
    spl_id: s.id,
    planillaSalariosId: s.planillaSalariosId,
    spl_planilla_salarios_id: s.planillaSalariosId,
    fechaLimitePresentacion: fLim,
    fechaPresentacion: fPres,
    mesesAtraso: s.mesesAtraso,
    spl_meses_atraso: s.mesesAtraso,
    montoBase: base,
    spl_monto_base: base,
    montoMulta: multa,
    spl_monto_multa: multa,
    estado: s.estado,
    spl_estado: s.estado,
    observaciones: s.observaciones || null,
  };
}

function mapBloqueo(b) {
  const fIni = aIsoFecha(b.fechaInicio);
  const fFin = aIsoFecha(b.fechaFin);

  return {
    id: b.id,
    blm_id: b.id,
    empresaId: b.empresaId,
    blm_empresa_id: b.empresaId,
    fechaInicio: fIni,
    blm_fecha_inicio: fIni,
    fechaFin: fFin,
    blm_fecha_fin: fFin,
    estado: b.estado,
    blm_estado: b.estado,
    soloEmergencias: Boolean(b.soloEmergencias),
    solo_emergencias: Boolean(b.soloEmergencias),
    blm_solo_emergencias: Boolean(b.soloEmergencias),
    motivoBloqueo: b.motivoBloqueo || null,
    blm_motivo_bloqueo: b.motivoBloqueo || null,
    motivoLevantamiento: b.motivoLevantamiento || null,
    blm_motivo_levantamiento: b.motivoLevantamiento || null,
  };
}

function mapCuota(c) {
  const fVenc = aIsoFecha(c.fechaVencimiento);
  const fPago = aIsoFecha(c.fechaPago);

  return {
    id: c.id,
    cuc_id: c.id,
    convenioId: c.convenioId,
    numeroCuota: c.numeroCuota,
    fechaVencimiento: fVenc,
    saldoInicialCuota: aNumero(c.saldoInicialCuota),
    interesCuota: aNumero(c.interesCuota),
    capitalCuota: aNumero(c.capitalCuota),
    totalCuota: aNumero(c.totalCuota),
    estado: c.estado,
    fechaPago: fPago,
    montoPagado: c.montoPagado ? aNumero(c.montoPagado) : null,
    observaciones: c.observaciones || null,
  };
}

function mapConvenio(cv) {
  const fSusc = aIsoFecha(cv.fechaSuscripcion);
  const cuotas = (cv.cuotas || []).map(mapCuota);

  return {
    id: cv.id,
    cvp_id: cv.id,
    empresaId: cv.empresaId,
    cvp_empresa_id: cv.empresaId,
    numeroConvenio: cv.numeroConvenio,
    cvp_numero_convenio: cv.numeroConvenio,
    fechaSuscripcion: fSusc,
    cvp_fecha_suscripcion: fSusc,
    montoTotal: aNumero(cv.montoTotal),
    cvp_monto_total: aNumero(cv.montoTotal),
    cuotaInicial: aNumero(cv.cuotaInicial),
    cvp_cuota_inicial: aNumero(cv.cuotaInicial),
    saldoInsoluto: aNumero(cv.saldoInsoluto),
    cvp_saldo_insoluto: aNumero(cv.saldoInsoluto),
    numeroCuotas: cv.numeroCuotas,
    cvp_numero_cuotas: cv.numeroCuotas,
    tasaInteresMensual: aNumero(cv.tasaInteresMensual),
    cvp_tasa_interes_mensual: aNumero(cv.tasaInteresMensual),
    estado: cv.estado,
    cvp_estado: cv.estado,
    cuotasIncumplidas: cv.cuotasIncumplidas,
    cvp_cuotas_incumplidas: cv.cuotasIncumplidas,
    aportesCorreientesAlDia: Boolean(cv.aportesCorreientesAlDia),
    cvp_aportes_corrientes_al_dia: Boolean(cv.aportesCorreientesAlDia),
    observaciones: cv.observaciones || null,
    cuotas,
  };
}

function mapNotaAviso(n) {
  return {
    id: n.id,
    nav_id: n.id,
    empresaId: n.empresaId,
    nav_empresa_id: n.empresaId,
    liquidacionMoraId: n.liquidacionMoraId,
    numeroNota: n.numeroNota,
    nav_numero_nota: n.numeroNota,
    fechaEmision: aIsoFecha(n.fechaEmision),
    fechaVencimiento: aIsoFecha(n.fechaVencimiento),
    montoNotificado: aNumero(n.montoNotificado),
    nav_monto_notificado: aNumero(n.montoNotificado),
    estado: n.estado,
    nav_estado: n.estado,
    periodosDeudores: n.periodosDeudores || null,
    observaciones: n.observaciones || null,
  };
}

function mapNotaCargo(n) {
  return {
    id: n.id,
    nca_id: n.id,
    empresaId: n.empresaId,
    nca_empresa_id: n.empresaId,
    liquidacionMoraId: n.liquidacionMoraId,
    notaAvisoId: n.notaAvisoId,
    numeroNota: n.numeroNota,
    nca_numero_nota: n.numeroNota,
    fechaEmision: aIsoFecha(n.fechaEmision),
    montoBase: aNumero(n.montoBase),
    nca_monto_base: aNumero(n.montoBase),
    recargo3Pct: aNumero(n.recargo3Pct),
    nca_recargo_3pct: aNumero(n.recargo3Pct),
    totalConRecargo: aNumero(n.totalConRecargo),
    nca_total_con_recargo: aNumero(n.totalConRecargo),
    estado: n.estado,
    nca_estado: n.estado,
    observaciones: n.observaciones || null,
  };
}

function mapInformeCoactivo(i) {
  return {
    id: i.id,
    ipc_id: i.id,
    empresaId: i.empresaId,
    ipc_empresa_id: i.empresaId,
    notaCargoId: i.notaCargoId,
    numeroInforme: i.numeroInforme,
    ipc_numero_informe: i.numeroInforme,
    fechaEmision: aIsoFecha(i.fechaEmision),
    montoCoactivo: aNumero(i.montoCoactivo),
    ipc_monto_coactivo: aNumero(i.montoCoactivo),
    estadoProceso: i.estadoProceso,
    ipc_estado_proceso: i.estadoProceso,
    detallePeriodos: i.detallePeriodos || null,
    observaciones: i.observaciones || null,
    abogadoId: i.abogadoId,
  };
}

module.exports = {
  // Constantes
  TIPOS_PLANILLA,
  ESTADOS_PLANILLA,
  ESTADOS_APORTE,
  SMN_VIGENTE_DEFECTO,
  NOMBRES_MESES,

  // Cálculo y Simulación
  calcularAporte,
  calcularAporteIndividual,
  calcularFechaLimite,

  // Planillas de Salarios
  listarPlanillas,
  listarPlanillasPorEmpresa,
  obtenerPlanilla,
  crearPlanilla,
  preRecepcionarPlanilla,
  aprobarPlanillaVentanilla,
  actualizarPlanilla,
  cambiarEstadoPlanilla,
  eliminarPlanilla,

  // Matriz de Control de Aportes
  obtenerMatriz,
  obtenerMatrizPorEmpresa,
  listarMatriz,
  registrarPago,

  // Liquidación de Mora
  liquidarMora,
  previsualizarLiquidacionPortal,
  listarLiquidacionesPorPlanilla,

  // Bloqueo Preventivo
  consultarBloqueo,
  listarBloqueosPorEmpresa,
  activarBloqueo,
  levantarBloqueo,

  // Convenios de Pago
  crearConvenio,
  listarConvenios,
  obtenerConvenio,
  pagarCuota,

  // Cobranza Coactiva
  listarNotasAviso,
  crearNotaAviso,
  listarNotasCargo,
  crearNotaCargo,
  listarInformesCoactivos,
  crearInformeCoactivo,
  listarSanciones,
  // Portal del Empleador
  autogenerarBorradorPlanilla,
  declararPlanillaEnLineaPortal,
  calcularLiquidacionNominaDigital,
  autenticarEmpleadorPortal,
  cambiarPasswordPortal,
  buscarPlanillaPorCut,
  listarEmpresasDemoPortal,
  listarMisDeclaracionesPortal,

  // Mappers
  mapPlanillaSalarios,
  mapDetalleAporte,
  mapMatriz,
  mapLiquidacionMora,
  mapSancion,
  mapBloqueo,
  mapConvenio,
  mapCuota,
  mapNotaAviso,
  mapNotaCargo,
  mapInformeCoactivo,
};
