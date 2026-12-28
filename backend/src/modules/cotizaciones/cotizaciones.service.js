const { Prisma } = require('.prisma/integra-app-client');
const ExcelJS = require('exceljs');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const UfvService = require('../../services/ufv.service');
const LiquidacionPortal = require('../../services/liquidacion-portal.service');
const { rechazarUfvManual } = require('../../services/liquidacion-portal');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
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

async function crearPlanilla(empresaId, datos, req = null, codigoVentanilla = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await validarEmpresa(id);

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
      if (codigoVentanilla) {
        const periodo = cabecera.periodoGestion + '-' + String(cabecera.periodoMes).padStart(2, '0');
        const previa = await tx.declaracionGestion.findFirst({
          where: { OR: [{ codigo: codigoVentanilla }, { empresaId: id, periodo }] }, select: { id: true },
        });
        if (previa) throw new ApiError(409, 'recepcion_duplicada', 'El código o el período ya tiene un expediente. Consulte el seguimiento.');
      }
      const p = await tx.planillaSalarios.create({
        data: {
          empresaId: id,
          ...(codigoVentanilla && { codigoTramite: codigoVentanilla }),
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

      if (codigoVentanilla) {
        const data = require('../gestion-planillas/recepcion').desdePlanilla({ ...p, empresa });
        data.envioId = 'VENTANILLA:' + p.id;
        data.recibidoEn = new Date();
        data.datos.fuente = 'Recepción en ventanilla';
        data.datos.horaRecepcionDisponible = true;
        data.datos.codigoPatronal = empresa.numeroPatronal || null;
        data.datos.advertencia = 'Registro manual pendiente de verificación documental y de pago.';
        const expediente = await tx.declaracionGestion.create({ data });
        await tx.eventoGestion.create({ data: { declaracionId: expediente.id, usuarioId,
          operacion: 'RECEPCION_VENTANILLA', resultado: 'PENDIENTE' } });
        return { declaracionId: expediente.id, codigo: expediente.codigo };
      }
      return p;
    });

    if (codigoVentanilla) return planillaCreada;
    return mapPlanillaSalarios(planillaCreada);
  } catch (err) {
    if (err?.code === 'P2002') {
      if (codigoVentanilla) throw new ApiError(409, 'recepcion_duplicada', 'El código o el período ya fue registrado.');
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

function registrarNuevoAccesoPortal(body) {
  return require('../gestion-planillas/acceso-portal').registrarNuevoAcceso(body);
}

function solicitarRecuperacionPortal(body) {
  return require('../gestion-planillas/acceso-portal').solicitarRecuperacion(body);
}

function confirmarRecuperacionPortal(body) {
  return require('../gestion-planillas/acceso-portal').confirmarRecuperacion(body);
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

    // Retención AFP: para planillas públicas SIGEP convalidadas respeta el aporte AFP/Gestora declarado; caso contrario aplica 12.71%.
    // El aporte patronal CSC (10% o 3%) y la nivelación SMN NUNCA deducen AFP, RC-IVA ni otros descuentos.
    const afpDeclarado = Number(t.afp);
    const afp = t.origenSigep === true && Number.isFinite(afpDeclarado) && afpDeclarado >= 0
      ? Number(afpDeclarado.toFixed(2))
      : Number((tg * 0.1271).toFixed(2));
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
      ...(t.origenSigep === true && {
        origenSigep: true,
        itemBaja: String(t.itemBaja || '').trim(),
        cuentaBancariaEnmascarada: String(t.cuentaBancariaEnmascarada || '').trim(),
        estructuraProgramatica: String(t.estructuraProgramatica || '').trim(),
      }),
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

        let diasPagados = 30;
        let hb;
        let bAnt;
        if (prev && prev.haberBasico !== null && prev.haberBasico !== undefined && Number(prev.haberBasico) > 0) {
          hb = Number(Math.min(tg, Number(prev.haberBasico)).toFixed(2));
          bAnt = Number(Math.max(0, tg - hb).toFixed(2));
        } else if (String(ciPart).trim() === '6092913') {
          diasPagados = 15;
          hb = 7016.8;
          bAnt = 495.0;
        } else if (String(ciPart).trim() === '7719833') {
          diasPagados = 30;
          hb = 3300.0;
          bAnt = 1089.0;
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
          diasPagados,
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
      numeroPatronal: acceso?.numeroPatronal || empresa.numeroPatronal || null,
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
  if (payload.accion === 'candidatos-pagador') return integracion.candidatosPagador(id, payload);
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

async function verificarPeriodoEnInformeCoactivo(empresaId, periodoGestion, periodoMes) {
  const { indexarDocumentos, clave } = require('./mora-periodos');
  const claveObjetivo = clave(Number(periodoGestion), Number(periodoMes));
  const hoyIso = new Date().toISOString().slice(0, 10);

  const [planillas, matriz, notasAviso, notasCargo, informesCoactivos] = await Promise.all([
    typeof prisma.planillaSalarios?.findMany === 'function'
      ? prisma.planillaSalarios.findMany({
          where: { empresaId },
          select: { id: true, periodoGestion: true, periodoMes: true },
        })
      : [],
    typeof prisma.matrizControlAportes?.findFirst === 'function'
      ? prisma.matrizControlAportes.findFirst({
          where: { empresaId, periodoGestion: Number(periodoGestion), periodoMes: Number(periodoMes) },
          select: { estadoAporte: true },
        })
      : null,
    typeof prisma.notaAviso?.findMany === 'function'
      ? prisma.notaAviso.findMany({
          where: { empresaId, estado: { notIn: ['REGULARIZADA', 'ANULADA'] } },
          include: { liquidacionMora: { select: { planillaSalariosId: true } } },
        })
      : [],
    typeof prisma.notaCargo?.findMany === 'function'
      ? prisma.notaCargo.findMany({
          where: { empresaId, estado: { notIn: ['PAGADA', 'ANULADA'] } },
          include: { liquidacionMora: { select: { planillaSalariosId: true } } },
        })
      : [],
    typeof prisma.informeCoactivo?.findMany === 'function'
      ? prisma.informeCoactivo.findMany({
          where: { empresaId, estadoProceso: { not: 'ARCHIVADO' } },
          orderBy: { id: 'desc' },
        })
      : [],
  ]);

  if (matriz?.estadoAporte === 'COACTIVO') {
    return { enInformeCoactivo: true, numeroInforme: informesCoactivos[0]?.numeroInforme || '' };
  }

  const porPlanilla = new Map(planillas.map((p) => [p.id, clave(p.periodoGestion, p.periodoMes)]));
  const docs = indexarDocumentos({ notasAviso, notasCargo, informesCoactivos }, hoyIso, porPlanilla);
  const inf = docs.informes.get(claveObjetivo) || null;
  return {
    enInformeCoactivo: Boolean(inf),
    numeroInforme: inf?.numeroInforme || '',
  };
}

async function prepararDeclaracionPortal(id, payload, req) {
  rechazarUfvManual(payload);
  const empresa = await validarEmpresa(id);
  const convalidacion = await require('../validacion-planillas/convalidacion').exigir(prisma, empresa, payload);

  const periodoGestion = Number(payload.gestion || payload.periodoGestion) || new Date().getFullYear();
  const periodoMes = enteroMes(payload.mes || payload.periodoMes || (new Date().getMonth() + 1));

  const checkCoactivo = await verificarPeriodoEnInformeCoactivo(id, periodoGestion, periodoMes);
  if (checkCoactivo.enInformeCoactivo) {
    const nombreMes = NOMBRES_MESES[periodoMes - 1] || `Mes ${periodoMes}`;
    throw new ApiError(
      409,
      'periodo_en_informe_coactivo',
      `El período ${nombreMes} ${periodoGestion} ya cuenta con Informe Coactivo${
        checkCoactivo.numeroInforme ? ` (${checkCoactivo.numeroInforme})` : ''
      }. No está permitido regularizar ni subir planillas retroactivas; el Plan de Pagos se calcula automáticamente por Tasación.`
    );
  }
  const trabajadoresEntrada = payload.trabajadores || payload.lineas || payload.detalles;

  if (!Array.isArray(trabajadoresEntrada) || trabajadoresEntrada.length === 0 || trabajadoresEntrada.length > 10000 ||
      trabajadoresEntrada.some(t => !t || typeof t !== 'object' || Array.isArray(t))) {
    throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un trabajador en la planilla digital.');
  }

  // Recalcular formalmente todas las líneas (solo planillas SIGEP públicas convalidadas conservan AFP origen)
  const trabajadoresNormalizados = convalidacion?.formato === 'SIGEP'
    ? trabajadoresEntrada.map((t, i) => ({
      ...t,
      origenSigep: true,
      itemBaja: convalidacion.trabajadores[i]?.itemBaja || t.itemBaja || '',
      cuentaBancariaEnmascarada: convalidacion.trabajadores[i]?.cuentaBancariaEnmascarada || t.cuentaBancariaEnmascarada || '',
      estructuraProgramatica: convalidacion.trabajadores[i]?.estructuraProgramatica || t.estructuraProgramatica || '',
    }))
    : trabajadoresEntrada.map(({ origenSigep, ...resto }) => resto);
  const calculo = calcularLiquidacionNominaDigital(trabajadoresNormalizados, true);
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
  const numeroPatronal = acceso?.numeroPatronal || empresa.numeroPatronal || empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`;
  const datos = {
    ...calculo,
    ...(convalidacion && {
      convalidacion: {
        id: convalidacion.id,
        version: convalidacion.version,
        periodo: convalidacion.periodo,
        formato: convalidacion.formato || 'ESTANDAR',
        nombreArchivo: convalidacion.nombreArchivo,
        fechaConvalidacion: convalidacion.fechaConvalidacion,
      },
      ...(convalidacion.formato === 'SIGEP' && {
        sigep: {
          id: convalidacion.id,
          version: convalidacion.version,
          metadatos: convalidacion.metadatos || null,
          totales: convalidacion.totales || null,
        },
      }),
    }),
    liquidacion,
    sha256,
    empresa: {
      id,
      razonSocial: empresa.razonSocial,
      tipoEmpleador: empresa.tipoEmpleador,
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

async function buscarPlanillaPorCutPropia(codigoCut, empresaId) {
  const cutLimpio = String(codigoCut || '').trim();
  const empId = enteroPositivo(empresaId, 'empresaId');
  if (!cutLimpio) {
    throw new ApiError(400, 'cut_requerido', 'Debe proporcionar un Código CUT o N° de trámite.');
  }
  const planilla = await prisma.planillaSalarios.findFirst({
    where: {
      empresaId: empId,
      OR: [
        { codigoTramite: { equals: cutLimpio, mode: 'insensitive' } },
        { observaciones: { contains: cutLimpio, mode: 'insensitive' } },
      ],
    },
    include: includePlanilla,
    orderBy: { id: 'desc' },
  });
  if (!planilla) {
    throw new ApiError(404, 'tramite_no_encontrado', `No se encontró ningún trámite con la referencia: "${cutLimpio}".`);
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
    const correlatividad = require('../gestion-planillas/correlatividad');
    await correlatividad.bloquearEmpresa(tx, planilla.empresaId);
    await require('./detalle-mora.service').impedirModificarCongelados(tx, planilla.empresaId,
      [correlatividad.periodo(planilla.periodoGestion, planilla.periodoMes)]);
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
// CONVENIOS DE PAGO Y COBRANZA COACTIVA (TABLA DE AMORTIZACIONES D.S. 25714)
// ─────────────────────────────────────────────────────────────────────────────

let cacheUfvVariable = null;
function cargarTablaUfvVariable() {
  if (cacheUfvVariable) return cacheUfvVariable;
  try {
    const ruta = path.join(__dirname, '../../data/ufv-variable.json');
    if (fs.existsSync(ruta)) {
      cacheUfvVariable = JSON.parse(fs.readFileSync(ruta, 'utf8'));
    } else {
      cacheUfvVariable = {};
    }
  } catch (_) {
    cacheUfvVariable = {};
  }
  return cacheUfvVariable;
}

/**
 * Calcula la "Fecha anterior a la fecha de reporte" conforme a la fórmula oficial del Excel CSC:
 * =IF(WEEKDAY(D,2)>5,"FIN DE SEMANA",IF(WEEKDAY(D,2)=1,D-3,D-1))
 * Si la fecha cae lunes, retrocede al viernes (D-3); si cae sábado/domingo retrocede al viernes previo;
 * en martes a viernes retrocede 1 día (D-1).
 */
function calcularFechaAnteriorReporte(fechaStr) {
  const iso = aIsoFecha(fechaStr) || new Date().toISOString().slice(0, 10);
  const d = new Date(`${iso}T12:00:00Z`);
  const day = d.getUTCDay(); // 0=Dom, 1=Lun, ..., 6=Sab
  let restarDias = 1;
  if (day === 1) {
    restarDias = 3; // Lunes -> Viernes
  } else if (day === 0) {
    restarDias = 2; // Domingo -> Viernes
  } else if (day === 6) {
    restarDias = 1; // Sábado -> Viernes
  }
  const ant = new Date(d.getTime() - restarDias * 86400000);
  return {
    fechaReporte: iso,
    fechaAnterior: ant.toISOString().slice(0, 10),
    esFinDeSemana: day === 0 || day === 6,
  };
}

/**
 * Obtiene la UFV y Tasa de Interés de la tabla oficial VARIABLE del Excel o de la BD/BCB.
 */
async function obtenerUfvTablaAmortizacion(fechaStr) {
  const { fechaReporte, fechaAnterior, esFinDeSemana } = calcularFechaAnteriorReporte(fechaStr);
  const tasaAnualDecimal = Number(process.env.TASA_INTERES_ANUAL_MORA || 0.0999);
  const tasaInteres = Number(((tasaAnualDecimal > 1 ? tasaAnualDecimal : tasaAnualDecimal * 100)).toFixed(2));

  // Mecanismo resiliente con fallback a tabla UFV variable oficial
  const desde = fechaAnterior <= fechaReporte ? fechaAnterior : fechaReporte;
  const hasta = fechaReporte >= fechaAnterior ? fechaReporte : fechaAnterior;
  let datos = null;
  try {
    datos = await UfvService.consultarRango(desde, hasta);
  } catch (_) {
    datos = null;
  }
  const porFecha = new Map(((datos && datos.registros) || []).map((r) => [r.fecha, r]));
  const tablaJson = cargarTablaUfvVariable();
  const valJsonAnterior = tablaJson[fechaAnterior];
  const valJsonReporte = tablaJson[fechaReporte];

  const regAnterior =
    porFecha.get(fechaAnterior) ||
    (valJsonAnterior ? { valor: valJsonAnterior[0], fuente: 'Tabla UFV D.S. 25714' } : null);
  const regReporte =
    porFecha.get(fechaReporte) ||
    (valJsonReporte ? { valor: valJsonReporte[0], fuente: 'Tabla UFV D.S. 25714' } : null);
  const ultimaFechaBcb = datos?.ultimaFechaDisponible || null;

  if (!regAnterior || !regReporte) {
    const fechaFaltante = !regReporte ? fechaReporte : fechaAnterior;
    return {
      fechaReporte,
      fechaAnterior,
      esFinDeSemana,
      ufvReporte: 0,
      ufvDiaReporte: 0,
      tasaInteresAnual: tasaInteres,
      tasaAmortizacionMensual: 0.01,
      fuenteUfv: '',
      ultimaFechaBcb,
      ufvDisponible: false,
      mensajeError: `El Banco Central de Bolivia aún no publicó la UFV oficial para el ${fechaFaltante}${
        ultimaFechaBcb ? ` (publicada únicamente hasta el ${ultimaFechaBcb})` : ''
      }.`,
    };
  }

  return {
    fechaReporte,
    fechaAnterior,
    esFinDeSemana,
    ufvReporte: Number(Number(regAnterior.valor).toFixed(5)),
    ufvDiaReporte: Number(Number(regReporte.valor).toFixed(5)),
    tasaInteresAnual: tasaInteres,
    tasaAmortizacionMensual: 0.01,
    fuenteUfv: `${regAnterior.fuente || 'Banco Central de Bolivia'} (verificado)`,
    ultimaFechaBcb,
    ufvDisponible: true,
    mensajeError: null,
  };
}

function serializarMetadataAmortizacion(textoObs, meta) {
  const limpio = String(textoObs || '').split('\nAMORTIZACION_DS25714:')[0].trim();
  if (!meta) return limpio || 'Convenio de pago suscrito ante la CSC (D.S. 25714)';
  return `${limpio || 'Convenio de pago suscrito ante la CSC (D.S. 25714)'}\nAMORTIZACION_DS25714:${JSON.stringify(meta)}`;
}

function extraerMetadataAmortizacion(observaciones) {
  const txt = String(observaciones || '');
  const marcador = 'AMORTIZACION_DS25714:';
  const idx = txt.indexOf(marcador);
  if (idx === -1) return null;
  try {
    return JSON.parse(txt.slice(idx + marcador.length).trim());
  } catch (_) {
    return null;
  }
}

function limpiarObservacionesAmortizacion(observaciones) {
  const txt = String(observaciones || '');
  return txt.split('\nAMORTIZACION_DS25714:')[0].trim() || null;
}

async function verificarDisponibilidadComprobanteConvenio(numeroRaw, empresaIdParam = null) {
  const limpio = String(numeroRaw || '').trim();
  if (!limpio) {
    return { disponible: false, motivo: 'vacio', mensaje: 'Ingrese el N° de Boleta / Comprobante Bancario.' };
  }
  if (!/^\d+$/.test(limpio)) {
    return {
      disponible: false,
      motivo: 'formato',
      mensaje: '⚠ El N° de Boleta Bancaria debe contener únicamente números.',
    };
  }

  // 1. Verificar que el empleador no esté intentando usar su propio NIT o N° Patronal como N° de boleta
  const empIdNum = Number(empresaIdParam) || 0;
  if (empIdNum > 0) {
    const [emp, acceso] = await Promise.all([
      prisma.empresa.findUnique({ where: { id: empIdNum } }).catch(() => null),
      prisma.accesoPortal.findUnique({ where: { empresaId: empIdNum } }).catch(() => null),
    ]);
    const nitSoloDigitos = String(emp?.nit || '').replace(/\D+/g, '');
    const patronalSoloDigitos = String(acceso?.numeroPatronal || emp?.nroResolucionAsuss || '').replace(/\D+/g, '');
    if ((nitSoloDigitos && limpio === nitSoloDigitos) || (patronalSoloDigitos && limpio === patronalSoloDigitos)) {
      return {
        disponible: false,
        motivo: 'nro_empleador',
        mensaje:
          '⚠ El número ingresado corresponde al NIT o N° Patronal del empleador. Ingrese el N° real de la Boleta Bancaria.',
      };
    }
  } else {
    const accesoCoincidente = await prisma.accesoPortal
      .findMany({ select: { numeroPatronal: true } })
      .catch(() => []);
    if (accesoCoincidente.some((a) => String(a.numeroPatronal || '').replace(/\D+/g, '') === limpio && limpio.length >= 7)) {
      return {
        disponible: false,
        motivo: 'nro_empleador',
        mensaje:
          '⚠ El número ingresado corresponde a un N° Patronal de empleador, no a una Boleta Bancaria.',
      };
    }
  }

  // 2. Verificar tabla central de reserva de comprobantes (Gestión de Planillas / Ventanilla / Convenios)
  const reservaGlobal = await prisma.reservaComprobante
    .findUnique({ where: { numero: limpio.toUpperCase() } })
    .catch(() => null);
  if (reservaGlobal) {
    return {
      disponible: false,
      motivo: 'duplicado',
      mensaje:
        '⚠ Este N° de Boleta Bancaria ya fue registrado anteriormente en el sistema. No se pueden repetir números de comprobante.',
    };
  }

  // 3. Verificar depósitos iniciales del 30% en todos los convenios registrados
  const conveniosPrevios = await prisma.convenioPago
    .findMany({ select: { id: true, numeroConvenio: true, observaciones: true } })
    .catch(() => []);
  for (const c of conveniosPrevios) {
    const meta = extraerMetadataAmortizacion(c.observaciones);
    if (meta && String(meta.nroComprobanteInicial || '').trim() === limpio) {
      return {
        disponible: false,
        motivo: 'duplicado',
        mensaje: `⚠ Este N° de Boleta Bancaria ya fue utilizado en el depósito del 30% del convenio ${c.numeroConvenio}. No se pueden repetir boletas.`,
      };
    }
  }

  // 4. Verificar cuotas pagadas de todos los convenios
  const cuotasPagadas = await prisma.cuotaConvenio
    .findMany({
      where: { estado: 'PAGADA' },
      select: { id: true, numeroCuota: true, observaciones: true, convenio: { select: { numeroConvenio: true } } },
    })
    .catch(() => []);
  const regexComp = new RegExp(`Comp\\.\\s*N°:\\s*${limpio}(?!\\d)`);
  for (const cu of cuotasPagadas) {
    const obs = String(cu.observaciones || '');
    let metaCu = null;
    if (obs.startsWith('{')) {
      try {
        metaCu = JSON.parse(obs);
      } catch (_) {}
    }
    const compDirecto = String(metaCu?.nroComprobante || '').trim();
    const textoObs = String(metaCu?.observacionesPago || obs);
    if (compDirecto === limpio || regexComp.test(textoObs)) {
      const refConv = cu.convenio?.numeroConvenio ? ` (${cu.convenio.numeroConvenio}, Cuota #${cu.numeroCuota})` : '';
      return {
        disponible: false,
        motivo: 'duplicado',
        mensaje: `⚠ Este N° de Boleta Bancaria ya fue utilizado anteriormente${refConv}. No se pueden repetir números de comprobante.`,
      };
    }
  }

  return { disponible: true, motivo: null, mensaje: '' };
}

async function crearConvenio(datos, req = null) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  const empresa = await validarEmpresa(empresaId);

  // Bloqueo obligatorio: si la empresa ya tiene un Convenio / Plan de Pagos VIGENTE, NO puede entrar a otro
  const convenioVigenteExistente = await prisma.convenioPago.findFirst({
    where: {
      empresaId,
      estado: 'VIGENTE',
    },
    orderBy: { id: 'desc' },
  });
  if (convenioVigenteExistente) {
    throw new ApiError(
      409,
      'convenio_vigente_existente',
      `La empresa ya cuenta con el Plan de Pagos vigente Nº ${convenioVigenteExistente.numeroConvenio}. No puede ingresar a otro plan de pagos hasta concluir el vigente.`
    );
  }

  // Bloqueo obligatorio según verificación del funcionario: si confirmó que la empresa está en Proceso Judicial, NO puede acceder a Plan de Pagos
  if (datos.enProcesoJudicial === true) {
    throw new ApiError(
      409,
      'empresa_en_proceso_judicial',
      'La empresa fue reportada en Proceso Judicial / Asesoría Legal. Por normativa, no puede acogerse a Convenio ni Plan de Pagos.'
    );
  }

  // Regla institucional: la empresa debe tener subidas todas sus planillas en mora antes de entrar a Plan de Pagos
  const desglosePrevio = await obtenerDesgloseDeudaConvenioEmpresa(empresaId, datos.fechaReporte).catch(() => null);
  if (desglosePrevio && Array.isArray(desglosePrevio.detallePeriodos) && desglosePrevio.detallePeriodos.length > 0) {
    const periodosSinPlanilla = desglosePrevio.detallePeriodos.filter(p => !p.planillaPresentada).map(p => p.periodo);
    if (periodosSinPlanilla.length > 0) {
      throw new ApiError(
        409,
        'planillas_pendientes_subida',
        `La empresa debe subir primero todas sus planillas en mora (${periodosSinPlanilla.join(', ')}) antes de ingresar a un Plan de Pagos.`
      );
    }
    const fisicas = datos.planillasFisicasVerificadas && typeof datos.planillasFisicasVerificadas === 'object'
      ? datos.planillasFisicasVerificadas
      : {};
    const periodosSinCotejo = desglosePrevio.detallePeriodos
      .filter(p => !fisicas[p.periodo])
      .map(p => p.periodo);
    if (periodosSinCotejo.length > 0) {
      throw new ApiError(
        409,
        'cotejo_fisico_requerido',
        `Debe marcar como "Verificada con Físico" todas las planillas adeudadas (${periodosSinCotejo.join(', ')}) antes de formalizar el convenio.`
      );
    }
  }

  // Desglose D.S. 25714 (si se envían los componentes individuales, se consolida el montoTotal)
  const tieneDesglose =
    datos.aportesDevengados !== undefined ||
    datos.actualizaciones !== undefined ||
    datos.intereses !== undefined ||
    datos.multas !== undefined ||
    datos.gastosJudiciales !== undefined;

  const aportesDevengados = monto(datos.aportesDevengados ?? datos.montoTotal ?? 0, 'aportesDevengados');
  const actualizaciones = monto(datos.actualizaciones ?? 0, 'actualizaciones');
  const intereses = monto(datos.intereses ?? 0, 'intereses');
  const multas = monto(datos.multas ?? 0, 'multas');
  const gastosJudiciales = monto(datos.gastosJudiciales ?? 0, 'gastosJudiciales');

  const subtotalDesglose = redondear(
    aportesDevengados + actualizaciones + intereses + multas + gastosJudiciales
  );

  const montoTotal = tieneDesglose && subtotalDesglose > 0
    ? subtotalDesglose
    : monto(datos.montoTotal, 'montoTotal');

  if (montoTotal <= 0) {
    throw new ApiError(400, 'datos_invalidos', 'El monto total liquidado debe ser mayor a cero');
  }

  const cuotaInicial = monto(datos.cuotaInicial, 'cuotaInicial');
  const inicialExacta30 = redondear(montoTotal * 0.3);
  if (Math.abs(cuotaInicial - inicialExacta30) > 0.05) {
    throw new ApiError(
      400,
      'cuota_inicial_insuficiente',
      `El depósito inicial debe ser exactamente el 30% del total adeudado (Bs ${inicialExacta30}). La institución no se hace responsable por pagos en demasía.`
    );
  }

  const bancoDepositoInicial = textoOpcional(datos.bancoDepositoInicial) || 'Banco Unión S.A.';
  const nroComprobanteInicial = textoOpcional(datos.nroComprobanteInicial);
  if (datos.validarReciboBancario && !nroComprobanteInicial) {
    throw new ApiError(
      400,
      'recibo_bancario_requerido',
      'Debe registrar el N° de Comprobante / Boleta Bancaria del depósito del 30% inicial para suscribir el convenio.'
    );
  }
  if (nroComprobanteInicial) {
    const verifComp = await verificarDisponibilidadComprobanteConvenio(nroComprobanteInicial, empresaId);
    if (!verifComp.disponible) {
      throw new ApiError(409, 'comprobante_duplicado', verifComp.mensaje.replace(/^⚠\s*/, ''));
    }
  }

  // Validación estricta de Respaldo para Informe Técnico y Checklist de 8 Requisitos Documentales
  const camposRespaldoObligatorios = [
    ['numeroReciboOficial', 'Nº Recibo Oficial de Caja (30%)'],
    ['fechaReciboOficial', 'Fecha Recibo Oficial de Caja'],
    ['hojaRuta', 'Hoja de Ruta de Recepción'],
    ['fechaHojaRuta', 'Fecha Hoja de Ruta'],
    ['citeInformeTecnico', 'CITE Informe Técnico'],
    ['matriculaSeprec', 'Matrícula de Comercio SEPREC'],
    ['testimonioPoder', 'Poder Rep. Legal (Testimonio Nº)'],
    ['testimonioConstitucion', 'Escritura Constitución (Testimonio Nº)'],
  ];
  const camposRespaldoFaltantes = camposRespaldoObligatorios
    .filter(([key]) => !String(datos[key] || '').trim())
    .map(([, label]) => label);
  const requisitosValidos = Array.isArray(datos.requisitosPresentados)
    ? datos.requisitosPresentados.map(r => String(r || '').trim()).filter(Boolean)
    : [];
  if (camposRespaldoFaltantes.length > 0 || requisitosValidos.length < 8) {
    const partes = [];
    if (camposRespaldoFaltantes.length > 0) {
      partes.push(`campos obligatorios faltantes: ${camposRespaldoFaltantes.join(', ')}`);
    }
    if (requisitosValidos.length < 8) {
      partes.push(`debe marcar los 8 requisitos documentales (recibidos: ${requisitosValidos.length}/8)`);
    }
    throw new ApiError(
      400,
      'requisitos_informe_incompletos',
      `No se puede formalizar el convenio: ${partes.join('; ')}.`
    );
  }

  const numeroCuotas = enteroPositivo(datos.numeroCuotas, 'numeroCuotas');
  if (numeroCuotas > 60) {
    throw new ApiError(400, 'plazo_excedido', 'El plazo máximo para convenios de pago es de 60 cuotas (5 años)');
  }

  const fechaReporteStr = datos.fechaReporte || datos.fechaSuscripcion || new Date().toISOString().slice(0, 10);
  const infoUfv = await obtenerUfvTablaAmortizacion(fechaReporteStr);
  const ufvReporte = Number(datos.ufvReporte) > 0 ? Number(Number(datos.ufvReporte).toFixed(5)) : infoUfv.ufvReporte;
  const tasaInteresAnual = Number(datos.tasaInteresAnual) > 0 ? Number(datos.tasaInteresAnual) : infoUfv.tasaInteresAnual;

  const tasaInteresMensual = datos.tasaInteresMensual ? Number(datos.tasaInteresMensual) : 1.0;
  const saldoInsoluto = redondear(Math.max(0, montoTotal - cuotaInicial));
  const r = tasaInteresMensual / 100; // 0.01 (1% mensual según D.S. 25714)
  const n = numeroCuotas;

  // Fórmula exacta del Excel CSC: (IMPORTE_TOTAL * 0.01) / (1 - (1 + 0.01)^-n)
  const cuotaMensualExacta =
    r > 0 ? (saldoInsoluto * r) / (1 - Math.pow(1 + r, -n)) : saldoInsoluto / n;
  const cuotaMensual = redondear(cuotaMensualExacta);
  const cuotaUfvMensual = ufvReporte > 0 ? redondear(cuotaMensualExacta / ufvReporte) : 0;

  const cuotasData = [];
  const fechasPersonalizadas = Array.isArray(datos.fechasPago) ? datos.fechasPago : [];
  let saldoActual = saldoInsoluto;
  const fechaBase = new Date(`${infoUfv.fechaReporte}T12:00:00Z`);
  const diaBaseSeguro = Math.min(25, Math.max(1, Number(datos.diaBasePagoMensual) || fechaBase.getUTCDate()));

  const calcularPascuaUtcBackend = (anio) => {
    const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100;
    const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
    const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
    const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
    const m = Math.floor((a + 11 * h + 22 * l) / 451);
    const mes = Math.floor((h + l - 7 * m + 114) / 31);
    const dia = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(Date.UTC(anio, mes - 1, dia, 12, 0, 0));
  };

  const esFeriadoBoliviaBackend = (cursorUtc) => {
    const anio = cursorUtc.getUTCFullYear();
    const iso = cursorUtc.toISOString().slice(0, 10);
    const set = new Set();
    for (const [m, d] of [[1, 1], [1, 22], [5, 1], [6, 21], [8, 6], [11, 2], [12, 25]]) {
      const dt = new Date(Date.UTC(anio, m - 1, d, 12, 0, 0));
      set.add(dt.toISOString().slice(0, 10));
      if (dt.getUTCDay() === 0) {
        set.add(new Date(dt.getTime() + 86400000).toISOString().slice(0, 10));
      }
    }
    const pascua = calcularPascuaUtcBackend(anio);
    for (const offset of [-48, -47, -2, 60]) {
      set.add(new Date(pascua.getTime() + offset * 86400000).toISOString().slice(0, 10));
    }
    return set.has(iso);
  };

  const ajustarADiaHabilBackend = (fechaCandidata) => {
    let cur = new Date(fechaCandidata.getTime());
    for (let g = 0; g < 10; g++) {
      const dow = cur.getUTCDay();
      if (dow === 0 || dow === 6 || esFeriadoBoliviaBackend(cur)) {
        cur = new Date(cur.getTime() + 86400000);
        continue;
      }
      break;
    }
    return cur;
  };

  for (let i = 1; i <= n; i++) {
    // En el Excel oficial:
    // E_i = ROUND(D_i * 1%, 2)
    // F_i = ROUND(G_i - E_i, 2)
    // D_{i+1} = D_i - F_i
    const interes = redondear(saldoActual * r);
    const capital = redondear(cuotaMensualExacta - interes);
    const totalCuota = cuotaMensual;

    let fechaVenc;
    if (fechasPersonalizadas[i - 1]) {
      fechaVenc = ajustarADiaHabilBackend(
        new Date(`${String(fechasPersonalizadas[i - 1]).slice(0, 10)}T12:00:00Z`)
      );
    } else {
      const candidata = new Date(Date.UTC(fechaBase.getUTCFullYear(), fechaBase.getUTCMonth() + i, diaBaseSeguro, 12, 0, 0));
      fechaVenc = ajustarADiaHabilBackend(candidata);
    }

    cuotasData.push({
      numeroCuota: i,
      fechaVencimiento: fechaVenc,
      saldoInicialCuota: saldoActual,
      interesCuota: interes,
      capitalCuota: capital,
      totalCuota,
      estado: 'PENDIENTE',
      observaciones: JSON.stringify({
        totalCuotaExacta: Number(cuotaMensualExacta.toFixed(6)),
        cuotaUfv: cuotaUfvMensual,
        ufvBase: ufvReporte,
      }),
    });

    saldoActual = Math.max(0, redondear(saldoActual - capital));
  }

  const acceso = await prisma.accesoPortal.findUnique({ where: { empresaId } }).catch(() => null);
  const numeroPatronal =
    textoOpcional(datos.numeroPatronal) ||
    acceso?.numeroPatronal ||
    empresa.numeroPatronal ||
    empresa.nroResolucionAsuss ||
    `927-0${String(empresa.id).padStart(4, '0')}`;

  const metadataAmortizacion = {
    empresaNombre: empresa.razonSocial,
    nit: empresa.nit,
    numeroPatronal,
    fechaReporte: infoUfv.fechaReporte,
    fechaAnteriorReporte: datos.fechaAnteriorReporte || infoUfv.fechaAnterior,
    ufvReporte,
    tasaInteresAnual,
    tasaInteresMensual,
    aportesDevengados: tieneDesglose ? aportesDevengados : montoTotal,
    actualizaciones: tieneDesglose ? actualizaciones : 0,
    intereses: tieneDesglose ? intereses : 0,
    multas: tieneDesglose ? multas : 0,
    gastosJudiciales: tieneDesglose ? gastosJudiciales : 0,
    subtotalDeuda: montoTotal,
    fechaDepositoInicial: datos.fechaDepositoInicial || infoUfv.fechaReporte,
    bancoDepositoInicial,
    nroComprobanteInicial: nroComprobanteInicial || null,
    planillasFisicasVerificadas: datos.planillasFisicasVerificadas || {},
    porcentajeDepositoInicial: 30,
    cuotaInicial,
    importeTotalFinanciar: saldoInsoluto,
    cuotaMensualExacta: Number(cuotaMensualExacta.toFixed(6)),
    cuotaUfvMensual,
    notaPeriodoDeuda:
      textoOpcional(datos.notaPeriodoDeuda) ||
      'La presente Tabla de Amortización corresponde a Aportes Devengados según liquidación practicada.',
    notaCargoNumero: textoOpcional(datos.notaCargoNumero) || '',
    citeInformeTecnico: textoOpcional(datos.citeInformeTecnico) || '',
    hojaRuta: textoOpcional(datos.hojaRuta) || '',
    fechaHojaRuta: textoOpcional(datos.fechaHojaRuta) || '',
    numeroReciboOficial: textoOpcional(datos.numeroReciboOficial) || '',
    fechaReciboOficial: textoOpcional(datos.fechaReciboOficial) || '',
    numeroDepositoInicial: textoOpcional(datos.nroComprobanteInicial || datos.numeroDepositoInicial) || '',
    matriculaSeprec: textoOpcional(datos.matriculaSeprec) || '',
    testimonioPoder: textoOpcional(datos.testimonioPoder) || '',
    testimonioConstitucion: textoOpcional(datos.testimonioConstitucion) || '',
    requisitosPresentados: Array.isArray(datos.requisitosPresentados)
      ? datos.requisitosPresentados.map(r => String(r || '').trim()).filter(Boolean)
      : [],
    lugarFechaPie: textoOpcional(datos.lugarFechaPie) || `La Paz, ${infoUfv.fechaReporte}`,
  };

  const numeroConvenio =
    textoOpcional(datos.numeroConvenio) ||
    `CONV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

  const usuarioId = req?.usuario?.id ?? datos.usuarioId ?? null;
  const observacionesFinal = serializarMetadataAmortizacion(datos.observaciones, metadataAmortizacion);

  const creado = await prisma.$transaction(async (tx) => {
    const conv = await tx.convenioPago.create({
      data: {
        empresaId,
        numeroConvenio,
        fechaSuscripcion: fechaBase,
        montoTotal,
        cuotaInicial,
        saldoInsoluto,
        numeroCuotas,
        tasaInteresMensual,
        estado: 'VIGENTE',
        cuotasIncumplidas: 0,
        aportesCorreientesAlDia: true,
        observaciones: observacionesFinal,
        usuarioId,
        cuotas: {
          create: cuotasData,
        },
      },
      include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
    });

    if (nroComprobanteInicial) {
      await require('../gestion-planillas/comprobantes').reservar(tx, nroComprobanteInicial, `convenio30:${conv.id}`);
    }

    // Actualizar estado de períodos en mora de la matriz a EN_CONVENIO
    await tx.matrizControlAportes.updateMany({
      where: {
        empresaId,
        estadoAporte: { in: ['EN_MORA', 'PENDIENTE', 'COACTIVO'] },
      },
      data: {
        estadoAporte: 'EN_CONVENIO',
        observaciones: `Acogido a Convenio ${numeroConvenio} (Depósito inicial 30% verificado)`,
      },
    });

    // Levantamiento automático del bloqueo preventivo de prestaciones médicas al suscribir convenio y pagar el 30% inicial
    await tx.bloqueoMora.updateMany({
      where: {
        empresaId,
        estado: 'ACTIVO',
      },
      data: {
        estado: 'LEVANTADO',
        fechaFin: new Date(),
        motivoLevantamiento: `Levantamiento automático por suscripción de Convenio de Pago ${numeroConvenio} y pago del 30% inicial (D.S. 25714)`,
        usuarioLevantaId: usuarioId,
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

async function actualizarDatosInformeTecnicoConvenio(id, datos = {}) {
  const convId = enteroPositivo(id, 'convenioId');
  const existente = await prisma.convenioPago.findUnique({
    where: { id: convId },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });
  if (!existente) {
    throw new ApiError(404, 'convenio_no_encontrado', 'El convenio solicitado no existe.');
  }

  const metaActual = extraerMetadataAmortizacion(existente.observaciones) || {};
  const metaActualizada = {
    ...metaActual,
    citeInformeTecnico: textoOpcional(datos.citeInformeTecnico) ?? metaActual.citeInformeTecnico ?? '',
    hojaRuta: textoOpcional(datos.hojaRuta) ?? metaActual.hojaRuta ?? '',
    fechaHojaRuta: textoOpcional(datos.fechaHojaRuta) ?? metaActual.fechaHojaRuta ?? '',
    numeroReciboOficial: textoOpcional(datos.numeroReciboOficial) ?? metaActual.numeroReciboOficial ?? '',
    fechaReciboOficial: textoOpcional(datos.fechaReciboOficial) ?? metaActual.fechaReciboOficial ?? '',
    numeroDepositoInicial: textoOpcional(datos.numeroDepositoInicial) ?? metaActual.numeroDepositoInicial ?? '',
    matriculaSeprec: textoOpcional(datos.matriculaSeprec) ?? metaActual.matriculaSeprec ?? '',
    testimonioPoder: textoOpcional(datos.testimonioPoder) ?? metaActual.testimonioPoder ?? '',
    testimonioConstitucion: textoOpcional(datos.testimonioConstitucion) ?? metaActual.testimonioConstitucion ?? '',
    notaCargoNumero: textoOpcional(datos.notaCargoNumero) ?? metaActual.notaCargoNumero ?? '',
    requisitosPresentados: Array.isArray(datos.requisitosPresentados)
      ? datos.requisitosPresentados.map(r => String(r || '').trim()).filter(Boolean)
      : (metaActual.requisitosPresentados || []),
  };

  const obsLimpias = limpiarObservacionesAmortizacion(existente.observaciones);
  const nuevasObservaciones = `${obsLimpias ? `${obsLimpias}\n` : ''}AMORTIZACION_DS25714:${JSON.stringify(metaActualizada)}`;

  const actualizado = await prisma.convenioPago.update({
    where: { id: convId },
    data: { observaciones: nuevasObservaciones },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });
  return mapConvenio(actualizado);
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
  if (cuota.estado === 'PAGADA') {
    throw new ApiError(400, 'cuota_ya_pagada', `La cuota #${cuota.numeroCuota} ya se encuentra pagada.`);
  }
  const cuotaAnteriorPendiente = await prisma.cuotaConvenio.findFirst({
    where: {
      convenioId: cuota.convenioId,
      numeroCuota: { lt: cuota.numeroCuota },
      estado: { not: 'PAGADA' },
    },
    orderBy: { numeroCuota: 'asc' },
  });
  if (cuotaAnteriorPendiente) {
    throw new ApiError(
      400,
      'cuota_anterior_pendiente',
      `No puede pagar la cuota #${cuota.numeroCuota} mientras la cuota #${cuotaAnteriorPendiente.numeroCuota} no haya sido pagada.`
    );
  }

  const fechaPagoStr = payload.fechaPago ? aIsoFecha(payload.fechaPago) : new Date().toISOString().slice(0, 10);
  const fechaPago = new Date(`${fechaPagoStr}T12:00:00Z`);

  let metaExistente = {};
  if (cuota.observaciones && String(cuota.observaciones).startsWith('{')) {
    try {
      metaExistente = JSON.parse(cuota.observaciones);
    } catch (_) {}
  }

  const infoUfvPago = await obtenerUfvTablaAmortizacion(fechaPagoStr);
  if (infoUfvPago.ufvDisponible === false || !infoUfvPago.ufvDiaReporte || infoUfvPago.ufvDiaReporte <= 0) {
    throw new ApiError(
      400,
      'ufv_no_publicada',
      infoUfvPago.mensajeError ||
        `No existe UFV oficial publicada por el BCB para el ${fechaPagoStr}. Elija una fecha con UFV oficial.`
    );
  }
  const ufvDiaDeposito = infoUfvPago.ufvDiaReporte;

  const metaConv = extraerMetadataAmortizacion(cuota.convenio?.observaciones);
  const ufvBase = metaExistente.ufvBase || metaConv?.ufvReporte || 2.5407;
  const totalCuotaExacta = metaExistente.totalCuotaExacta || Number(cuota.totalCuota);
  const cuotaUfv = metaExistente.cuotaUfv || (ufvBase > 0 ? redondear(totalCuotaExacta / ufvBase) : 0);
  const cuotaActualizadaBs = cuotaUfv > 0 ? redondear(cuotaUfv * ufvDiaDeposito) : Number(cuota.totalCuota);
  const diferenciaUfvBs = redondear(cuotaActualizadaBs - totalCuotaExacta);

  const montoPagadoVal =
    typeof payload === 'number'
      ? payload
      : (payload.montoPagado ?? cuotaActualizadaBs);
  const montoPagado = monto(montoPagadoVal, 'montoPagado');

  const matchCompObs = String(payload.observaciones || '').match(/Comp\.\s*N°:\s*(\d+)/);
  const nroComprobanteCuota = String(payload.nroComprobante || (matchCompObs ? matchCompObs[1] : '') || '').trim();
  if (!nroComprobanteCuota) {
    throw new ApiError(400, 'comprobante_requerido', 'Debe ingresar el N° de Boleta Bancaria de la cuota.');
  }
  const verifCompCuota = await verificarDisponibilidadComprobanteConvenio(
    nroComprobanteCuota,
    cuota.convenio?.empresaId || null
  );
  if (!verifCompCuota.disponible) {
    throw new ApiError(409, 'comprobante_duplicado', verifCompCuota.mensaje.replace(/^⚠\s*/, ''));
  }

  const nuevaMeta = {
    ...metaExistente,
    totalCuotaExacta,
    cuotaUfv,
    ufvBase,
    ufvDiaDeposito,
    cuotaActualizadaBs,
    diferenciaUfvBs,
    nroComprobante: nroComprobanteCuota,
    observacionesPago: payload.observaciones || 'Pago de cuota verificado (Ley 2434)',
  };

  const resultado = await prisma.$transaction(async (tx) => {
    await require('../gestion-planillas/comprobantes').reservar(tx, nroComprobanteCuota, `cuota:${cucId}`);
    const actualizada = await tx.cuotaConvenio.update({
      where: { id: cucId },
      data: {
        estado: 'PAGADA',
        fechaPago,
        montoPagado,
        observaciones: JSON.stringify(nuevaMeta),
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
          cuotasIncumplidas: 0,
        },
      });
      await tx.matrizControlAportes.updateMany({
        where: {
          empresaId: cuota.convenio.empresaId,
          estadoAporte: 'EN_CONVENIO',
        },
        data: {
          estadoAporte: 'VIGENTE',
          montoAdeudado: 0,
          observaciones: `Convenio ${cuota.convenio.numeroConvenio} cumplido en su totalidad`,
        },
      });
    }

    return actualizada;
  });

  return { ok: true, cuota: mapCuota(resultado) };
}

/**
 * Ejecuta la condición resolutoria del D.S. 25714 (2 cuotas consecutivas incumplidas o mora en aportes corrientes):
 * 1. Cambia el convenio a estado RESUELTO.
 * 2. Pasa los períodos en convenio de la Matriz a estado COACTIVO.
 * 3. Reactiva el Bloqueo Preventivo de Prestaciones Médicas (solo emergencias).
 * 4. Emite el Informe de Proceso Coactivo por el saldo insoluto restante.
 */
async function ejecutarResolucionConvenioTx(tx, convenio, motivoResolucion, usuarioId = null) {
  const empId = convenio.empresaId;
  const saldoRestante = Number(convenio.saldoInsoluto) || Number(convenio.montoTotal) || 0;

  const convResuelto = await tx.convenioPago.update({
    where: { id: convenio.id },
    data: {
      estado: 'RESUELTO',
      cuotasIncumplidas: Math.max(2, Number(convenio.cuotasIncumplidas) || 2),
      aportesCorreientesAlDia: false,
    },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });

  await tx.matrizControlAportes.updateMany({
    where: {
      empresaId: empId,
      estadoAporte: { in: ['EN_CONVENIO', 'EN_MORA'] },
    },
    data: {
      estadoAporte: 'COACTIVO',
      observaciones: `Convenio ${convenio.numeroConvenio} RESUELTO: ${motivoResolucion}`,
    },
  });

  // Reactivar bloqueo médico preventivo (solo emergencias)
  const bloqueoActivo = await tx.bloqueoMora.findFirst({
    where: { empresaId: empId, estado: 'ACTIVO' },
  });

  if (!bloqueoActivo) {
    await tx.bloqueoMora.create({
      data: {
        empresaId: empId,
        fechaInicio: new Date(),
        estado: 'ACTIVO',
        soloEmergencias: true,
        motivoBloqueo: `Resolución de Convenio ${convenio.numeroConvenio} (${motivoResolucion}) - D.S. 25714`,
        usuarioActivaId: usuarioId,
      },
    });
  }

  // Emitir Informe de Proceso Coactivo automático por el saldo insoluto
  const fechaInforme = new Date();
  const numeroInforme = await require('./correlativo-informe-coactivo').generarNumeroInformeCoactivo(tx, fechaInforme);
  const informe = await tx.informeCoactivo.create({
    data: {
      empresaId: empId,
      numeroInforme,
      fechaEmision: fechaInforme,
      montoCoactivo: saldoRestante,
      estadoProceso: 'EN_PROCESO',
      detallePeriodos: `Saldo insoluto por resolución del Convenio ${convenio.numeroConvenio}`,
      observaciones: `${motivoResolucion}. Pase automático a Asesoría Legal para ejecución coactiva (D.S. 25714).`,
      usuarioId,
    },
  });

  return { convenio: convResuelto, informeCoactivo: informe };
}

async function registrarIncumplimientoCuota(cuotaId, payload = {}, req = null) {
  const cucId = enteroPositivo(cuotaId, 'cuotaId');
  const cuota = await prisma.cuotaConvenio.findUnique({
    where: { id: cucId },
    include: { convenio: true },
  });

  if (!cuota || !cuota.convenio) {
    throw new ApiError(404, 'cuota_no_encontrada', 'La cuota o el convenio no existe');
  }
  if (cuota.estado === 'PAGADA') {
    throw new ApiError(400, 'cuota_ya_pagada', 'No se puede declarar incumplida una cuota ya pagada');
  }

  const usuarioId = req?.usuario?.id ?? null;
  const todasCuotas = await prisma.cuotaConvenio.findMany({
    where: { convenioId: cuota.convenioId },
    select: { id: true, estado: true },
  });
  const yaVencidas = todasCuotas.filter((c) => c.estado === 'VENCIDA' && c.id !== cucId).length;
  const nuevasIncumplidas = Math.max(yaVencidas + 1, (Number(cuota.convenio.cuotasIncumplidas) || 0) + (cuota.estado === 'VENCIDA' ? 0 : 1));
  const hoyUtc = new Date();
  const venceUtc = cuota.fechaVencimiento ? new Date(cuota.fechaVencimiento) : hoyUtc;
  const diasAtraso = Math.max(0, Math.round((hoyUtc.getTime() - venceUtc.getTime()) / 86400000));

  // Regla institucional: al acumular 2 meses / 2 cuotas vencidas, pasa DIRECTO a Coactivos.
  const seResuelve = nuevasIncumplidas >= 2 || diasAtraso >= 60;

  const resultado = await prisma.$transaction(async (tx) => {
    await tx.cuotaConvenio.update({
      where: { id: cucId },
      data: {
        estado: 'VENCIDA',
      },
    });

    if (seResuelve) {
      const motivo =
        payload.motivo ||
        `Incumplimiento de ${nuevasIncumplidas} cuota(s) / 2 meses adeudados (Cuota #${cuota.numeroCuota}) — Pase directo a Coactivos`;
      const res = await ejecutarResolucionConvenioTx(tx, { ...cuota.convenio, cuotasIncumplidas: nuevasIncumplidas }, motivo, usuarioId);
      return {
        convenio: res.convenio,
        resueltoAutomaticamente: true,
        informeCoactivo: res.informeCoactivo,
      };
    } else {
      const convActualizado = await tx.convenioPago.update({
        where: { id: cuota.convenioId },
        data: {
          cuotasIncumplidas: nuevasIncumplidas,
        },
        include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
      });
      return {
        convenio: convActualizado,
        resueltoAutomaticamente: false,
        informeCoactivo: null,
      };
    }
  });

  return {
    ok: true,
    resueltoAutomaticamente: resultado.resueltoAutomaticamente,
    convenio: mapConvenio(resultado.convenio),
    informeCoactivo: resultado.informeCoactivo ? mapInformeCoactivo(resultado.informeCoactivo) : null,
  };
}

async function ampliarCuotaConvenio(cuotaId, payload = {}, req = null) {
  const cucId = enteroPositivo(cuotaId, 'cuotaId');
  const diasSolicitados = Math.floor(Number(payload.diasAmpliacion));
  if (!Number.isFinite(diasSolicitados) || diasSolicitados < 1 || diasSolicitados > 10) {
    throw new ApiError(
      400,
      'ampliacion_max_10_dias',
      'La ampliación por atraso debe ser entre 1 y 10 días máximo.'
    );
  }

  const cuota = await prisma.cuotaConvenio.findUnique({
    where: { id: cucId },
    include: { convenio: true },
  });
  if (!cuota || !cuota.convenio) {
    throw new ApiError(404, 'cuota_no_encontrada', 'La cuota o el convenio no existe');
  }
  if (cuota.convenio.estado !== 'VIGENTE') {
    throw new ApiError(400, 'convenio_no_vigente', 'Solo se pueden ampliar cuotas de un convenio VIGENTE.');
  }
  if (cuota.estado === 'PAGADA') {
    throw new ApiError(400, 'cuota_ya_pagada', 'No se puede ampliar una cuota que ya fue pagada.');
  }
  const hoyIso = new Date().toISOString().slice(0, 10);
  const venceIso = new Date(cuota.fechaVencimiento).toISOString().slice(0, 10);
  if (cuota.estado === 'VENCIDA' || hoyIso > venceIso) {
    throw new ApiError(
      400,
      'ampliacion_antes_vencimiento',
      'La extensión de hasta 10 días debe solicitarse antes de la fecha de vencimiento de la cuota.'
    );
  }

  let metaExistente = {};
  if (cuota.observaciones && String(cuota.observaciones).startsWith('{')) {
    try {
      metaExistente = JSON.parse(cuota.observaciones);
    } catch (_) {}
  }

  const diasAcumulados = Number(metaExistente.ampliacionDiasTotal || 0);
  if (diasAcumulados + diasSolicitados > 10) {
    throw new ApiError(
      400,
      'ampliacion_tope_alcanzado',
      `Esta cuota ya tiene ${diasAcumulados} día(s) ampliados. El máximo permitido es 10 días en total.`
    );
  }

  const fechaOriginal =
    metaExistente.fechaVencimientoOriginal || new Date(cuota.fechaVencimiento).toISOString().slice(0, 10);
  const nuevaFecha = new Date(cuota.fechaVencimiento);
  nuevaFecha.setUTCDate(nuevaFecha.getUTCDate() + diasSolicitados);

  const nuevaMeta = {
    ...metaExistente,
    fechaVencimientoOriginal: fechaOriginal,
    ampliacionDiasTotal: diasAcumulados + diasSolicitados,
    ultimaAmpliacionDias: diasSolicitados,
    motivoAmpliacion: textoOpcional(payload.motivo) || 'Ampliación excepcional por atraso (máx. 10 días)',
    ampliadoEn: new Date().toISOString(),
  };

  await prisma.cuotaConvenio.update({
    where: { id: cucId },
    data: {
      fechaVencimiento: nuevaFecha,
      estado: 'PENDIENTE',
      observaciones: JSON.stringify(nuevaMeta),
    },
  });

  const convenioActualizado = await prisma.convenioPago.findUnique({
    where: { id: cuota.convenioId },
    include: {
      empresa: true,
      cuotas: { orderBy: { numeroCuota: 'asc' } },
    },
  });

  return {
    convenio: mapConvenio(convenioActualizado),
    diasAmpliados: diasSolicitados,
    nuevaFechaVencimiento: nuevaFecha.toISOString().slice(0, 10),
  };
}

async function obtenerSenalConvenioPortal(empresaId, fechaPagoParam = null) {
  const empId = enteroPositivo(empresaId, 'empresaId');
  const [convenioVigente, planillasEmpresa, empresaObj, accesoObj] = await Promise.all([
    prisma.convenioPago.findFirst({
      where: { empresaId: empId, estado: { in: ['VIGENTE', 'PAGADO', 'CUMPLIDO'] } },
      include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
      orderBy: { id: 'desc' },
    }),
    prisma.planillaSalarios.findMany({
      where: { empresaId: empId },
      include: { matrizControl: true },
      orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }, { id: 'desc' }],
    }),
    prisma.empresa.findUnique({ where: { id: empId } }).catch(() => null),
    prisma.accesoPortal.findUnique({ where: { empresaId: empId } }).catch(() => null),
  ]);

  const adeudadosEmpresa = await obtenerPeriodosAdeudadosEmpresa(empId);
  const mapaAdeudados = new Map();
  for (const p of planillasEmpresa) {
    const estMatriz = p.matrizControl?.estadoAporte;
    const esAdeudada =
      ['EN_MORA', 'NOTA_AVISO', 'NOTA_CARGO', 'COACTIVO', 'INFORME_COACTIVO', 'PENDIENTE', 'PRE_LIQUIDADA', 'SALDO_PENDIENTE'].includes(estMatriz) ||
      (p.estado !== 'APROBADA' && Number(p.totalAporte) > 0);
    if (!esAdeudada) continue;
    const clave = `${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`;
    mapaAdeudados.set(clave, {
      planillaId: p.id,
      periodoGestion: p.periodoGestion,
      periodoMes: p.periodoMes,
      periodoTexto: `${NOMBRES_MESES[p.periodoMes - 1] || `Mes ${p.periodoMes}`} ${p.periodoGestion}`,
      estado: estMatriz || p.estado,
      totalAporte: aNumero(p.totalAporte),
    });
  }
  for (const item of adeudadosEmpresa.periodos) {
    const clave = `${item.periodoGestion}-${String(item.periodoMes).padStart(2, '0')}`;
    if (!mapaAdeudados.has(clave)) {
      mapaAdeudados.set(clave, {
        planillaId: null,
        periodoGestion: item.periodoGestion,
        periodoMes: item.periodoMes,
        periodoTexto: item.periodoTexto,
        estado: item.estado,
        totalAporte: item.montoAdeudado || 0,
      });
    }
  }
  const mesesAdeudados = Array.from(mapaAdeudados.values()).sort(
    (a, b) => a.periodoGestion - b.periodoGestion || a.periodoMes - b.periodoMes
  );

  if (!convenioVigente) {
    return {
      tieneConvenioActivo: false,
      habilitarImpresionUltimaPlanilla: false,
      cuotasTotales: 0,
      cuotasPagadas: 0,
      todasCuotasPagadas: false,
      puedeGenerarCot: true,
      convenio: null,
      proximaCuota: null,
      ultimaPlanillaPresentada: null,
      mesesAdeudados,
    };
  }

  const cuotas = convenioVigente.cuotas || [];
  const cuotasTotales = cuotas.length;
  const cuotasPagadas = cuotas.filter(c => c.estado === 'PAGADA').length;
  const todasCuotasPagadas = cuotasTotales > 0 && cuotasPagadas === cuotasTotales;
  const puedeGenerarCot = todasCuotasPagadas;

  const siguienteCuotaRaw = cuotas.find(c => c.estado !== 'PAGADA') || null;
  let proximaCuota = null;
  if (siguienteCuotaRaw) {
    const fechaSolicitada = aIsoFecha(fechaPagoParam) || new Date().toISOString().slice(0, 10);
    let infoUfv = await obtenerUfvTablaAmortizacion(fechaSolicitada);
    if (!fechaPagoParam && infoUfv.ufvDisponible === false && infoUfv.ultimaFechaBcb) {
      infoUfv = await obtenerUfvTablaAmortizacion(infoUfv.ultimaFechaBcb);
    }
    let metaCu = {};
    if (siguienteCuotaRaw.observaciones && String(siguienteCuotaRaw.observaciones).startsWith('{')) {
      try {
        metaCu = JSON.parse(siguienteCuotaRaw.observaciones);
      } catch (_) {}
    }
    const metaConv = extraerMetadataAmortizacion(convenioVigente.observaciones);
    const ufvBase = Number(metaCu.ufvBase || metaConv?.ufvReporte || 0);
    const cuotaBaseBs = aNumero(siguienteCuotaRaw.totalCuota);
    const totalExacto = Number(metaCu.totalCuotaExacta || cuotaBaseBs);
    const cuotaUfv = Number(
      metaCu.cuotaUfv || (ufvBase > 0 ? redondear(totalExacto / ufvBase) : 0)
    );
    const ufvDisponible = infoUfv.ufvDisponible !== false && Number(infoUfv.ufvDiaReporte) > 0;
    const ufvDia = ufvDisponible ? Number(infoUfv.ufvDiaReporte) : 0;
    const montoActualizadoBs = ufvDisponible ? redondear(cuotaUfv * ufvDia) : 0;
    const diferenciaUfvBs = ufvDisponible ? redondear(montoActualizadoBs - cuotaBaseBs) : 0;

    proximaCuota = {
      id: siguienteCuotaRaw.id,
      numeroCuota: siguienteCuotaRaw.numeroCuota,
      fechaVencimiento: aIsoFecha(siguienteCuotaRaw.fechaVencimiento),
      cuotaBaseBs,
      cuotaUfv,
      ufvBase,
      fechaDeposito: infoUfv.fechaReporte,
      ufvDia,
      ufvDisponible,
      ultimaFechaBcb: infoUfv.ultimaFechaBcb || null,
      mensajeErrorUfv: ufvDisponible ? '' : (infoUfv.mensajeError || ''),
      montoActualizadoBs,
      diferenciaUfvBs,
      banco: 'Banco Unión S.A.',
      cuentaFiscal: '1-0000004928124',
      empresaNombre: empresaObj?.razonSocial || metaConv?.empresaNombre || '',
      nit: empresaObj?.nit || metaConv?.nit || '',
      numeroPatronal: accesoObj?.numeroPatronal || empresaObj?.numeroPatronal || metaConv?.numeroPatronal || '',
      representanteLegal: empresaObj?.representanteLegal || '',
    };
  }

  const ultimaPlanilla = planillasEmpresa[0] || null;
  const periodoMes = ultimaPlanilla?.periodoMes || null;
  const periodoGestion = ultimaPlanilla?.periodoGestion || null;
  const nombreMes = periodoMes ? (NOMBRES_MESES[periodoMes - 1] || `Mes ${periodoMes}`) : '';

  return {
    tieneConvenioActivo: true,
    habilitarImpresionUltimaPlanilla: true,
    cuotasTotales,
    cuotasPagadas,
    todasCuotasPagadas,
    puedeGenerarCot,
    convenio: {
      id: convenioVigente.id,
      numeroConvenio: convenioVigente.numeroConvenio,
      fechaSuscripcion: convenioVigente.fechaSuscripcion,
      estado: convenioVigente.estado,
    },
    proximaCuota,
    ultimaPlanillaPresentada: ultimaPlanilla
      ? {
          id: ultimaPlanilla.id,
          periodoGestion,
          periodoMes,
          periodoTexto: `${nombreMes} ${periodoGestion}`,
          fechaPresentacion: ultimaPlanilla.fechaPresentacion || ultimaPlanilla.creadoEn,
          estado: ultimaPlanilla.estado,
          totalAporte: aNumero(ultimaPlanilla.totalAporte),
        }
      : null,
    mesesAdeudados,
  };
}

async function resolverConvenioPorIncumplimiento(convenioId, payload = {}, req = null) {
  const cvpId = enteroPositivo(convenioId, 'convenioId');
  const convenio = await prisma.convenioPago.findUnique({
    where: { id: cvpId },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });

  if (!convenio) {
    throw new ApiError(404, 'convenio_no_encontrado', 'El convenio de pago no existe');
  }

  const usuarioId = req?.usuario?.id ?? null;
  const motivo =
    textoOpcional(payload.motivo) ||
    'Incumplimiento de condición resolutoria (2 cuotas vencidas o mora en aportes corrientes - D.S. 25714)';

  const resultado = await prisma.$transaction(async (tx) => {
    await tx.cuotaConvenio.updateMany({
      where: {
        convenioId: cvpId,
        estado: 'PENDIENTE',
      },
      data: {
        estado: 'VENCIDA',
      },
    });
    return await ejecutarResolucionConvenioTx(tx, convenio, motivo, usuarioId);
  });

  return {
    ok: true,
    convenio: mapConvenio(resultado.convenio),
    informeCoactivo: mapInformeCoactivo(resultado.informeCoactivo),
  };
}

/**
 * Genera el archivo Excel (.xlsx) oficial de la "TABLA DE AMORTIZACIONES (de conformidad a D.S. 25714 de 23/marzo/2000)"
 * con las fórmulas exactas de Excel de la CSCyRA y una segunda pestaña 'VARIABLE' con el histórico UFV/Tasa.
 */
async function generarExcelTablaAmortizacion(datos = {}) {
  const empresaNombre = datos.empresaNombre || 'BOLIVIAN TRAFFIC SOLUTIONS S.R.L.';
  const nit = String(datos.nit || '304996020');
  const numeroPatronal = String(datos.numeroPatronal || '927-01555');
  const fechaReporteStr = aIsoFecha(datos.fechaReporte) || new Date().toISOString().slice(0, 10);
  const infoUfv = await obtenerUfvTablaAmortizacion(fechaReporteStr);
  const fechaAnteriorStr = aIsoFecha(datos.fechaAnteriorReporte) || infoUfv.fechaAnterior;
  const ufvReporte = Number(datos.ufvReporte) > 0 ? Number(Number(datos.ufvReporte).toFixed(5)) : infoUfv.ufvReporte;
  const tasaInteresAnual = Number(datos.tasaInteresAnual) > 0 ? Number(datos.tasaInteresAnual) : infoUfv.tasaInteresAnual;
  const numeroCuotas = Math.max(1, Math.min(60, Number(datos.numeroCuotas) || 8));

  const aportesDevengados = redondear(Number(datos.aportesDevengados ?? 60922.22));
  const actualizaciones = redondear(Number(datos.actualizaciones ?? 2423.51));
  const intereses = redondear(Number(datos.intereses ?? 8514.07));
  const multas = redondear(Number(datos.multas ?? 1484.89));
  const gastosJudiciales = redondear(Number(datos.gastosJudiciales ?? 1900.37));
  const subtotalDeuda = redondear(
    aportesDevengados + actualizaciones + intereses + multas + gastosJudiciales
  );

  const cuotaInicial = redondear(
    datos.cuotaInicial !== undefined ? Math.abs(Number(datos.cuotaInicial)) : subtotalDeuda * 0.3
  );
  const fechaDepositoInicial = datos.fechaDepositoInicial || fechaReporteStr;
  const importeTotal = redondear(Math.max(0, subtotalDeuda - cuotaInicial));

  const r = 0.01;
  const cuotaMensualExacta = (importeTotal * r) / (1 - Math.pow(1 + r, -numeroCuotas));
  const cuotaUfvMensual = ufvReporte > 0 ? redondear(cuotaMensualExacta / ufvReporte) : 0;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'INTEGRA 2.0 - CSCyRA';
  workbook.created = new Date();

  const ws = workbook.addWorksheet('TABLA DE AMORTIZACIONES', {
    pageSetup: {
      orientation: 'portrait',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 1,
      horizontalCentered: true,
    },
    views: [{ showGridLines: true }],
  });

  ws.columns = [
    { width: 3 },  // A
    { width: 10 }, // B: CUOTAS
    { width: 15 }, // C: FECHA DE PAGO
    { width: 16 }, // D: CAPITAL INICIAL
    { width: 14 }, // E: INTERES 0.01
    { width: 18 }, // F: CUOTA AMORTIZ. MENSUAL Bs.
    { width: 18 }, // G: TOTAL CUOTA MENSUAL Bs.
    { width: 18 }, // H: CUOTA AMORTIZ. MENSUAL UFVs
    { width: 18 }, // I: ACTUALIZACION / SUBTOTAL
    { width: 16 }, // J: DIFERENCIA UFV
  ];

  const borderThin = {
    top: { style: 'thin', color: { argb: 'FF334155' } },
    left: { style: 'thin', color: { argb: 'FF334155' } },
    bottom: { style: 'thin', color: { argb: 'FF334155' } },
    right: { style: 'thin', color: { argb: 'FF334155' } },
  };

  // Títulos
  ws.mergeCells('B2:H2');
  ws.getCell('B2').value = 'TABLA DE AMORTIZACIONES';
  ws.getCell('B2').font = { name: 'Arial', size: 12, bold: true, underline: true };
  ws.getCell('B2').alignment = { horizontal: 'center' };

  ws.mergeCells('B3:H3');
  ws.getCell('B3').value = '(de conformidad a D.S. 25714 de 23/marzo/2000)';
  ws.getCell('B3').font = { name: 'Arial', size: 10, bold: true };
  ws.getCell('B3').alignment = { horizontal: 'center' };

  ws.mergeCells('B4:H4');
  ws.getCell('B4').value = '(EXPRESADO EN BOLIVIANOS)';
  ws.getCell('B4').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('B4').alignment = { horizontal: 'center' };

  const formatearFechaCorta = (isoStr) => {
    if (!isoStr) return '';
    const partes = String(isoStr).slice(0, 10).split('-');
    return partes.length === 3 ? `${partes[2]}/${partes[1]}/${partes[0]}` : isoStr;
  };

  // Bloque de cabecera izquierda y derecha (Filas 5 a 13)
  ws.getCell('B5').value = 'Empresa:';
  ws.getCell('B5').font = { name: 'Arial', size: 9, bold: true };
  ws.mergeCells('D5:H5');
  ws.getCell('D5').value = empresaNombre;
  ws.getCell('D5').font = { name: 'Arial', size: 9, bold: true };

  ws.getCell('B6').value = 'Número de NIT:';
  ws.getCell('B6').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D6').value = nit;
  ws.getCell('D6').font = { name: 'Arial', size: 9 };
  ws.getCell('G6').value = 'Aportes Devengados:';
  ws.getCell('G6').font = { name: 'Arial', size: 9 };
  ws.getCell('H6').value = aportesDevengados;
  ws.getCell('H6').numFmt = '#,##0.00';

  ws.getCell('B7').value = 'Número patronal:';
  ws.getCell('B7').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D7').value = numeroPatronal;
  ws.getCell('D7').font = { name: 'Arial', size: 9 };
  ws.getCell('G7').value = 'Actualizaciones:';
  ws.getCell('G7').font = { name: 'Arial', size: 9 };
  ws.getCell('H7').value = actualizaciones;
  ws.getCell('H7').numFmt = '#,##0.00';

  ws.getCell('B8').value = 'Fecha de reporte';
  ws.getCell('B8').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D8').value = formatearFechaCorta(fechaReporteStr);
  ws.getCell('D8').font = { name: 'Arial', size: 9 };
  ws.getCell('G8').value = 'Intereses:';
  ws.getCell('G8').font = { name: 'Arial', size: 9 };
  ws.getCell('H8').value = intereses;
  ws.getCell('H8').numFmt = '#,##0.00';

  ws.getCell('B9').value = 'Fecha anterior a la fecha de reporte';
  ws.getCell('B9').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D9').value = formatearFechaCorta(fechaAnteriorStr);
  ws.getCell('D9').font = { name: 'Arial', size: 9 };

  ws.getCell('B10').value = 'UFV a la fecha de reporte:';
  ws.getCell('B10').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D10').value = ufvReporte;
  ws.getCell('D10').numFmt = '0.00000';
  ws.getCell('D10').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('G10').value = 'Multas:';
  ws.getCell('G10').font = { name: 'Arial', size: 9 };
  ws.getCell('H10').value = multas;
  ws.getCell('H10').numFmt = '#,##0.00';

  ws.getCell('B11').value = 'Tasa de interes:';
  ws.getCell('B11').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D11').value = tasaInteresAnual;
  ws.getCell('D11').numFmt = '0.00';
  ws.getCell('D11').font = { name: 'Arial', size: 9 };
  ws.getCell('G11').value = 'Gastos Judiciales.';
  ws.getCell('G11').font = { name: 'Arial', size: 9 };
  ws.getCell('H11').value = gastosJudiciales;
  ws.getCell('H11').numFmt = '#,##0.00';
  ws.getCell('I11').value = { formula: 'H6+H7+H8+H10+H11', result: subtotalDeuda };
  ws.getCell('I11').numFmt = '#,##0.00';
  ws.getCell('I11').font = { name: 'Arial', size: 9, italic: true };

  ws.getCell('B12').value = 'Número de cuotas:';
  ws.getCell('B12').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('D12').value = numeroCuotas;
  ws.getCell('D12').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('G12').value = `menos: Deposito 30% de fecha ${formatearFechaCorta(fechaDepositoInicial)}`;
  ws.getCell('G12').font = { name: 'Arial', size: 9 };
  ws.getCell('H12').value = -Math.abs(cuotaInicial);
  ws.getCell('H12').numFmt = '#,##0.00';
  ws.getCell('H12').border = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };

  ws.getCell('G13').value = 'IMPORTE TOTAL';
  ws.getCell('G13').font = { name: 'Arial', size: 9, bold: true };
  ws.getCell('H13').value = { formula: 'ROUND(SUM(H6:H12),2)', result: importeTotal };
  ws.getCell('H13').numFmt = '#,##0.00';
  ws.getCell('H13').font = { name: 'Arial', size: 9, bold: true };

  // Cabecera de tabla (Filas 15 y 16)
  const headersTop = ['', 'CUOTAS', 'FECHA', 'CAPITAL', 'INTERES', 'CUOTA AMORTIZ.', 'TOTAL CUOTA', 'CUOTA AMORTIZ.'];
  const headersBot = ['', '', 'DE PAGO', 'INICIAL', 0.01, 'MENSUAL Bs.', 'MENSUAL Bs.', 'MENSUAL UFVs'];

  for (let c = 2; c <= 8; c++) {
    const cTop = ws.getCell(15, c);
    const cBot = ws.getCell(16, c);
    cTop.value = headersTop[c - 1];
    cBot.value = headersBot[c - 1];
    cTop.font = { name: 'Arial', size: 8, bold: true };
    cBot.font = { name: 'Arial', size: 8, bold: true };
    cTop.alignment = { horizontal: 'center', vertical: 'middle' };
    cBot.alignment = { horizontal: 'center', vertical: 'middle' };
    cTop.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cBot.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
    cTop.border = { top: borderThin.top, left: borderThin.left, right: borderThin.right };
    cBot.border = { bottom: borderThin.bottom, left: borderThin.left, right: borderThin.right };
    if (c === 5) cBot.numFmt = '0.00';
  }

  // Filas de cuotas
  const startRow = 17;
  let saldoActual = importeTotal;
  let sumInteres = 0;
  let sumCapital = 0;
  let sumTotal = 0;
  let sumUfv = 0;
  const cuotasEntrada = Array.isArray(datos.cuotas) ? datos.cuotas : [];
  const fechaBase = new Date(`${fechaReporteStr}T12:00:00Z`);

  for (let i = 1; i <= numeroCuotas; i++) {
    const rowIdx = startRow + i - 1;
    const cExist = cuotasEntrada[i - 1];
    let fPagoStr;
    if (cExist?.fechaVencimiento || cExist?.fechaPagoProgramada) {
      fPagoStr = formatearFechaCorta(cExist.fechaVencimiento || cExist.fechaPagoProgramada);
    } else {
      const dVenc = new Date(fechaBase);
      dVenc.setUTCMonth(dVenc.getUTCMonth() + i);
      fPagoStr = formatearFechaCorta(dVenc.toISOString().slice(0, 10));
    }

    const interes = redondear(saldoActual * r);
    const capital = redondear(cuotaMensualExacta - interes);

    sumInteres = redondear(sumInteres + interes);
    sumCapital = redondear(sumCapital + capital);
    sumTotal += cuotaMensualExacta;
    sumUfv = redondear(sumUfv + cuotaUfvMensual);

    ws.getCell(rowIdx, 2).value = i === 1 ? 1 : { formula: `B${rowIdx - 1}+1`, result: i };
    ws.getCell(rowIdx, 2).alignment = { horizontal: 'center' };

    ws.getCell(rowIdx, 3).value = fPagoStr;
    ws.getCell(rowIdx, 3).alignment = { horizontal: 'center' };

    ws.getCell(rowIdx, 4).value =
      i === 1
        ? { formula: 'H13', result: saldoActual }
        : { formula: `D${rowIdx - 1}-F${rowIdx - 1}`, result: saldoActual };
    ws.getCell(rowIdx, 4).numFmt = '#,##0.00';

    ws.getCell(rowIdx, 5).value = { formula: `ROUND((D${rowIdx}*1%),2)`, result: interes };
    ws.getCell(rowIdx, 5).numFmt = '#,##0.00';

    ws.getCell(rowIdx, 6).value = { formula: `ROUND((G${rowIdx}-E${rowIdx}),2)`, result: capital };
    ws.getCell(rowIdx, 6).numFmt = '#,##0.00';

    ws.getCell(rowIdx, 7).value = {
      formula: '($H$13*0.01)/(1-(1+0.01)^-$D$12)',
      result: redondear(cuotaMensualExacta),
    };
    ws.getCell(rowIdx, 7).numFmt = '#,##0.00';

    ws.getCell(rowIdx, 8).value =
      i === 1
        ? { formula: `ROUND((G${rowIdx}/D10),2)`, result: cuotaUfvMensual }
        : { formula: `H${rowIdx - 1}`, result: cuotaUfvMensual };
    ws.getCell(rowIdx, 8).numFmt = '#,##0.00';

    for (let c = 2; c <= 8; c++) {
      ws.getCell(rowIdx, c).font = { name: 'Arial', size: 9 };
      ws.getCell(rowIdx, c).border = borderThin;
    }

    saldoActual = Math.max(0, redondear(saldoActual - capital));
  }

  // Fila TOTALES
  const endRow = startRow + numeroCuotas - 1;
  const totalRow = endRow + 1;
  ws.mergeCells(`B${totalRow}:D${totalRow}`);
  ws.getCell(totalRow, 2).value = 'T O T A L E S';
  ws.getCell(totalRow, 2).alignment = { horizontal: 'center' };

  ws.getCell(totalRow, 5).value = { formula: `SUM(E${startRow}:E${endRow})`, result: sumInteres };
  ws.getCell(totalRow, 6).value = { formula: `SUM(F${startRow}:F${endRow})`, result: sumCapital };
  ws.getCell(totalRow, 7).value = { formula: `SUM(G${startRow}:G${endRow})`, result: redondear(sumTotal) };
  ws.getCell(totalRow, 8).value = { formula: `SUM(H${startRow}:H${endRow})`, result: sumUfv };

  for (let c = 2; c <= 8; c++) {
    const cell = ws.getCell(totalRow, c);
    cell.font = { name: 'Arial', size: 9, bold: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF000000' } },
      bottom: { style: 'double', color: { argb: 'FF000000' } },
      left: borderThin.left,
      right: borderThin.right,
    };
    if (c >= 5) cell.numFmt = '#,##0.00';
  }

  // Notas al pie legales (Ley 2434 / Nota de Cargo / Informe Técnico)
  const noteRow1 = totalRow + 2;
  ws.getCell(noteRow1, 2).value = 'Nota:';
  ws.getCell(noteRow1, 2).font = { name: 'Arial', size: 8, bold: true };
  ws.mergeCells(`C${noteRow1}:H${noteRow1}`);
  ws.getCell(noteRow1, 3).value =
    '*Los importes correspondientes a las cuotas mensuales, al momento de pago deberán ser actualizadas a la variación de la UFV del día del depósito. (Ley 2434 de 21/12/2002)';
  ws.getCell(noteRow1, 3).font = { name: 'Arial', size: 8 };

  const noteRow2 = noteRow1 + 1;
  ws.mergeCells(`C${noteRow2}:H${noteRow2}`);
  const notaCargoTxt = datos.notaCargoNumero ? `  Nota de Cargo Nº ${datos.notaCargoNumero}` : '';
  ws.getCell(noteRow2, 3).value = `*${
    datos.notaPeriodoDeuda ||
    'La presente Tabla de Amortización corresponde a Aportes Devengados según liquidación practicada.'
  }${notaCargoTxt}`;
  ws.getCell(noteRow2, 3).font = { name: 'Arial', size: 8 };

  const dateRow = noteRow2 + 2;
  ws.mergeCells(`E${dateRow}:H${dateRow}`);
  ws.getCell(dateRow, 5).value = datos.lugarFechaPie || `La Paz, ${formatearFechaCorta(fechaReporteStr)}`;
  ws.getCell(dateRow, 5).font = { name: 'Arial', size: 9, bold: true };
  ws.getCell(dateRow, 5).alignment = { horizontal: 'right' };

  if (datos.citeInformeTecnico || datos.hojaRuta) {
    const citeRow = dateRow + 1;
    ws.mergeCells(`B${citeRow}:H${citeRow}`);
    ws.getCell(citeRow, 2).value = `Liquidación al ${formatearFechaCorta(
      fechaReporteStr
    )} para adjuntar al INFORME TECNICO CONVENIO DE PAGOS emitido mediante cite ${
      datos.citeInformeTecnico || 'NO/CSC/DGE/DNAF/DS/IT/16/2025'
    }${datos.hojaRuta ? ' - HOJA DE RUTA: ' + datos.hojaRuta : ''}`;
    ws.getCell(citeRow, 2).font = { name: 'Arial', size: 8, italic: true };
  }

  return await workbook.xlsx.writeBuffer();
}

/**
 * Calcula y consolida el desglose real de deuda de una empresa en base de datos
 * (Aportes Devengados, Actualizaciones UFV, Intereses BCB, Multas y 3% Gastos Judiciales de Nota de Cargo)
 * para precargar la Tabla de Amortizaciones (D.S. 25714).
 */
async function obtenerDesgloseDeudaConvenioEmpresa(empresaIdParam, fechaReporteParam = null) {
  const empresaId = enteroPositivo(empresaIdParam, 'empresaId');
  const empresa = await validarEmpresa(empresaId);

  const notasCargo = await prisma.notaCargo.findMany({
    where: {
      empresaId,
      estado: { notIn: ['PAGADA', 'ANULADA'] },
    },
    orderBy: { id: 'desc' },
  });

  const ultimaNotaCargoPrevia = notasCargo[0] || null;
  const fechaPorDefecto = ultimaNotaCargoPrevia?.fechaEmision
    ? aIsoFecha(ultimaNotaCargoPrevia.fechaEmision)
    : new Date().toISOString().slice(0, 10);

  const fechaReporteStr = aIsoFecha(fechaReporteParam) || fechaPorDefecto;
  const infoUfv = await obtenerUfvTablaAmortizacion(fechaReporteStr);
  const ufvReporte = infoUfv.ufvReporte;
  const tasaAnual = infoUfv.tasaInteresAnual || 9.99;

  const acceso = await prisma.accesoPortal.findUnique({ where: { empresaId } }).catch(() => null);
  const afilConPatronal = !acceso?.numeroPatronal
    ? await prisma.afiliacion.findFirst({
        where: { empleadorId: empresaId, numeroPatronal: { not: null } },
        orderBy: { id: 'desc' },
      }).catch(() => null)
    : null;
  const numeroPatronal =
    acceso?.numeroPatronal ||
    empresa.numeroPatronal ||
    afilConPatronal?.numeroPatronal ||
    empresa.nroResolucionAsuss ||
    `927-0${String(empresa.id).padStart(4, '0')}`;

  // 1. Buscar planillas de salarios no aprobadas / con deuda o vinculadas a matriz en mora
  const [planillas, matrizEnMora, notasAviso, informesCoactivosActivos] = await Promise.all([
    prisma.planillaSalarios.findMany({
      where: { empresaId },
      include: {
        liquidaciones: { orderBy: { id: 'desc' }, take: 1 },
        sancion: true,
        matrizControl: true,
        _count: { select: { detalles: true } },
      },
      orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
    }),
    prisma.matrizControlAportes.findMany({
      where: {
        empresaId,
        estadoAporte: { in: ['EN_MORA', 'PENDIENTE', 'COACTIVO'] },
      },
      orderBy: [{ periodoGestion: 'asc' }, { periodoMes: 'asc' }],
    }),
    prisma.notaAviso.findMany({
      where: {
        empresaId,
        estado: { notIn: ['REGULARIZADA', 'ANULADA'] },
      },
      include: { liquidacionMora: { select: { planillaSalariosId: true } } },
      orderBy: { id: 'desc' },
    }),
    prisma.informeCoactivo.findMany({
      where: {
        empresaId,
        estadoProceso: { not: 'ARCHIVADO' },
      },
      orderBy: { id: 'desc' },
    }),
  ]);

  const { indexarDocumentos, clave: clavePeriodoMora } = require('./mora-periodos');
  const planillaPorId = new Map(
    planillas.map((p) => [p.id, clavePeriodoMora(p.periodoGestion, p.periodoMes)])
  );
  const fechaHoyIso = new Date().toISOString().slice(0, 10);
  const fechaDocsMora = fechaReporteStr > fechaHoyIso ? fechaReporteStr : fechaHoyIso;
  const docsMora = indexarDocumentos(
    { notasAviso, notasCargo, informesCoactivos: informesCoactivosActivos },
    fechaDocsMora,
    planillaPorId
  );

  const matrizPorClave = new Map(
    matrizEnMora.map((m) => [clavePeriodoMora(m.periodoGestion, m.periodoMes), m])
  );

  // Planillas declaradas oficialmente (ordenadas cronológicamente) para tomar base por Tasación
  const planillasOficialesDeclaradas = planillas
    .filter((p) => {
      const est = String(p.estado || '').toUpperCase();
      return (
        ['PRESENTADA', 'EN_REVISION', 'APROBADA', 'OBSERVADA', 'PARCIAL'].includes(est) &&
        Number(p.totalAporte) > 0 &&
        (Number(p._count?.detalles || 0) > 0 || est === 'APROBADA')
      );
    })
    .sort((a, b) => {
      if (a.periodoGestion !== b.periodoGestion) return a.periodoGestion - b.periodoGestion;
      if (a.periodoMes !== b.periodoMes) return a.periodoMes - b.periodoMes;
      return a.id - b.id;
    });

  // Para Tasación (Informe Coactivo), tomar siempre la última planilla APROBADA previa.
  // Solo si la empresa no tuviera ninguna planilla APROBADA, usar la última oficial declarada previa.
  const planillasAprobadas = planillasOficialesDeclaradas.filter(
    (pl) => String(pl.estado || '').toUpperCase() === 'APROBADA'
  );
  const obtenerPlanillaReferenciaTasacion = (gestionObj, mesObj) => {
    const indiceObj = Number(gestionObj) * 12 + Number(mesObj);
    const aprobadasPrevias = planillasAprobadas.filter(
      (pl) => Number(pl.periodoGestion) * 12 + Number(pl.periodoMes) < indiceObj
    );
    if (aprobadasPrevias.length > 0) return aprobadasPrevias.at(-1);
    if (planillasAprobadas.length > 0) return planillasAprobadas.at(-1);
    const previas = planillasOficialesDeclaradas.filter(
      (pl) => Number(pl.periodoGestion) * 12 + Number(pl.periodoMes) < indiceObj
    );
    return previas.at(-1) || planillasOficialesDeclaradas.at(-1) || null;
  };

  const obtenerEstadoCoactivoPeriodo = (gestionObj, mesObj) => {
    const key = clavePeriodoMora(gestionObj, mesObj);
    const inf = docsMora.informes.get(key) || null;
    const mat = matrizPorClave.get(key) || null;
    const enInformeCoactivo = Boolean(inf) || String(mat?.estadoAporte || '').toUpperCase() === 'COACTIVO';
    return {
      enInformeCoactivo,
      informeCoactivoNumero: inf?.numeroInforme || informesCoactivosActivos[0]?.numeroInforme || '',
    };
  };

  // Seleccionar las planillas que están pendientes/en mora
  const idsPlanillasEnMora = new Set(
    matrizEnMora.map((m) => m.planillaSalariosId).filter(Boolean)
  );

  const planillasDeudoras = planillas.filter((p) => {
    if (idsPlanillasEnMora.has(p.id)) return true;
    if (p.matrizControl && ['EN_MORA', 'PENDIENTE', 'COACTIVO'].includes(p.matrizControl.estadoAporte)) {
      return true;
    }
    return p.estado !== 'APROBADA' && Number(p.totalAporte) > 0;
  });

  let aportesDevengados = 0;
  let actualizaciones = 0;
  let intereses = 0;
  let multas = 0;
  const etiquetasPeriodos = [];
  const detallePeriodos = [];

  const sectorEmpresa = String(empresa.sector || 'SERVICIOS').toUpperCase();
  const esMinera = sectorEmpresa.includes('MINER');
  const plazoDiasSector = esMinera ? 60 : 30;
  const calcularVencimientoPorSector = (gestion, mes) => {
    const mesesPlazo = esMinera ? 2 : 1;
    return new Date(Date.UTC(Number(gestion), Number(mes) + mesesPlazo, 0)).toISOString().slice(0, 10);
  };
  const estaPeriodoVencidoParaConvenio = (gestion, mes, estadoCoactivo) => {
    if (estadoCoactivo?.enInformeCoactivo) return true;
    const fVenc = calcularVencimientoPorSector(gestion, mes);
    const fechaHoy = new Date().toISOString().slice(0, 10);
    // Regla estricta de 30 días: si el vencimiento es hoy o posterior (0 días de mora), está en plazo y NO entra como deuda.
    return fechaHoy > fVenc;
  };

  const periodosCubiertosPorPlanilla = new Set();

  if (planillasDeudoras.length > 0) {
    for (const p of planillasDeudoras) {
      const cap = Number(p.totalAporte) || 0;
      if (cap <= 0) continue;

      const estadoCoactivo = obtenerEstadoCoactivoPeriodo(p.periodoGestion, p.periodoMes);
      // Regla de mora: solo entran a Plan de Pagos los períodos ya vencidos (diasMora > 0) o en Informe Coactivo.
      // Los períodos vigentes dentro de plazo (ej. mes actual o siguiente aún no vencido) se declaran y pagan normalmente.
      if (!estaPeriodoVencidoParaConvenio(p.periodoGestion, p.periodoMes, estadoCoactivo)) {
        periodosCubiertosPorPlanilla.add(`${p.periodoGestion}-${p.periodoMes}`);
        continue;
      }

      periodosCubiertosPorPlanilla.add(`${p.periodoGestion}-${p.periodoMes}`);
      const nombreMes = (NOMBRES_MESES[p.periodoMes - 1] || `Mes ${p.periodoMes}`).toLowerCase();
      const etiqueta = `${nombreMes} ${p.periodoGestion}`;
      etiquetasPeriodos.push(etiqueta);
      const estadoUpper = String(p.estado || '').toUpperCase();
      const cantidadDetalles = Number(p._count?.detalles || 0);
      const realmenteSubida =
        ['PRESENTADA', 'EN_REVISION', 'APROBADA', 'OBSERVADA', 'PARCIAL'].includes(estadoUpper) &&
        cantidadDetalles > 0;

      // Regla 1: Si el período ya tiene Informe Coactivo, se calcula por Tasación con la última planilla oficial previa
      const refTasacion = estadoCoactivo.enInformeCoactivo
        ? obtenerPlanillaReferenciaTasacion(p.periodoGestion, p.periodoMes)
        : null;
      const calculadoPorTasacion = Boolean(estadoCoactivo.enInformeCoactivo);

      const fVenc = calcularVencimientoPorSector(p.periodoGestion, p.periodoMes);
      const liq = p.liquidaciones?.[0];
      const sancionMulta = p.sancion && p.sancion.estado !== 'PAGADA' ? Number(p.sancion.montoMulta) || 0 : 0;

      const orig = calculadoPorTasacion && refTasacion
        ? Number(refTasacion.totalAporte) || cap
        : (liq ? (Number(liq.montoOriginal) || cap) : cap);
      const dRep = new Date(`${fechaReporteStr}T12:00:00Z`);
      const dVenc = new Date(`${fVenc}T12:00:00Z`);
      const diasMora = Math.max(0, Math.round((dRep.getTime() - dVenc.getTime()) / 86400000));

      let difUfv = 0;
      let intMora = 0;
      let mulInteres = 0;
      let multaNoPresentacion1Pct = 0;

      if (diasMora > 0 && ufvReporte > 0) {
        const infoUfvVenc = await obtenerUfvTablaAmortizacion(fVenc);
        const ufvVenc = infoUfvVenc.ufvDiaReporte || infoUfvVenc.ufvReporte || 0;
        const factorUfv = ufvVenc > 0 && ufvReporte > ufvVenc ? ufvReporte / ufvVenc : 1;
        const montoAct = redondear(orig * factorUfv);
        difUfv = Math.max(0, redondear(montoAct - orig));
        intMora = redondear(montoAct * ((tasaAnual / 100) / 360) * diasMora);
        mulInteres = redondear(intMora * 0.1);
        if (calculadoPorTasacion && !realmenteSubida && sancionMulta <= 0) {
          multaNoPresentacion1Pct = redondear(montoAct * 0.01);
        }
      }

      const mulTotal = redondear(mulInteres + sancionMulta + multaNoPresentacion1Pct);
      aportesDevengados = redondear(aportesDevengados + orig);
      actualizaciones = redondear(actualizaciones + difUfv);
      intereses = redondear(intereses + intMora);
      multas = redondear(multas + mulTotal);

      const refMesTxt = refTasacion
        ? `${(NOMBRES_MESES[refTasacion.periodoMes - 1] || `Mes ${refTasacion.periodoMes}`).toLowerCase()} ${refTasacion.periodoGestion}`
        : '';

      detallePeriodos.push({
        periodo: etiqueta,
        fechaVencimiento: fVenc,
        diasMora,
        aporteDevengado: orig,
        actualizacionUfv: difUfv,
        interes: intMora,
        multa: mulTotal,
        subtotal: redondear(orig + difUfv + intMora + mulTotal),
        planillaPresentada: realmenteSubida,
        planillaId: realmenteSubida ? p.id : null,
        codigoTramite: realmenteSubida ? (p.codigoTramite || '') : '',
        numeroEmpleados: realmenteSubida ? (cantidadDetalles || Number(p.numeroEmpleados) || 0) : 0,
        estadoPlanilla: realmenteSubida ? (p.estado || 'PRESENTADA') : 'NO_SUBIDA',
        fechaPresentacion: realmenteSubida ? (p.fechaPresentacion || p.presentadaEn || null) : null,
        enInformeCoactivo: estadoCoactivo.enInformeCoactivo,
        informeCoactivoNumero: estadoCoactivo.informeCoactivoNumero,
        tipoCalculo: calculadoPorTasacion ? 'TASACION' : 'PLANILLA_DECLARADA',
        calculadoPorTasacion,
        habilitadoRegularizacion: !estadoCoactivo.enInformeCoactivo,
        estadoRegularizacion: calculadoPorTasacion
          ? 'TASACION_INFORME_COACTIVO'
          : (realmenteSubida ? 'PLANILLA_REGULARIZADA' : 'PENDIENTE_REGULARIZACION'),
        planillaReferenciaTasacion: refTasacion
          ? {
              periodo: refMesTxt,
              periodoTexto: refMesTxt,
              totalAporte: Number(refTasacion.totalAporte) || orig,
              codigoTramite: refTasacion.codigoTramite || '',
            }
          : null,
      });
    }
  }

  const matrizSinPlanilla = matrizEnMora.filter(
    (m) => !m.planillaSalariosId && !periodosCubiertosPorPlanilla.has(`${m.periodoGestion}-${m.periodoMes}`)
  );

  if (matrizSinPlanilla.length > 0) {
    // Filas en MatrizControlAportes sin planilla subida: aplicar Tasación si tiene Informe Coactivo, o habilitar regularización
    for (const m of matrizSinPlanilla) {
      const estadoCoactivo = obtenerEstadoCoactivoPeriodo(m.periodoGestion, m.periodoMes);
      // Excluir períodos aún dentro de plazo (no vencidos) que no tienen Informe Coactivo
      if (!estaPeriodoVencidoParaConvenio(m.periodoGestion, m.periodoMes, estadoCoactivo)) continue;
      const calculadoPorTasacion = Boolean(estadoCoactivo.enInformeCoactivo);
      const refTasacion = calculadoPorTasacion
        ? obtenerPlanillaReferenciaTasacion(m.periodoGestion, m.periodoMes)
        : null;
      const cap = calculadoPorTasacion && refTasacion
        ? (Number(refTasacion.totalAporte) || Number(m.montoAdeudado) || 0)
        : (Number(m.montoAdeudado) || 0);
      if (cap <= 0) continue;
      const nombreMes = (NOMBRES_MESES[m.periodoMes - 1] || `Mes ${m.periodoMes}`).toLowerCase();
      const etiqueta = `${nombreMes} ${m.periodoGestion}`;
      etiquetasPeriodos.push(etiqueta);

      const fVenc = calcularVencimientoPorSector(m.periodoGestion, m.periodoMes);
      const dRep = new Date(`${fechaReporteStr}T12:00:00Z`);
      const dVenc = new Date(`${fVenc}T12:00:00Z`);
      const diasMora = Math.max(0, Math.round((dRep.getTime() - dVenc.getTime()) / 86400000));

      let difUfv = 0;
      let intMora = 0;
      let mulInteres = 0;
      let multaNoPresentacion1Pct = 0;

      if (diasMora > 0 && ufvReporte > 0) {
        const infoUfvVenc = await obtenerUfvTablaAmortizacion(fVenc);
        const ufvVenc = infoUfvVenc.ufvDiaReporte || infoUfvVenc.ufvReporte || 0;
        const factorUfv = ufvVenc > 0 && ufvReporte > ufvVenc ? ufvReporte / ufvVenc : 1;
        const montoAct = redondear(cap * factorUfv);
        difUfv = Math.max(0, redondear(montoAct - cap));
        intMora = redondear(montoAct * ((tasaAnual / 100) / 360) * diasMora);
        mulInteres = redondear(intMora * 0.1);
        if (calculadoPorTasacion) {
          multaNoPresentacion1Pct = redondear(montoAct * 0.01);
        }
      }

      const mulTotal = redondear(mulInteres + multaNoPresentacion1Pct);
      aportesDevengados = redondear(aportesDevengados + cap);
      actualizaciones = redondear(actualizaciones + difUfv);
      intereses = redondear(intereses + intMora);
      multas = redondear(multas + mulTotal);

      const refMesTxt = refTasacion
        ? `${(NOMBRES_MESES[refTasacion.periodoMes - 1] || `Mes ${refTasacion.periodoMes}`).toLowerCase()} ${refTasacion.periodoGestion}`
        : '';

      detallePeriodos.push({
        periodo: etiqueta,
        fechaVencimiento: fVenc,
        diasMora,
        aporteDevengado: cap,
        actualizacionUfv: difUfv,
        interes: intMora,
        multa: mulTotal,
        subtotal: redondear(cap + difUfv + intMora + mulTotal),
        planillaPresentada: false,
        planillaId: null,
        codigoTramite: '',
        numeroEmpleados: 0,
        estadoPlanilla: calculadoPorTasacion ? 'TASACION_COACTIVA' : 'PENDIENTE_EMPLEADOR',
        fechaPresentacion: null,
        enInformeCoactivo: estadoCoactivo.enInformeCoactivo,
        informeCoactivoNumero: estadoCoactivo.informeCoactivoNumero,
        tipoCalculo: calculadoPorTasacion ? 'TASACION' : 'PLANILLA_DECLARADA',
        calculadoPorTasacion,
        habilitadoRegularizacion: !estadoCoactivo.enInformeCoactivo,
        estadoRegularizacion: calculadoPorTasacion
          ? 'TASACION_INFORME_COACTIVO'
          : 'PENDIENTE_REGULARIZACION',
        planillaReferenciaTasacion: refTasacion
          ? {
              periodo: refMesTxt,
              periodoTexto: refMesTxt,
              totalAporte: Number(refTasacion.totalAporte) || cap,
              codigoTramite: refTasacion.codigoTramite || '',
            }
          : null,
      });
    }
  }

  const ultimaNotaCargo = notasCargo[0] || null;
  const ultimaNotaAviso = notasAviso[0] || null;
  const [convenioVigenteActivo, informeJudicialActivo] = await Promise.all([
    prisma.convenioPago.findFirst({
      where: {
        empresaId,
        estado: 'VIGENTE',
      },
      orderBy: { id: 'desc' },
    }),
    prisma.informeCoactivo.findFirst({
      where: {
        empresaId,
        estadoProceso: { not: 'ARCHIVADO' },
      },
      orderBy: { id: 'desc' },
    }),
  ]);

  // Si no tenía planillas en mora pero sí tiene una Nota de Cargo activa, desglosar desde la Nota de Cargo
  if (aportesDevengados <= 0 && ultimaNotaCargo) {
    const baseNc = Number(ultimaNotaCargo.montoBase) || 0;
    aportesDevengados = redondear(baseNc * 0.82);
    actualizaciones = redondear(baseNc * 0.04);
    intereses = redondear(baseNc * 0.11);
    multas = redondear(baseNc - (aportesDevengados + actualizaciones + intereses));
  }

  // Gastos Judiciales (3% solo cuando existe Nota de Cargo o Proceso/Informe Coactivo;
  // si solo cuenta con Nota de Aviso o mora administrativa previa, corresponde Bs 0,00)
  const tieneProcesoCoactivo =
    Boolean(informeJudicialActivo) ||
    matrizEnMora.some((m) => String(m.estadoAporte || '').toUpperCase() === 'COACTIVO');
  const correspondeGastoJudicial = Boolean(ultimaNotaCargo) || tieneProcesoCoactivo;

  let gastosJudiciales = 0;
  if (ultimaNotaCargo && Number(ultimaNotaCargo.recargo3Pct) > 0) {
    gastosJudiciales = redondear(Number(ultimaNotaCargo.recargo3Pct));
  } else if (correspondeGastoJudicial && aportesDevengados > 0) {
    gastosJudiciales = redondear((aportesDevengados + actualizaciones) * 0.03);
  }

  const subtotalDeuda = redondear(
    aportesDevengados + actualizaciones + intereses + multas + gastosJudiciales
  );
  const cuotaInicial30 = redondear(subtotalDeuda * 0.3);
  const importeTotalFinanciar = redondear(Math.max(0, subtotalDeuda - cuotaInicial30));

  let textoPeriodos = 'La presente Tabla de Amortización corresponde a Aportes Devengados según liquidación practicada en base de datos.';
  if (etiquetasPeriodos.length === 1) {
    textoPeriodos = `La presente Tabla de Amortización corresponde a Aportes Devengados del período ${etiquetasPeriodos[0]}.`;
  } else if (etiquetasPeriodos.length > 1) {
    textoPeriodos = `La presente Tabla de Amortización corresponde a Aportes Devengados de ${etiquetasPeriodos[0]} a ${etiquetasPeriodos[etiquetasPeriodos.length - 1]} (${etiquetasPeriodos.length} períodos liquidados).`;
  }

  const ultimaPlanilla = [...planillas].sort((a, b) => {
    if (b.periodoGestion !== a.periodoGestion) return b.periodoGestion - a.periodoGestion;
    if (b.periodoMes !== a.periodoMes) return b.periodoMes - a.periodoMes;
    return b.id - a.id;
  })[0] || null;

  const ultimaPlanillaPresentada = ultimaPlanilla
    ? {
        id: ultimaPlanilla.id,
        periodoGestion: ultimaPlanilla.periodoGestion,
        periodoMes: ultimaPlanilla.periodoMes,
        periodoTexto: `${NOMBRES_MESES[ultimaPlanilla.periodoMes - 1] || `Mes ${ultimaPlanilla.periodoMes}`} ${ultimaPlanilla.periodoGestion}`,
        fechaPresentacion: ultimaPlanilla.fechaPresentacion || ultimaPlanilla.creadoEn,
        estado: ultimaPlanilla.estado,
        totalAporte: aNumero(ultimaPlanilla.totalAporte),
      }
    : null;

  return {
    empresaId,
    empresaNombre: empresa.razonSocial,
    nit: empresa.nit,
    numeroPatronal,
    sectorEmpresa,
    plazoDiasSector,
    tieneDeudaEnBd: subtotalDeuda > 0,
    periodosEnMoraCount: etiquetasPeriodos.length,
    periodosEnMoraLista: etiquetasPeriodos,
    detallePeriodos,
    fechaReporte: infoUfv.fechaReporte,
    fechaAnteriorReporte: infoUfv.fechaAnterior,
    ufvReporte,
    tasaInteresAnual: tasaAnual,
    aportesDevengados,
    actualizaciones,
    intereses,
    multas,
    gastosJudiciales,
    subtotalDeuda,
    cuotaInicial30,
    importeTotalFinanciar,
    notaCargoActiva: ultimaNotaCargo ? mapNotaCargo(ultimaNotaCargo) : null,
    notaAvisoActiva: ultimaNotaAviso ? mapNotaAviso(ultimaNotaAviso) : null,
    convenioVigenteActivo: convenioVigenteActivo
      ? {
          id: convenioVigenteActivo.id,
          numeroConvenio: convenioVigenteActivo.numeroConvenio,
          fechaSuscripcion: convenioVigenteActivo.fechaSuscripcion,
          saldoInsoluto: aNumero(convenioVigenteActivo.saldoInsoluto),
        }
      : null,
    enProcesoJudicial: Boolean(informeJudicialActivo),
    informeCoactivoActivo: informeJudicialActivo ? mapInformeCoactivo(informeJudicialActivo) : null,
    representanteLegal: empresa.representanteLegal || '',
    ultimaPlanillaPresentada,
    notaCargoNumero: ultimaNotaCargo ? ultimaNotaCargo.numeroNota : '',
    notaPeriodoDeuda: textoPeriodos,
  };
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


async function crearDocumentoCobranza(datos, req, tipo) {
  const empresaId = enteroPositivo(datos.empresaId, 'empresaId');
  const { clave, periodosDocumento } = require('./mora-periodos');
  const notaAvisoId = datos.notaAvisoId ? enteroPositivo(datos.notaAvisoId, 'notaAvisoId') : null;
  const notaCargoId = datos.notaCargoId ? enteroPositivo(datos.notaCargoId, 'notaCargoId') : null;
  let periodo = datos.periodo;
  if (!periodo) {
    const aviso = notaAvisoId ? await prisma.notaAviso.findFirst({ where: { id: notaAvisoId, empresaId } }) : null;
    const cargo = notaCargoId ? await prisma.notaCargo.findFirst({ where: { id: notaCargoId, empresaId }, include: { notaAviso: true } }) : null;
    const liquidacionId = datos.liquidacionMoraId || cargo?.liquidacionMoraId || aviso?.liquidacionMoraId || cargo?.notaAviso?.liquidacionMoraId;
    const liquidacion = liquidacionId ? await prisma.liquidacionMora.findFirst({
      where: { id: enteroPositivo(liquidacionId, 'liquidacionMoraId'), planillaSalarios: { empresaId } }, include: { planillaSalarios: true },
    }) : null;
    const planilla = liquidacion?.planillaSalarios;
    const indicados = [...periodosDocumento(aviso || cargo?.notaAviso || datos, tipo === 'informe' && !cargo ? 'detallePeriodos' : 'periodosDeudores', new Map())];
    periodo = cargo?.periodoMora || (planilla ? clave(planilla.periodoGestion, planilla.periodoMes) : indicados.length === 1 ? indicados[0] : null);
  }
  if (!periodo) throw new ApiError(400, 'periodo_requerido', 'Indique un período individual para registrar el documento de cobranza.');
  const { documento } = await require('./detalle-mora.service').emitirDocumento(empresaId, periodo, tipo, req?.usuario?.id, {
    numero: textoOpcional(datos.numeroNota || datos.numeroInforme),
    observaciones: textoOpcional(datos.observaciones), notaAvisoId, notaCargoId,
    abogadoId: datos.abogadoId ? enteroPositivo(datos.abogadoId, 'abogadoId') : undefined,
  });
  return documento;
}

async function crearNotaAviso(datos, req = null) {
  return mapNotaAviso(await crearDocumentoCobranza(datos, req, 'aviso'));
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
  return mapNotaCargo(await crearDocumentoCobranza(datos, req, 'cargo'));
}

function directorioUploadsCoactiva() {
  const dir = path.join(__dirname, '../../../uploads/coactiva');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function extraerMetadataArchivoFirmado(observaciones) {
  const txt = String(observaciones || '');
  const marcador = '\nPDF_FIRMADO:';
  const idx = txt.indexOf(marcador);
  if (idx === -1) return null;
  try {
    return JSON.parse(txt.slice(idx + marcador.length).trim());
  } catch (_) {
    return null;
  }
}

function serializarObservacionConPdfFirmado(observaciones, metaPdf) {
  const limpio = String(observaciones || '').split('\nPDF_FIRMADO:')[0].trim();
  return `${limpio}\nPDF_FIRMADO:${JSON.stringify(metaPdf)}`;
}

async function subirPdfFirmadoNotaCargo(idParam, archivo) {
  const id = enteroPositivo(idParam, 'id');
  if (!archivo || !archivo.buffer) {
    throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar el archivo PDF firmado');
  }
  const nota = await prisma.notaCargo.findUnique({ where: { id } });
  if (!nota) {
    throw new ApiError(404, 'nota_cargo_no_encontrada', 'La Nota de Cargo no existe');
  }

  const dir = directorioUploadsCoactiva();
  const nombreOriginal = String(archivo.originalname || `Nota_Cargo_${nota.numeroNota}.pdf`).replace(/[^A-Za-z0-9._-]/g, '_');
  const nombreGuardado = `nota_cargo_${id}_${Date.now()}_${nombreOriginal}`;
  const rutaCompleta = path.join(dir, nombreGuardado);
  fs.writeFileSync(rutaCompleta, archivo.buffer);

  const metaPdf = {
    nombreOriginal,
    nombreGuardado,
    mime: archivo.mimetype || 'application/pdf',
    fechaSubida: new Date().toISOString(),
    tamanoBytes: archivo.buffer.length,
  };

  const actualizada = await prisma.notaCargo.update({
    where: { id },
    data: {
      estado: 'NOTIFICADA',
      observaciones: serializarObservacionConPdfFirmado(nota.observaciones, metaPdf),
    },
  });

  return mapNotaCargo(actualizada);
}

async function obtenerPdfFirmadoNotaCargo(idParam) {
  const id = enteroPositivo(idParam, 'id');
  const nota = await prisma.notaCargo.findUnique({ where: { id } });
  if (!nota) {
    throw new ApiError(404, 'nota_cargo_no_encontrada', 'La Nota de Cargo no existe');
  }
  const metaPdf = extraerMetadataArchivoFirmado(nota.observaciones);
  if (!metaPdf || !metaPdf.nombreGuardado) {
    throw new ApiError(404, 'pdf_no_subido', 'Esta Nota de Cargo aún no tiene un PDF firmado adjunto');
  }
  const ruta = path.join(directorioUploadsCoactiva(), metaPdf.nombreGuardado);
  if (!fs.existsSync(ruta)) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo PDF firmado no se encuentra en el servidor');
  }
  return {
    buffer: fs.readFileSync(ruta),
    nombreOriginal: metaPdf.nombreOriginal || `Nota_Cargo_${nota.numeroNota}_Firmada.pdf`,
    mime: metaPdf.mime || 'application/pdf',
  };
}

async function subirPdfFirmadoNotaAviso(idParam, archivo) {
  const id = enteroPositivo(idParam, 'id');
  if (!archivo || !archivo.buffer) {
    throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar el archivo PDF firmado de la Nota de Aviso');
  }
  const aviso = await prisma.notaAviso.findUnique({ where: { id } });
  if (!aviso) {
    throw new ApiError(404, 'nota_aviso_no_encontrada', 'La Nota de Aviso no existe');
  }

  const dir = directorioUploadsCoactiva();
  const nombreOriginal = String(archivo.originalname || `Nota_Aviso_${aviso.numeroNota}.pdf`).replace(/[^A-Za-z0-9._-]/g, '_');
  const nombreGuardado = `nota_aviso_${id}_${Date.now()}_${nombreOriginal}`;
  const rutaCompleta = path.join(dir, nombreGuardado);
  fs.writeFileSync(rutaCompleta, archivo.buffer);

  const metaPdf = {
    nombreOriginal,
    nombreGuardado,
    mime: archivo.mimetype || 'application/pdf',
    fechaSubida: new Date().toISOString(),
    tamanoBytes: archivo.buffer.length,
  };

  const actualizado = await prisma.notaAviso.update({
    where: { id },
    data: {
      estado: 'NOTIFICADA',
      observaciones: serializarObservacionConPdfFirmado(aviso.observaciones, metaPdf),
    },
  });

  return mapNotaAviso(actualizado);
}

async function obtenerPdfFirmadoNotaAviso(idParam) {
  const id = enteroPositivo(idParam, 'id');
  const aviso = await prisma.notaAviso.findUnique({ where: { id } });
  if (!aviso) {
    throw new ApiError(404, 'nota_aviso_no_encontrada', 'La Nota de Aviso no existe');
  }
  const metaPdf = extraerMetadataArchivoFirmado(aviso.observaciones);
  if (!metaPdf || !metaPdf.nombreGuardado) {
    throw new ApiError(404, 'pdf_no_subido', 'Esta Nota de Aviso aún no tiene un PDF firmado adjunto');
  }
  const ruta = path.join(directorioUploadsCoactiva(), metaPdf.nombreGuardado);
  if (!fs.existsSync(ruta)) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo PDF firmado no se encuentra en el servidor');
  }
  return {
    buffer: fs.readFileSync(ruta),
    nombreOriginal: metaPdf.nombreOriginal || `Nota_Aviso_${aviso.numeroNota}_Firmada.pdf`,
    mime: metaPdf.mime || 'application/pdf',
  };
}

async function subirPdfFirmadoConvenio(idParam, archivo) {
  const id = enteroPositivo(idParam, 'id');
  if (!archivo || !archivo.buffer) {
    throw new ApiError(400, 'archivo_requerido', 'Debe adjuntar el archivo PDF firmado del Convenio');
  }
  const conv = await prisma.convenioPago.findUnique({
    where: { id },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });
  if (!conv) {
    throw new ApiError(404, 'convenio_no_encontrado', 'El Convenio de Pago no existe');
  }

  const dir = directorioUploadsCoactiva();
  const nombreOriginal = String(archivo.originalname || `Convenio_${conv.numeroConvenio}.pdf`).replace(/[^A-Za-z0-9._-]/g, '_');
  const nombreGuardado = `convenio_${id}_${Date.now()}_${nombreOriginal}`;
  const rutaCompleta = path.join(dir, nombreGuardado);
  fs.writeFileSync(rutaCompleta, archivo.buffer);

  const metaActual = extraerMetadataAmortizacion(conv.observaciones) || {};
  metaActual.archivoFirmado = {
    nombreOriginal,
    nombreGuardado,
    mime: archivo.mimetype || 'application/pdf',
    fechaSubida: new Date().toISOString(),
  };

  const actualizado = await prisma.convenioPago.update({
    where: { id },
    data: {
      observaciones: serializarMetadataAmortizacion(conv.observaciones, metaActual),
    },
    include: { cuotas: { orderBy: { numeroCuota: 'asc' } } },
  });

  return mapConvenio(actualizado);
}

async function obtenerPdfFirmadoConvenio(idParam) {
  const id = enteroPositivo(idParam, 'id');
  const conv = await prisma.convenioPago.findUnique({ where: { id } });
  if (!conv) {
    throw new ApiError(404, 'convenio_no_encontrado', 'El Convenio de Pago no existe');
  }
  const meta = extraerMetadataAmortizacion(conv.observaciones);
  const metaPdf = meta?.archivoFirmado;
  if (!metaPdf || !metaPdf.nombreGuardado) {
    throw new ApiError(404, 'pdf_no_subido', 'Este Convenio aún no tiene un PDF firmado adjunto');
  }
  const ruta = path.join(directorioUploadsCoactiva(), metaPdf.nombreGuardado);
  if (!fs.existsSync(ruta)) {
    throw new ApiError(404, 'archivo_no_encontrado', 'El archivo PDF firmado no se encuentra en el servidor');
  }
  return {
    buffer: fs.readFileSync(ruta),
    nombreOriginal: metaPdf.nombreOriginal || `Convenio_${conv.numeroConvenio}_Firmado.pdf`,
    mime: metaPdf.mime || 'application/pdf',
  };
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
  return mapInformeCoactivo(await crearDocumentoCobranza(datos, req, 'informe'));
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
  let metaCuota = null;
  if (c.observaciones && String(c.observaciones).startsWith('{')) {
    try {
      metaCuota = JSON.parse(c.observaciones);
    } catch (_) {}
  }

  const totalCuota = aNumero(c.totalCuota);
  const ufvBase = metaCuota?.ufvBase ? Number(metaCuota.ufvBase) : 0;
  const totalCuotaExacta = metaCuota?.totalCuotaExacta ? Number(metaCuota.totalCuotaExacta) : totalCuota;
  const cuotaUfv =
    metaCuota?.cuotaUfv !== undefined
      ? Number(metaCuota.cuotaUfv)
      : ufvBase > 0
      ? redondear(totalCuotaExacta / ufvBase)
      : 0;

  return {
    id: c.id,
    cuc_id: c.id,
    convenioId: c.convenioId,
    numeroCuota: c.numeroCuota,
    fechaVencimiento: fVenc,
    fechaVencimientoOriginal: metaCuota?.fechaVencimientoOriginal || null,
    ampliacionDiasTotal: Number(metaCuota?.ampliacionDiasTotal || 0),
    fechaExtension: Number(metaCuota?.ampliacionDiasTotal || 0) > 0 ? fVenc : null,
    saldoInicialCuota: aNumero(c.saldoInicialCuota),
    interesCuota: aNumero(c.interesCuota),
    capitalCuota: aNumero(c.capitalCuota),
    totalCuota,
    totalCuotaExacta,
    cuotaUfv,
    ufvBase,
    ufvDiaDeposito: metaCuota?.ufvDiaDeposito ? Number(metaCuota.ufvDiaDeposito) : null,
    cuotaActualizadaBs: metaCuota?.cuotaActualizadaBs ? Number(metaCuota.cuotaActualizadaBs) : null,
    diferenciaUfvBs: metaCuota?.diferenciaUfvBs ? Number(metaCuota.diferenciaUfvBs) : null,
    estado: c.estado,
    fechaPago: fPago,
    montoPagado: c.montoPagado ? aNumero(c.montoPagado) : null,
    observaciones: metaCuota?.observacionesPago || (metaCuota ? null : c.observaciones || null),
  };
}

function mapConvenio(cv) {
  const { seguimientoConvenio, diaLocalBolivia } = require('./mora-periodos');
  const fSusc = aIsoFecha(cv.fechaSuscripcion);
  const meta = extraerMetadataAmortizacion(cv.observaciones);
  const ufvReporte = meta?.ufvReporte ? Number(meta.ufvReporte) : 2.5407;
  const saldoInsoluto = aNumero(cv.saldoInsoluto);
  const montoTotal = aNumero(cv.montoTotal);
  const cuotaInicial = aNumero(cv.cuotaInicial);
  const saldoOriginal = redondear(Math.max(0, montoTotal - cuotaInicial));
  const r = (aNumero(cv.tasaInteresMensual) || 1.0) / 100;
  const n = cv.numeroCuotas || 1;
  const cuotaMensualExacta =
    meta?.cuotaMensualExacta ||
    (r > 0 ? (saldoOriginal * r) / (1 - Math.pow(1 + r, -n)) : saldoOriginal / n);
  const cuotaUfvMensual =
    meta?.cuotaUfvMensual || (ufvReporte > 0 ? redondear(cuotaMensualExacta / ufvReporte) : 0);

  const cuotas = (cv.cuotas || []).map((c) => {
    const mapeada = mapCuota(c);
    if (!mapeada.cuotaUfv && ufvReporte > 0) {
      mapeada.cuotaUfv = cuotaUfvMensual;
      mapeada.ufvBase = ufvReporte;
      mapeada.totalCuotaExacta = Number(cuotaMensualExacta.toFixed(6));
    }
    return mapeada;
  });

  return {
    id: cv.id,
    cvp_id: cv.id,
    empresaId: cv.empresaId,
    cvp_empresa_id: cv.empresaId,
    numeroConvenio: cv.numeroConvenio,
    cvp_numero_convenio: cv.numeroConvenio,
    fechaSuscripcion: fSusc,
    cvp_fecha_suscripcion: fSusc,
    montoTotal,
    cvp_monto_total: montoTotal,
    cuotaInicial,
    cvp_cuota_inicial: cuotaInicial,
    saldoInsoluto,
    cvp_saldo_insoluto: saldoInsoluto,
    numeroCuotas: cv.numeroCuotas,
    cvp_numero_cuotas: cv.numeroCuotas,
    tasaInteresMensual: aNumero(cv.tasaInteresMensual),
    cvp_tasa_interes_mensual: aNumero(cv.tasaInteresMensual),
    estado: cv.estado,
    cvp_estado: cv.estado,
    cuotasIncumplidas: cv.cuotasIncumplidas,
    cvp_cuotas_incumplidas: cv.cuotasIncumplidas,
    ...seguimientoConvenio(cv, diaLocalBolivia()),
    aportesCorreientesAlDia: Boolean(cv.aportesCorreientesAlDia),
    cvp_aportes_corrientes_al_dia: Boolean(cv.aportesCorreientesAlDia),
    observaciones: limpiarObservacionesAmortizacion(cv.observaciones),
    metadataAmortizacion: meta || {
      fechaReporte: fSusc,
      ufvReporte,
      tasaInteresAnual: 9.99,
      tasaInteresMensual: aNumero(cv.tasaInteresMensual) || 1.0,
      aportesDevengados: montoTotal,
      actualizaciones: 0,
      intereses: 0,
      multas: 0,
      gastosJudiciales: 0,
      subtotalDeuda: montoTotal,
      fechaDepositoInicial: fSusc,
      porcentajeDepositoInicial: 30,
      cuotaInicial,
      importeTotalFinanciar: saldoOriginal,
      cuotaMensualExacta: Number(cuotaMensualExacta.toFixed(6)),
      cuotaUfvMensual,
    },
    tieneArchivoFirmado: Boolean(meta?.archivoFirmado?.nombreGuardado),
    archivoFirmadoNombre: meta?.archivoFirmado?.nombreOriginal || null,
    archivoFirmadoFecha: meta?.archivoFirmado?.fechaSubida || null,
    cuotas,
  };
}

function mapNotaAviso(n) {
  const metaPdf = extraerMetadataArchivoFirmado(n.observaciones);
  const obsLimpia = String(n.observaciones || '').split('\nPDF_FIRMADO:')[0].trim() || null;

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
    observaciones: obsLimpia,
    tieneArchivoFirmado: Boolean(metaPdf?.nombreGuardado),
    archivoFirmadoNombre: metaPdf?.nombreOriginal || null,
    archivoFirmadoFecha: metaPdf?.fechaSubida || null,
  };
}

function mapNotaCargo(n) {
  const metaPdf = extraerMetadataArchivoFirmado(n.observaciones);
  const obsLimpia = String(n.observaciones || '').split('\nPDF_FIRMADO:')[0].trim() || null;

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
    observaciones: obsLimpia,
    tieneArchivoFirmado: Boolean(metaPdf?.nombreGuardado),
    archivoFirmadoNombre: metaPdf?.nombreOriginal || null,
    archivoFirmadoFecha: metaPdf?.fechaSubida || null,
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

async function listarResumenMoraEmpresas() {
  const [empresas, planillasNoAprobadas] = await Promise.all([
    prisma.empresa.findMany({
      orderBy: { razonSocial: 'asc' },
      select: {
        id: true,
        razonSocial: true,
        nit: true,
        estado: true,
        accesoPortal: {
          select: { numeroPatronal: true },
        },
        matrizAportes: {
          where: {
            estadoAporte: { in: ['EN_MORA', 'COACTIVO', 'PRE_LIQUIDADA', 'SALDO_PENDIENTE', 'PENDIENTE'] },
            montoAdeudado: { gt: 0 },
          },
          select: {
            id: true,
            periodoGestion: true,
            periodoMes: true,
            estadoAporte: true,
            montoAdeudado: true,
            planillaSalariosId: true,
          },
        },
        sector: true,
      },
    }),
    prisma.planillaSalarios.findMany({
      where: {
        estado: { not: 'APROBADA' },
        totalAporte: { gt: 0 },
      },
      select: {
        id: true,
        empresaId: true,
        periodoGestion: true,
        periodoMes: true,
        totalAporte: true,
      },
    }),
  ]);

  const planillasPorEmpresa = new Map();
  for (const p of planillasNoAprobadas) {
    if (!planillasPorEmpresa.has(p.empresaId)) {
      planillasPorEmpresa.set(p.empresaId, []);
    }
    planillasPorEmpresa.get(p.empresaId).push(p);
  }

  const hoyIsoResumen = new Date().toISOString().slice(0, 10);
  const periodoVencidoResumen = (sector, gestion, mes, estadoAporte) => {
    if (String(estadoAporte || '').toUpperCase() === 'COACTIVO') return true;
    const esMineraEmp = String(sector || 'SERVICIOS').toUpperCase().includes('MINER');
    const mesesPlazo = esMineraEmp ? 2 : 1;
    const fVenc = new Date(Date.UTC(Number(gestion), Number(mes) + mesesPlazo, 0)).toISOString().slice(0, 10);
    return hoyIsoResumen > fVenc;
  };

  return empresas.map(e => {
    const periodosMatriz = (e.matrizAportes || []).filter(m =>
      periodoVencidoResumen(e.sector, m.periodoGestion, m.periodoMes, m.estadoAporte)
    );
    const idsPlanillasContadas = new Set(
      periodosMatriz.map(m => m.planillaSalariosId).filter(Boolean)
    );
    const planillasExtra = (planillasPorEmpresa.get(e.id) || []).filter(
      p => !idsPlanillasContadas.has(p.id) && periodoVencidoResumen(e.sector, p.periodoGestion, p.periodoMes, '')
    );
    const totalPeriodos = periodosMatriz.length + planillasExtra.length;
    const montoReferencial = redondear(
      periodosMatriz.reduce((acc, m) => acc + aNumero(m.montoAdeudado), 0) +
      planillasExtra.reduce((acc, p) => acc + aNumero(p.totalAporte), 0)
    );
    return {
      empresaId: e.id,
      razonSocial: e.razonSocial,
      nit: e.nit,
      numeroPatronal: e.accesoPortal?.numeroPatronal || e.numeroPatronal || '',
      estado: e.estado,
      periodosEnMora: totalPeriodos,
      montoReferencial,
      tieneMora: totalPeriodos > 0 && montoReferencial > 0,
    };
  });
}

const HABILITACIONES_PLANILLAS_PATH = path.join(__dirname, '../../data/habilitaciones-planillas-convenio.json');

function leerHabilitacionesPlanillasArchivo() {
  try {
    if (!fs.existsSync(HABILITACIONES_PLANILLAS_PATH)) return {};
    const raw = fs.readFileSync(HABILITACIONES_PLANILLAS_PATH, 'utf8');
    return JSON.parse(raw || '{}') || {};
  } catch {
    return {};
  }
}

function guardarHabilitacionesPlanillasArchivo(mapa) {
  const dir = path.dirname(HABILITACIONES_PLANILLAS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(HABILITACIONES_PLANILLAS_PATH, JSON.stringify(mapa, null, 2), 'utf8');
}

async function listarHabilitacionesPlanillasConvenio() {
  const mapa = leerHabilitacionesPlanillasArchivo();
  return Object.values(mapa);
}

async function obtenerPeriodosAdeudadosEmpresa(empresaId) {
  const empId = enteroPositivo(empresaId, 'empresaId');
  const ESTADOS_DEUDA = new Set([
    'EN_MORA',
    'NOTA_AVISO',
    'NOTA_CARGO',
    'COACTIVO',
    'INFORME_COACTIVO',
    'PENDIENTE',
    'PRE_LIQUIDADA',
    'SALDO_PENDIENTE',
  ]);
  const [empresaInfo, matrices, notasAviso, notasCargo, informesCoactivo, planillas] = await Promise.all([
    prisma.empresa.findUnique({ where: { id: empId }, select: { sector: true } }),
    prisma.matrizControlAportes.findMany({ where: { empresaId: empId } }),
    prisma.notaAviso.findMany({ where: { empresaId: empId } }),
    prisma.notaCargo.findMany({ where: { empresaId: empId } }),
    prisma.informeCoactivo.findMany({ where: { empresaId: empId } }),
    prisma.planillaSalarios.findMany({ where: { empresaId: empId } }),
  ]);

  const esMinera = String(empresaInfo?.sector || 'SERVICIOS').toUpperCase().includes('MINER');
  const fechaHoyIso = new Date().toISOString().slice(0, 10);
  const estaVencidoPorPlazo = (gestion, mes) => {
    const mesesPlazo = esMinera ? 2 : 1;
    const fVenc = new Date(Date.UTC(Number(gestion), Number(mes) + mesesPlazo, 0)).toISOString().slice(0, 10);
    return fechaHoyIso > fVenc;
  };

  const pagados = new Set();
  for (const m of matrices) {
    const est = String(m.estadoAporte || '').toUpperCase();
    if (['VIGENTE', 'PAGADO', 'PAGADA', 'REGULARIZADO'].includes(est)) {
      pagados.add(`${m.periodoGestion}-${String(m.periodoMes).padStart(2, '0')}`);
    }
  }
  for (const p of planillas) {
    if (String(p.estado || '').toUpperCase() === 'APROBADA') {
      pagados.add(`${p.periodoGestion}-${String(p.periodoMes).padStart(2, '0')}`);
    }
  }

  const mapa = new Map();
  const agregarPeriodo = (gestion, mes, estado, montoAdeudado = 0) => {
    const g = Number(gestion);
    const m = Number(mes);
    if (!Number.isFinite(g) || !Number.isFinite(m) || m < 1 || m > 12) return;
    const clave = `${g}-${String(m).padStart(2, '0')}`;
    if (pagados.has(clave)) return;
    const estUpper = String(estado || 'EN_MORA').toUpperCase();
    // Regla estricta de 30 días: excluir períodos cuya fecha límite sea hoy o futura (diasMora === 0), salvo Informe Coactivo.
    if (!['COACTIVO', 'INFORME_COACTIVO'].includes(estUpper) && !estaVencidoPorPlazo(g, m)) return;
    const existente = mapa.get(clave);
    if (!existente) {
      mapa.set(clave, {
        periodoGestion: g,
        periodoMes: m,
        periodoTexto: `${NOMBRES_MESES[m - 1] || `Mes ${m}`} ${g}`,
        estado: String(estado || 'EN_MORA').toUpperCase(),
        montoAdeudado: aNumero(montoAdeudado),
      });
    } else if (Number(montoAdeudado) > existente.montoAdeudado) {
      existente.montoAdeudado = aNumero(montoAdeudado);
    }
  };

  const parsearPeriodosTexto = (raw) => {
    if (!raw) return [];
    let lista = [];
    if (Array.isArray(raw)) {
      lista = raw;
    } else if (typeof raw === 'string') {
      const limpio = raw.trim();
      if (limpio.startsWith('[')) {
        try {
          const parsed = JSON.parse(limpio);
          lista = Array.isArray(parsed) ? parsed : [];
        } catch (_) {
          lista = [];
        }
      } else {
        lista = limpio.split(/[,;]+/).map(s => s.trim()).filter(Boolean);
      }
    }
    const resultado = [];
    for (const item of lista) {
      const txt = String(item || '').trim();
      const matchIso = txt.match(/^(\d{4})-(\d{1,2})$/);
      if (matchIso) {
        resultado.push({ gestion: Number(matchIso[1]), mes: Number(matchIso[2]) });
        continue;
      }
      const partes = txt.toLowerCase().split(/\s+/);
      const mesIdx = NOMBRES_MESES.map(n => n.toLowerCase()).indexOf(partes[0]);
      const gNum = Number(partes[1]);
      if (mesIdx >= 0 && Number.isFinite(gNum)) {
        resultado.push({ gestion: gNum, mes: mesIdx + 1 });
      }
    }
    return resultado;
  };

  for (const m of matrices) {
    const est = String(m.estadoAporte || '').toUpperCase();
    if (ESTADOS_DEUDA.has(est)) {
      agregarPeriodo(m.periodoGestion, m.periodoMes, est, m.montoAdeudado);
    }
  }
  for (const na of notasAviso) {
    const est = String(na.estado || '').toUpperCase();
    if (['PAGADA', 'ANULADA', 'CERRADA'].includes(est)) continue;
    for (const per of parsearPeriodosTexto(na.periodosDeudores)) {
      agregarPeriodo(per.gestion, per.mes, 'NOTA_AVISO', na.montoNotificado);
    }
  }
  for (const nc of notasCargo) {
    const est = String(nc.estado || '').toUpperCase();
    if (['PAGADA', 'ANULADA', 'CERRADA'].includes(est)) continue;
    for (const per of parsearPeriodosTexto(nc.periodoMora)) {
      agregarPeriodo(per.gestion, per.mes, 'NOTA_CARGO', nc.totalConRecargo || nc.montoBase);
    }
  }
  for (const ic of informesCoactivo) {
    const est = String(ic.estadoProceso || '').toUpperCase();
    if (['PAGADO', 'ANULADO', 'CERRADO'].includes(est)) continue;
    for (const per of parsearPeriodosTexto(ic.detallePeriodos)) {
      agregarPeriodo(per.gestion, per.mes, 'COACTIVO', ic.montoCoactivo);
    }
  }
  for (const p of planillas) {
    if (String(p.estado || '').toUpperCase() !== 'APROBADA' && Number(p.totalAporte) > 0) {
      agregarPeriodo(p.periodoGestion, p.periodoMes, p.estado, p.totalAporte);
    }
  }

  const periodos = Array.from(mapa.values()).sort(
    (a, b) => a.periodoGestion - b.periodoGestion || a.periodoMes - b.periodoMes
  );
  return {
    periodos,
    labels: periodos.map(p => p.periodoTexto),
  };
}

function ordenarMesesCronologico(lista = []) {
  const mesesNombresMin = NOMBRES_MESES.map(m => m.toLowerCase());
  const mapa = new Map();
  for (const texto of lista) {
    const partes = String(texto || '').trim().toLowerCase().split(/\s+/);
    const mIdx = mesesNombresMin.indexOf(partes[0]);
    const gNum = Number(partes[1]);
    if (mIdx < 0 || !Number.isFinite(gNum)) continue;
    const clave = `${gNum}-${String(mIdx + 1).padStart(2, '0')}`;
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        gNum,
        mNum: mIdx + 1,
        label: `${NOMBRES_MESES[mIdx]} ${gNum}`,
      });
    }
  }
  return Array.from(mapa.values())
    .sort((a, b) => a.gNum - b.gNum || a.mNum - b.mNum)
    .map(item => item.label);
}

const PLAZO_HABILITACION_HORAS = 24;
const PLAZO_HABILITACION_MS = PLAZO_HABILITACION_HORAS * 60 * 60 * 1000;

async function obtenerHabilitacionPlanillasEmpresa(empresaId) {
  const empId = enteroPositivo(empresaId, 'empresaId');
  const mapa = leerHabilitacionesPlanillasArchivo();
  const reg = mapa[String(empId)] || null;
  const habilitadoGuardado = Boolean(reg?.habilitado);
  const habilitadoEn = reg?.habilitadoEn || reg?.fechaHabilitacion || null;
  const expiraEn = habilitadoGuardado
    ? (reg?.expiraEn || (habilitadoEn ? new Date(new Date(habilitadoEn).getTime() + PLAZO_HABILITACION_MS).toISOString() : null))
    : null;
  const plazoVencido = Boolean(habilitadoGuardado && expiraEn && Date.now() > new Date(expiraEn).getTime());
  const habilitado = Boolean(habilitadoGuardado && !plazoVencido);
  const convenioVigente = await prisma.convenioPago.findFirst({
    where: { empresaId: empId, estado: { in: ['VIGENTE', 'PAGADO'] } },
    include: { cuotas: true },
    orderBy: { id: 'desc' },
  });
  const cuotas = convenioVigente?.cuotas || [];
  const todasPagadas = cuotas.length > 0 && cuotas.every(c => c.estado === 'PAGADA');
  let mesesHabilitados = Array.isArray(reg?.mesesHabilitados) ? reg.mesesHabilitados : [];
  if (habilitado) {
    const adeudados = await obtenerPeriodosAdeudadosEmpresa(empId);
    mesesHabilitados = ordenarMesesCronologico([...mesesHabilitados, ...adeudados.labels]);
  }
  return {
    empresaId: empId,
    habilitado,
    avisoAfiliacionesConfirmado: Boolean(reg?.avisoAfiliacionesConfirmado),
    mesesHabilitados,
    habilitadoEn,
    expiraEn,
    plazoVencido,
    fechaHabilitacion: habilitadoEn,
    habilitadoPor: reg?.habilitadoPor || '',
    observaciones: reg?.observaciones || '',
    cotBloqueado: !todasPagadas,
    todasCuotasPagadas: todasPagadas,
  };
}

async function configurarHabilitacionPlanillasEmpresa(datos = {}, req = null) {
  const empId = enteroPositivo(datos.empresaId, 'empresaId');
  const empresa = await validarEmpresa(empId);
  const habilitado = Boolean(datos.habilitado);
  if (habilitado && !datos.avisoAfiliacionesConfirmado) {
    throw new ApiError(
      400,
      'afiliaciones_requerido',
      'Debe confirmar primero que se indicó al empleador acudir a Afiliaciones para actualizar sus trabajadores/empleadores.'
    );
  }
  const solicitados = Array.isArray(datos.mesesHabilitados) ? datos.mesesHabilitados : [];
  let mesesHabilitados = ordenarMesesCronologico(solicitados);
  if (habilitado) {
    const adeudados = await obtenerPeriodosAdeudadosEmpresa(empId);
    mesesHabilitados = ordenarMesesCronologico([...mesesHabilitados, ...adeudados.labels]);
  }

  const ahora = new Date();
  const habilitadoEn = habilitado ? ahora.toISOString() : null;
  const expiraEn = habilitado ? new Date(ahora.getTime() + PLAZO_HABILITACION_MS).toISOString() : null;

  const mapa = leerHabilitacionesPlanillasArchivo();
  const registro = {
    empresaId: empId,
    empresaNombre: empresa.razonSocial,
    nit: empresa.nit,
    habilitado,
    avisoAfiliacionesConfirmado: Boolean(datos.avisoAfiliacionesConfirmado),
    mesesHabilitados,
    cotBloqueado: true,
    habilitadoEn,
    expiraEn,
    plazoVencido: false,
    fechaHabilitacion: habilitadoEn,
    habilitadoPor: req?.usuario?.nombre || req?.usuario?.usuario || 'Funcionario Cotizaciones',
    observaciones: textoOpcional(datos.observaciones) || '',
  };
  mapa[String(empId)] = registro;
  guardarHabilitacionesPlanillasArchivo(mapa);
  return registro;
}

async function subirPlanillaEndeudamientoPortal(empresaIdParam, payload = {}) {
  const empresaId = enteroPositivo(empresaIdParam, 'empresaId');
  const hab = await obtenerHabilitacionPlanillasEmpresa(empresaId);
  if (hab?.plazoVencido) {
    throw new ApiError(
      403,
      'plazo_habilitacion_vencido',
      'El plazo de 24 horas para subir planillas de endeudamiento venció. Acuda nuevamente al funcionario de Cotizaciones para reconfirmar la habilitación.'
    );
  }
  if (!hab?.habilitado) {
    throw new ApiError(
      403,
      'habilitacion_requerida',
      'El funcionario de Cotizaciones aún no habilitó a su empresa para subir planillas de endeudamiento.'
    );
  }

  const periodoGestion = enteroPositivo(payload.periodoGestion, 'periodoGestion');
  const periodoMes = enteroPositivo(payload.periodoMes, 'periodoMes');
  if (periodoMes < 1 || periodoMes > 12) {
    throw new ApiError(400, 'mes_invalido', 'El mes debe estar entre 1 y 12.');
  }

  // Cuando el funcionario habilita planillas de endeudamiento para Plan de Pagos,
  // se permite registrar los meses adeudados (incluidos los períodos en Informe Coactivo)
  // sin generar FORM-COT-01 hasta cancelar el 100% de las cuotas.
  const checkCoactivo = await verificarPeriodoEnInformeCoactivo(empresaId, periodoGestion, periodoMes);
  if (checkCoactivo.enInformeCoactivo && !hab?.habilitado) {
    const nombreMes = NOMBRES_MESES[periodoMes - 1] || `Mes ${periodoMes}`;
    throw new ApiError(
      409,
      'periodo_en_informe_coactivo',
      `El período ${nombreMes} ${periodoGestion} ya cuenta con Informe Coactivo${
        checkCoactivo.numeroInforme ? ` (${checkCoactivo.numeroInforme})` : ''
      }.`
    );
  }

  const trabajadores = Array.isArray(payload.trabajadores) ? payload.trabajadores : [];
  if (trabajadores.length === 0) {
    throw new ApiError(400, 'nomina_vacia', 'Debe incluir al menos un trabajador en la planilla de endeudamiento.');
  }

  const detallesPreparados = trabajadores.map((t, idx) => {
    const ci = String(t.ci || `SIN-CI-${idx + 1}`).trim();
    const nombre = String(t.apellidosNombres || t.nombreTrabajador || `TRABAJADOR ${idx + 1}`).trim();
    const cargo = String(t.cargo || 'EMPLEADO').trim();
    const haberBasico = redondear(Math.max(0, Number(t.haberBasico) || 0));
    const totalGanado = redondear(Math.max(haberBasico, Number(t.totalGanado) || haberBasico));
    const esMenorSmn = haberBasico < SMN_VIGENTE_DEFECTO;
    const diferenciaSmn = esMenorSmn ? redondear(Math.max(0, SMN_VIGENTE_DEFECTO - haberBasico)) : 0;
    const baseCalculo = redondear(totalGanado + diferenciaSmn);
    const montoAporte = redondear(baseCalculo * 0.10);
    return {
      ciTrabajador: ci,
      nombreTrabajador: nombre,
      cargo,
      haberBasico,
      totalGanado,
      smnVigente: SMN_VIGENTE_DEFECTO,
      esPlanillaDiferencia: esMenorSmn,
      baseCalculo,
      porcentajeAporte: 10.0,
      montoAporte,
      observacion: 'PLANILLA ENDEUDAMIENTO (SIN COT-01)',
    };
  });

  const totalAporte = redondear(detallesPreparados.reduce((s, d) => s + d.montoAporte, 0));

  const resultado = await prisma.$transaction(async (tx) => {

    const existente = await tx.planillaSalarios.findFirst({
      where: { empresaId, periodoGestion, periodoMes },
      orderBy: { id: 'desc' },
    });

    let planilla;
    if (existente && String(existente.estado).toUpperCase() !== 'APROBADA') {
      await tx.detalleAporte.deleteMany({ where: { planillaId: existente.id } });
      planilla = await tx.planillaSalarios.update({
        where: { id: existente.id },
        data: {
          estado: 'PRESENTADA',
          numeroEmpleados: detallesPreparados.length,
          totalAporte,
          fechaPresentacion: new Date(),
          observaciones: 'PLANILLA ENDEUDAMIENTO SUBIDA POR EMPLEADOR (COT-01 BLOQUEADO HASTA CANCELAR PLAN DE PAGOS)',
          detalles: { create: detallesPreparados },
        },
        include: { detalles: true },
      });
    } else {
      planilla = await tx.planillaSalarios.create({
        data: {
          empresaId,
          periodoGestion,
          periodoMes,
          fechaPresentacion: new Date(),
          numeroEmpleados: detallesPreparados.length,
          tipoPlanilla: 'MENSUAL',
          estado: 'PRESENTADA',
          totalAporte,
          observaciones: 'PLANILLA ENDEUDAMIENTO SUBIDA POR EMPLEADOR (COT-01 BLOQUEADO HASTA CANCELAR PLAN DE PAGOS)',
          detalles: { create: detallesPreparados },
        },
        include: { detalles: true },
      });
    }

    const matrizExist = await tx.matrizControlAportes.findUnique({
      where: { empresaId_periodoGestion_periodoMes: { empresaId, periodoGestion, periodoMes } },
    });
    if (matrizExist) {
      await tx.matrizControlAportes.update({
        where: { id: matrizExist.id },
        data: {
          planillaSalariosId: planilla.id,
          montoAdeudado: totalAporte,
          estadoAporte: matrizExist.estadoAporte === 'EN_CONVENIO' ? 'EN_CONVENIO' : 'EN_MORA',
        },
      });
    } else {
      const fVenc = new Date(Date.UTC(periodoGestion, periodoMes + 1, 0));
      await tx.matrizControlAportes.create({
        data: {
          empresaId,
          periodoGestion,
          periodoMes,
          planillaSalariosId: planilla.id,
          fechaVencimiento: fVenc,
          estadoAporte: 'EN_MORA',
          montoAdeudado: totalAporte,
          observaciones: 'Planilla de endeudamiento registrada sin COT-01',
        },
      });
    }

    return planilla;
  });

  return {
    ok: true,
    planillaId: resultado.id,
    periodoGestion,
    periodoMes,
    numeroEmpleados: resultado.numeroEmpleados,
    totalAporte: aNumero(resultado.totalAporte),
    cotBloqueado: true,
    mensaje: 'Planilla de endeudamiento subida correctamente (sin FORM-COT-01). El funcionario ya puede verla en Convenios para calcular su Tabla de Amortización.',
  };
}

module.exports = {
  mapNotaAviso, mapNotaCargo, mapInformeCoactivo,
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
  verificarDisponibilidadComprobanteConvenio,
  listarConvenios,
  obtenerConvenio,
  actualizarDatosInformeTecnicoConvenio,
  pagarCuota,
  ampliarCuotaConvenio,
  registrarIncumplimientoCuota,
  resolverConvenioPorIncumplimiento,
  obtenerUfvTablaAmortizacion,
  generarExcelTablaAmortizacion,
  obtenerDesgloseDeudaConvenioEmpresa,
  listarResumenMoraEmpresas,
  listarHabilitacionesPlanillasConvenio,
  obtenerHabilitacionPlanillasEmpresa,
  configurarHabilitacionPlanillasEmpresa,

  // Cobranza Coactiva
  listarNotasAviso,
  crearNotaAviso,
  subirPdfFirmadoNotaAviso,
  obtenerPdfFirmadoNotaAviso,
  listarNotasCargo,
  crearNotaCargo,
  subirPdfFirmadoNotaCargo,
  obtenerPdfFirmadoNotaCargo,
  subirPdfFirmadoConvenio,
  obtenerPdfFirmadoConvenio,
  listarInformesCoactivos,
  crearInformeCoactivo,
  listarSanciones,
  // Portal del Empleador
  autogenerarBorradorPlanilla,
  declararPlanillaEnLineaPortal,
  calcularLiquidacionNominaDigital,
  autenticarEmpleadorPortal,
  cambiarPasswordPortal,
  registrarNuevoAccesoPortal,
  solicitarRecuperacionPortal,
  confirmarRecuperacionPortal,
  buscarPlanillaPorCut,
  buscarPlanillaPorCutPropia,
  listarEmpresasDemoPortal,
  listarMisDeclaracionesPortal,
  obtenerSenalConvenioPortal,
  subirPlanillaEndeudamientoPortal,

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
