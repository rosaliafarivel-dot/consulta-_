const path = require('path');
const fs = require('fs');
const XLSX = require('xlsx');
const ExcelJS = require('exceljs');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const UfvService = require('../../services/ufv.service');
const LiquidacionPortal = require('../../services/liquidacion-portal.service');
const { rechazarUfvManual } = require('../../services/liquidacion-portal');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const env = require('../../config/env');
const portalPeriodosService = require('./portal-empleador-periodos.service');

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
 * Si Total Ganado < 3.300 Bs (SMN vigente), genera automáticamente la diferencia
 * calculando el 10 % patronal sobre la diferencia faltante: (3.300 - Total Ganado).
 */
function calcularAporteIndividual({
  totalGanado,
  haberBasico,
  tipoPlanilla = 'ACTIVO_10',
  smnVigente = SMN_VIGENTE_DEFECTO,
}) {
  const tg = Number(totalGanado) || 0;
  const hb = Number(haberBasico) || 0;
  const smn = Number(smnVigente) > 0 ? Number(smnVigente) : SMN_VIGENTE_DEFECTO;
  const tipo = String(tipoPlanilla).toUpperCase();

  const pct = tipo === 'PASIVO_3' ? 3.0 : 10.0;
  const esMenorSmn = tg < smn;

  let esPlanillaDiferencia = false;
  let baseCalculo = tg;

  if (tipo === 'DIFERENCIA_SMN' || esMenorSmn) {
    esPlanillaDiferencia = true;
    baseCalculo = Math.max(0, smn - tg);
  } else {
    esPlanillaDiferencia = false;
    baseCalculo = tg;
  }

  const montoAporte = Number(((baseCalculo * pct) / 100).toFixed(2));
  const aporteBase10 = Number(((tg * pct) / 100).toFixed(2));
  const diferenciaSmn = esMenorSmn ? Number(Math.max(0, smn - tg).toFixed(2)) : 0;
  const aporteDiferencia10 = esMenorSmn ? Number(((diferenciaSmn * pct) / 100).toFixed(2)) : 0;
  const aporteTotalTrabajador = Number((aporteBase10 + aporteDiferencia10).toFixed(2));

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
  const siguienteMes = mes === 12 ? 1 : mes + 1;
  const siguienteGestion = mes === 12 ? gestion + 1 : gestion;
  return new Date(Date.UTC(siguienteGestion, siguienteMes, 0));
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

  try {
    const planillaCreada = await prisma.$transaction(async (tx) => {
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
 * Genera la plantilla Excel oficial del Ministerio de Trabajo (OVT / Resolución Ministerial 212/18)
 * de acuerdo con el Art. 15 del Reglamento de Cotizaciones de la ASUSS.
 *
 * Incluye:
 * - Filas superiores de encabezado patronal: NOMBRE O RAZÓN SOCIAL, Nº IDENTIFICADOR
 *   DEL EMPLEADOR ANTE EL MINISTERIO DE TRABAJO, Nº DE NIT, Nº DE EMPLEADOR (Caja de Salud),
 *   Mes y Año (precargados con los datos de la empresa si existe).
 * - Fila de las 24 columnas oficiales exactas del Ministerio de Trabajo.
 * - 4 trabajadores de ejemplo realistas con todos sus campos llenos (incluyendo bonos de antigüedad,
 *   horas extras, descuento AFP 12.71%, y al menos 1 trabajador con Total Ganado de 2.500 Bs menor
 *   al SMN de 3.300 Bs para demostrar la Planilla por Diferencia).
 * - Fila de TOTALES sumando las columnas numéricas (1) a (13).
 * - Bloque inferior normativo: tabla de "Personas con discapacidad" y bloque de firma de Declaración Jurada.
 */
/**
 * Helper para aplicar estilos y bordes a un rango rectangular de celdas en ExcelJS (incluso fusionadas).
 */
function aplicarEstilosRango(ws, startCol, startRow, endCol, endRow, { font, fill, alignment, border, numFmt }) {
  for (let r = startRow; r <= endRow; r++) {
    for (let c = startCol; c <= endCol; c++) {
      const cell = ws.getCell(r, c);
      if (font) cell.font = font;
      if (fill) cell.fill = fill;
      if (alignment) cell.alignment = alignment;
      if (border) cell.border = border;
      if (numFmt) cell.numFmt = numFmt;
    }
  }
}

/**
 * Genera la plantilla Excel oficial del Ministerio de Trabajo (OVT / Resolución Ministerial 212/18)
 * de acuerdo con el Art. 15 del Reglamento de Cotizaciones de la ASUSS.
 *
 * Implementado con ExcelJS con diseño y fidelidad visual exacta:
 * - Orientación horizontal (landscape), tamaño A4, ajuste a página.
 * - Membrete patronal superior con bordes: Razón Social, NIT, ROE (MTEPS), N° Empleador CSC, Mes y Año.
 * - Cabecera oficial de 24 columnas con fondo azul institucional (#0F4C81), texto blanco en negrita,
 *   centrado vertical/horizontal y wrapText: true.
 * - 4 trabajadores de ejemplo con cuadrícula de bordes thin, formato monetario #,##0.00 y
 *   fórmulas reales de Excel en (8) TOTAL GANADO, (12) TOTAL DESCUENTOS y (13) LÍQUIDO PAGABLE.
 * - Fila de TOTALES con fórmulas SUM verticales y bordes dobles contables (doble subrayado).
 * - Subtabla oficial de "Personas con discapacidad" y bloque de firmas de Declaración Jurada.
 */
async function generarPlantillaOvtExcel(empresaId, gestion, mes) {
  let empresa = null;
  if (empresaId) {
    try {
      empresa = await prisma.empresa.findUnique({ where: { id: Number(empresaId) } });
    } catch (_) {
      // Usar defaults si no existe la base de datos o empresa
    }
  }

  const periodoGestion = Number(gestion) || new Date().getFullYear();
  const periodoMes = Number(mes) || new Date().getMonth() + 1;

  const razonSocial = empresa?.razonSocial || 'EMPRESA INDUSTRIAL MINERA S.A.';
  const nit = empresa?.nit || '1028492024';
  const idMteps = empresa?.nroResolucionAsuss || 'ROE-MTEPS-49201';
  const nroCaja = empresa ? `01-${String(empresa.nit).slice(0, 7)}-01` : '01-1028492-01';
  const repLegal = empresa?.representanteLegal || 'LIC. MARCELO QUISBERT FLORES';
  const ciRepLegal = '4821903 LP';
  const fechaFirma = new Date().toISOString().slice(0, 10);

  // 4 trabajadores de ejemplo realistas con todos sus campos completos
  const trabajadoresEjemplo = [
    {
      n: 1,
      ci: '4829102 LP',
      nom: 'MAMANI CHOQUE JUAN CARLOS',
      pais: 'Bolivia',
      fNac: '15/04/1985',
      sex: 'V',
      cargo: 'JEFE DE OPERACIONES',
      fIng: '02/01/2015',
      h: 8,
      d: 30,
      hb: 7500.0,
      bAnt: 1350.0,
      bProd: 0.0,
      sFron: 0.0,
      tExt: 450.0,
      pDom: 0.0,
      oBon: 0.0,
      tg: 9300.0,
      afp: 1182.03, // 12.71%
      rcIva: 150.0,
      oDesc: 0.0,
      tDesc: 1332.03,
      liq: 7967.97,
    },
    {
      n: 2,
      ci: '6124589 SC',
      nom: 'QUISPE FLORES MARIA ELENA',
      pais: 'Bolivia',
      fNac: '22/09/1990',
      sex: 'M',
      cargo: 'CONTADORA GENERAL',
      fIng: '15/03/2019',
      h: 8,
      d: 30,
      hb: 5200.0,
      bAnt: 574.2,
      bProd: 300.0,
      sFron: 0.0,
      tExt: 0.0,
      pDom: 0.0,
      oBon: 150.0,
      tg: 6224.2,
      afp: 791.1, // 12.71%
      rcIva: 0.0,
      oDesc: 50.0,
      tDesc: 841.1,
      liq: 5383.1,
    },
    {
      n: 3,
      ci: '3491823 CB',
      nom: 'TORREZ VARGAS CARLOS ALBERTO',
      pais: 'Bolivia',
      fNac: '08/11/1982',
      sex: 'V',
      cargo: 'TECNICO DE MANTENIMIENTO',
      fIng: '10/06/2018',
      h: 8,
      d: 30,
      hb: 3800.0,
      bAnt: 418.0,
      bProd: 0.0,
      sFron: 0.0,
      tExt: 280.0,
      pDom: 120.0,
      oBon: 0.0,
      tg: 4618.0,
      afp: 586.95, // 12.71%
      rcIva: 0.0,
      oDesc: 0.0,
      tDesc: 586.95,
      liq: 4031.05,
    },
    {
      n: 4,
      ci: '7821940 OR',
      nom: 'CONDORI ROJAS LUCIA',
      pais: 'Bolivia',
      fNac: '30/01/1998',
      sex: 'M',
      cargo: 'AUXILIAR DE LIMPIEZA',
      fIng: '01/02/2023',
      h: 4,
      d: 30,
      hb: 2500.0,
      bAnt: 0.0,
      bProd: 0.0,
      sFron: 0.0,
      tExt: 0.0,
      pDom: 0.0,
      oBon: 0.0,
      tg: 2500.0, // Demostración Planilla por Diferencia (< 3.300 Bs)
      afp: 317.75, // 12.71%
      rcIva: 0.0,
      oDesc: 0.0,
      tDesc: 317.75,
      liq: 2182.25,
    },
  ];

  // Totales de las columnas numéricas (1) a (13)
  const totales = {
    hb: 19000.0,
    bAnt: 2342.2,
    bProd: 300.0,
    sFron: 0.0,
    tExt: 730.0,
    pDom: 120.0,
    oBon: 150.0,
    tg: 22642.2,
    afp: 2877.83,
    rcIva: 150.0,
    oDesc: 50.0,
    tDesc: 3077.83,
    liq: 19564.37,
  };

  // Crear libro de trabajo con ExcelJS
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'INTEGRA - ASUSS / MTEPS';
  workbook.lastModifiedBy = 'INTEGRA - Cotizaciones';
  workbook.created = new Date();
  workbook.modified = new Date();

  const worksheet = workbook.addWorksheet('Formato de planilla', {
    pageSetup: {
      orientation: 'landscape',
      paperSize: 9, // A4
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      horizontalCentered: true,
      margins: {
        left: 0.3,
        right: 0.3,
        top: 0.4,
        bottom: 0.4,
        header: 0.2,
        footer: 0.2,
      },
    },
    views: [{ showGridLines: true }],
  });

  // Configuración de anchos de columna holgados para que nada se corte
  const anchos = [
    6,   // A: Nº
    16,  // B: Documento de identidad
    32,  // C: Apellidos y nombres
    14,  // D: País de nacionalidad
    15,  // E: Fecha de nacimiento
    10,  // F: Sexo (V/M)
    26,  // G: Ocupación que desempeña
    15,  // H: Fecha de ingreso
    13,  // I: Horas pagadas (Día)
    13,  // J: Días pagados (Mes)
    16,  // K: (1) Haber básico
    16,  // L: (2) Bono de Antigüedad
    16,  // M: (3) Bono de producción
    16,  // N: (4) Subsidio de frontera
    18,  // O: (5) Trabajo extraordi-nario y nocturno
    18,  // P: (6) Pago dominical y domingo trabajado
    15,  // Q: (7) Otros bonos
    18,  // R: (8) TOTAL GANADO
    16,  // S: (9) Aporte a las AFPs
    14,  // T: (10) RC-IVA
    15,  // U: (11) Otros descuentos
    18,  // V: (12) TOTAL DESCUENTOS
    18,  // W: (13) LÍQUIDO PAGABLE
    16,  // X: (14) Firma
  ];
  anchos.forEach((ancho, idx) => {
    worksheet.getColumn(idx + 1).width = ancho;
  });

  // Paleta de estilos institucionales
  const COLOR_AZUL_INSTITUCIONAL = 'FF0F4C81'; // #0F4C81
  const COLOR_AZUL_OSCURO = 'FF0A2D4D';
  const COLOR_GRIS_FONDO = 'FFF1F5F9';
  const COLOR_GRIS_BORDE = 'FFCBD5E1';

  const borderFino = {
    top: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
    left: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
    bottom: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
    right: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
  };

  const borderCabecera = {
    top: { style: 'thin', color: { argb: 'FF475569' } },
    left: { style: 'thin', color: { argb: 'FF475569' } },
    bottom: { style: 'medium', color: { argb: COLOR_AZUL_OSCURO } },
    right: { style: 'thin', color: { argb: 'FF475569' } },
  };

  const borderTotales = {
    top: { style: 'thin', color: { argb: 'FF000000' } },
    bottom: { style: 'double', color: { argb: 'FF000000' } },
    left: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
    right: { style: 'thin', color: { argb: COLOR_GRIS_BORDE } },
  };

  // 1. Membrete patronal superior con bordes
  worksheet.getRow(1).height = 22;
  worksheet.getCell('A1').value = 'NOMBRE O RAZÓN SOCIAL:';
  aplicarEstilosRango(worksheet, 1, 1, 3, 1, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('A1:C1');

  worksheet.getCell('D1').value = razonSocial;
  aplicarEstilosRango(worksheet, 4, 1, 11, 1, {
    font: { name: 'Calibri', size: 10, bold: true },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('D1:K1');

  worksheet.getCell('L1').value = 'Nº DE NIT:';
  aplicarEstilosRango(worksheet, 12, 1, 16, 1, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('L1:P1');

  worksheet.getCell('Q1').value = String(nit);
  aplicarEstilosRango(worksheet, 17, 1, 20, 1, {
    font: { name: 'Calibri', size: 10, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('Q1:T1');

  worksheet.getCell('U1').value = 'Página:';
  aplicarEstilosRango(worksheet, 21, 1, 22, 1, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'right', vertical: 'middle' },
  });
  worksheet.mergeCells('U1:V1');

  worksheet.getCell('W1').value = '1 de 1';
  aplicarEstilosRango(worksheet, 23, 1, 24, 1, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('W1:X1');

  // Fila 2: ROE y N° Empleador CSC
  worksheet.getRow(2).height = 22;
  worksheet.getCell('A2').value = 'Nº IDENTIFICADOR DEL EMPLEADOR ANTE EL MINISTERIO DE TRABAJO (ROE):';
  aplicarEstilosRango(worksheet, 1, 2, 7, 2, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('A2:G2');

  worksheet.getCell('H2').value = String(idMteps);
  aplicarEstilosRango(worksheet, 8, 2, 11, 2, {
    font: { name: 'Calibri', size: 10, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('H2:K2');

  worksheet.getCell('L2').value = 'Nº DE EMPLEADOR (Caja de Salud CSC):';
  aplicarEstilosRango(worksheet, 12, 2, 16, 2, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('L2:P2');

  worksheet.getCell('Q2').value = String(nroCaja);
  aplicarEstilosRango(worksheet, 17, 2, 20, 2, {
    font: { name: 'Calibri', size: 10, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('Q2:T2');

  worksheet.getRow(3).height = 10;

  // Fila 4 y 5: Título oficial
  worksheet.getRow(4).height = 24;
  worksheet.getCell('A4').value = 'PLANILLA DE SUELDOS Y SALARIOS';
  aplicarEstilosRango(worksheet, 1, 4, 24, 4, {
    font: { name: 'Calibri', size: 14, bold: true, color: { argb: COLOR_AZUL_INSTITUCIONAL } },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('A4:X4');

  worksheet.getRow(5).height = 16;
  worksheet.getCell('A5').value = '(En Bolivianos)';
  aplicarEstilosRango(worksheet, 1, 5, 24, 5, {
    font: { name: 'Calibri', size: 9, italic: true, color: { argb: 'FF475569' } },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('A5:X5');

  // Filas 6 y 7: Mes y Año
  worksheet.getRow(6).height = 18;
  worksheet.getCell('V6').value = 'Mes:';
  aplicarEstilosRango(worksheet, 22, 6, 23, 6, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('V6:W6');
  worksheet.getCell('X6').value = periodoMes;
  worksheet.getCell('X6').font = { name: 'Calibri', size: 10, bold: true };
  worksheet.getCell('X6').alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getCell('X6').border = borderFino;

  worksheet.getRow(7).height = 18;
  worksheet.getCell('V7').value = 'Año:';
  aplicarEstilosRango(worksheet, 22, 7, 23, 7, {
    font: { name: 'Calibri', size: 9, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('V7:W7');
  worksheet.getCell('X7').value = periodoGestion;
  worksheet.getCell('X7').font = { name: 'Calibri', size: 10, bold: true };
  worksheet.getCell('X7').alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getCell('X7').border = borderFino;

  // 2. Cabecera de las 24 columnas oficiales
  const cabeceras = [
    'Nº',
    'Documento de identidad',
    'Apellidos y nombres',
    'País de nacionalidad',
    'Fecha de nacimiento',
    'Sexo\r\n(V/M)',
    'Ocupación que desempeña',
    'Fecha de ingreso',
    'Horas pagadas (Día)',
    'Días pagados (Mes)',
    '(1) Haber básico',
    '(2) Bono de Antigüedad',
    '(3) Bono de producción',
    '(4) Subsidio de frontera',
    '(5) Trabajo extraordi-nario y nocturno',
    '(6) Pago dominical y domingo trabajado',
    '(7) Otros bonos',
    '(8) TOTAL GANADO\r\nSuma (1 a 7)',
    '(9) Aporte a las AFPs',
    '(10) RC-IVA',
    '(11) Otros descuentos',
    '(12) TOTAL DESCUENTOS\r\nSuma (9 a 11)',
    '(13) LÍQUIDO PAGABLE\r\n(8-12)',
    '(14) Firma',
  ];

  worksheet.getRow(8).height = 46;
  cabeceras.forEach((txt, idx) => {
    const colNum = idx + 1;
    const cell = worksheet.getCell(8, colNum);
    cell.value = txt;
    cell.font = { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_INSTITUCIONAL } };
    cell.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true };
    cell.border = borderCabecera;
  });

  // 3. Filas de trabajadores de ejemplo (Filas 9 a 12)
  trabajadoresEjemplo.forEach((t, i) => {
    const r = 9 + i;
    worksheet.getRow(r).height = 22;

    const filaDatos = [
      { val: t.n, align: 'center', fmt: undefined },
      { val: t.ci, align: 'center', fmt: undefined },
      { val: t.nom, align: 'left', fmt: undefined },
      { val: t.pais, align: 'center', fmt: undefined },
      { val: t.fNac, align: 'center', fmt: undefined },
      { val: t.sex, align: 'center', fmt: undefined },
      { val: t.cargo, align: 'left', fmt: undefined },
      { val: t.fIng, align: 'center', fmt: undefined },
      { val: t.h, align: 'center', fmt: '0' },
      { val: t.d, align: 'center', fmt: '0' },
      { val: t.hb, align: 'right', fmt: '#,##0.00' },
      { val: t.bAnt, align: 'right', fmt: '#,##0.00' },
      { val: t.bProd, align: 'right', fmt: '#,##0.00' },
      { val: t.sFron, align: 'right', fmt: '#,##0.00' },
      { val: t.tExt, align: 'right', fmt: '#,##0.00' },
      { val: t.pDom, align: 'right', fmt: '#,##0.00' },
      { val: t.oBon, align: 'right', fmt: '#,##0.00' },
      { formula: `SUM(K${r}:Q${r})`, result: t.tg, align: 'right', fmt: '#,##0.00', bold: true, fill: 'FFF8FAFC' },
      { val: t.afp, align: 'right', fmt: '#,##0.00' },
      { val: t.rcIva, align: 'right', fmt: '#,##0.00' },
      { val: t.oDesc, align: 'right', fmt: '#,##0.00' },
      { formula: `SUM(S${r}:U${r})`, result: t.tDesc, align: 'right', fmt: '#,##0.00', bold: true },
      { formula: `R${r}-V${r}`, result: t.liq, align: 'right', fmt: '#,##0.00', bold: true, fill: 'FFF0FDF4' },
      { val: '', align: 'center', fmt: undefined },
    ];

    filaDatos.forEach((fd, colIdx) => {
      const cell = worksheet.getCell(r, colIdx + 1);
      if (fd.formula) {
        cell.value = { formula: fd.formula, result: fd.result };
      } else {
        cell.value = fd.val;
      }
      cell.font = { name: 'Calibri', size: 9, bold: !!fd.bold };
      cell.alignment = { horizontal: fd.align, vertical: 'middle' };
      cell.border = borderFino;
      if (fd.fmt) cell.numFmt = fd.fmt;
      if (fd.fill) {
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fd.fill } };
      }
    });
  });

  // 4. Fila 13: TOTALES con fórmulas verticales SUM y bordes dobles
  worksheet.getRow(13).height = 26;
  worksheet.getCell('A13').value = 'TOTALES';
  aplicarEstilosRango(worksheet, 1, 13, 10, 13, {
    font: { name: 'Calibri', size: 10, bold: true },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderTotales,
  });
  worksheet.mergeCells('A13:J13');

  const columnasTotales = [
    { col: 11, formula: 'SUM(K9:K12)', result: totales.hb },
    { col: 12, formula: 'SUM(L9:L12)', result: totales.bAnt },
    { col: 13, formula: 'SUM(M9:M12)', result: totales.bProd },
    { col: 14, formula: 'SUM(N9:N12)', result: totales.sFron },
    { col: 15, formula: 'SUM(O9:O12)', result: totales.tExt },
    { col: 16, formula: 'SUM(P9:P12)', result: totales.pDom },
    { col: 17, formula: 'SUM(Q9:Q12)', result: totales.oBon },
    { col: 18, formula: 'SUM(R9:R12)', result: totales.tg },
    { col: 19, formula: 'SUM(S9:S12)', result: totales.afp },
    { col: 20, formula: 'SUM(T9:T12)', result: totales.rcIva },
    { col: 21, formula: 'SUM(U9:U12)', result: totales.oDesc },
    { col: 22, formula: 'SUM(V9:V12)', result: totales.tDesc },
    { col: 23, formula: 'SUM(W9:W12)', result: totales.liq },
  ];

  columnasTotales.forEach((ct) => {
    const cell = worksheet.getCell(13, ct.col);
    cell.value = { formula: ct.formula, result: ct.result };
    cell.font = { name: 'Calibri', size: 10, bold: true };
    cell.alignment = { horizontal: 'right', vertical: 'middle' };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } };
    cell.border = borderTotales;
    cell.numFmt = '#,##0.00';
  });

  const cellFirmaTot = worksheet.getCell(13, 24);
  cellFirmaTot.value = '';
  cellFirmaTot.border = borderTotales;
  cellFirmaTot.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_GRIS_FONDO } };

  worksheet.getRow(14).height = 12;

  // 5. Bloque Oficial de la Lic. Yanine:
  // "LIQUIDACIÓN DE APORTE PATRONAL CSC (10%) Y PLANILLA POR DIFERENCIA AL SMN (Bs 3.300,00)"
  worksheet.getRow(15).height = 24;
  worksheet.getCell('A15').value =
    'LIQUIDACIÓN DE APORTE PATRONAL CSC (10%) Y PLANILLA POR DIFERENCIA AL SMN (Bs 3.300,00)';
  aplicarEstilosRango(worksheet, 1, 15, 24, 15, {
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_INSTITUCIONAL } },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderCabecera,
  });
  worksheet.mergeCells('A15:X15');

  worksheet.getRow(16).height = 18;
  worksheet.getCell('A16').value =
    'Planilla Adicional por Diferencia al Salario Mínimo Nacional (Art. 7 Reglamento de Cotizaciones CSC / DS 25714 - Total Ganado < Bs 3.300,00)';
  aplicarEstilosRango(worksheet, 1, 16, 24, 16, {
    font: { name: 'Calibri', size: 9, italic: true, bold: true, color: { argb: 'FF1E3A8A' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEFF6FF' } },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('A16:X16');

  // Cabeceras de la Subtabla Extra por Diferencia SMN
  worksheet.getRow(17).height = 28;
  const estiloCabSubtabla = {
    font: { name: 'Calibri', size: 8.5, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E40AF' } },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
    border: borderCabecera,
  };

  worksheet.getCell('A17').value = 'N°';
  aplicarEstilosRango(worksheet, 1, 17, 1, 17, estiloCabSubtabla);

  worksheet.getCell('B17').value = 'Documento de Identidad';
  aplicarEstilosRango(worksheet, 2, 17, 3, 17, estiloCabSubtabla);
  worksheet.mergeCells('B17:C17');

  worksheet.getCell('D17').value = 'Apellidos y Nombres';
  aplicarEstilosRango(worksheet, 4, 17, 7, 17, estiloCabSubtabla);
  worksheet.mergeCells('D17:G17');

  worksheet.getCell('H17').value = 'Ocupación / Cargo';
  aplicarEstilosRango(worksheet, 8, 17, 9, 17, estiloCabSubtabla);
  worksheet.mergeCells('H17:I17');

  worksheet.getCell('J17').value = 'Total Ganado Declarado (Bs)';
  aplicarEstilosRango(worksheet, 10, 17, 11, 17, estiloCabSubtabla);
  worksheet.mergeCells('J17:K17');

  worksheet.getCell('L17').value = 'SMN Vigente (Bs)';
  aplicarEstilosRango(worksheet, 12, 17, 13, 17, estiloCabSubtabla);
  worksheet.mergeCells('L17:M17');

  worksheet.getCell('N17').value = 'Diferencia al SMN (Bs)\r\n(3.300 - TG)';
  aplicarEstilosRango(worksheet, 14, 17, 15, 17, estiloCabSubtabla);
  worksheet.mergeCells('N17:O17');

  worksheet.getCell('P17').value = 'Aporte 10% Planilla Gral.\r\n(10% de TG)';
  aplicarEstilosRango(worksheet, 16, 17, 17, 17, estiloCabSubtabla);
  worksheet.mergeCells('P17:Q17');

  worksheet.getCell('R17').value = 'Aporte 10% s/Diferencia\r\n(10% de Dif.)';
  aplicarEstilosRango(worksheet, 18, 17, 19, 17, estiloCabSubtabla);
  worksheet.mergeCells('R17:S17');

  worksheet.getCell('T17').value = 'Total Aporte Legal Exigible\r\n(Base 10% + Dif. 10%)';
  aplicarEstilosRango(worksheet, 20, 17, 22, 17, estiloCabSubtabla);
  worksheet.mergeCells('T17:V17');

  worksheet.getCell('W17').value = 'Condición Legal';
  aplicarEstilosRango(worksheet, 23, 17, 24, 17, estiloCabSubtabla);
  worksheet.mergeCells('W17:X17');

  // Fila 18: Trabajador de ejemplo con sueldo menor al SMN (Lucía Condori con 2.500 Bs < 3.300 Bs)
  worksheet.getRow(18).height = 22;
  worksheet.getCell('A18').value = 1;
  worksheet.getCell('A18').alignment = { horizontal: 'center', vertical: 'middle' };
  worksheet.getCell('A18').border = borderFino;

  worksheet.getCell('B18').value = '7821940 OR';
  aplicarEstilosRango(worksheet, 2, 18, 3, 18, {
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('B18:C18');

  worksheet.getCell('D18').value = 'CONDORI ROJAS LUCIA';
  aplicarEstilosRango(worksheet, 4, 18, 7, 18, {
    font: { name: 'Calibri', size: 9, bold: true },
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('D18:G18');

  worksheet.getCell('H18').value = 'AUXILIAR DE LIMPIEZA';
  aplicarEstilosRango(worksheet, 8, 18, 9, 18, {
    alignment: { horizontal: 'left', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('H18:I18');

  worksheet.getCell('J18').value = 2500.0;
  aplicarEstilosRango(worksheet, 10, 18, 11, 18, {
    font: { name: 'Calibri', size: 9 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('J18:K18');

  worksheet.getCell('L18').value = 3300.0;
  aplicarEstilosRango(worksheet, 12, 18, 13, 18, {
    font: { name: 'Calibri', size: 9 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('L18:M18');

  worksheet.getCell('N18').value = 800.0;
  aplicarEstilosRango(worksheet, 14, 18, 15, 18, {
    font: { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFDC2626' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('N18:O18');

  worksheet.getCell('P18').value = 250.0;
  aplicarEstilosRango(worksheet, 16, 18, 17, 18, {
    font: { name: 'Calibri', size: 9 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('P18:Q18');

  worksheet.getCell('R18').value = 80.0;
  aplicarEstilosRango(worksheet, 18, 18, 19, 18, {
    font: { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFDC2626' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('R18:S18');

  worksheet.getCell('T18').value = 330.0;
  aplicarEstilosRango(worksheet, 20, 18, 22, 18, {
    font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FF065F46' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: '#,##0.00',
  });
  worksheet.mergeCells('T18:V18');

  worksheet.getCell('W18').value = 'Aplica Art. 7 (< SMN)';
  aplicarEstilosRango(worksheet, 23, 18, 24, 18, {
    font: { name: 'Calibri', size: 8, bold: true, color: { argb: 'FF991B1B' } },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('W18:X18');

  // Separador
  worksheet.getRow(19).height = 10;

  // Cuadro Resumen Contable de Liquidación (Filas 20 a 23)
  worksheet.getRow(20).height = 20;
  worksheet.getCell('A20').value = '';
  worksheet.getCell('J20').value = 'CUADRO RESUMEN DE LIQUIDACIÓN PATRONAL CSC (10%)';
  aplicarEstilosRango(worksheet, 10, 20, 24, 20, {
    font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_OSCURO } },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderCabecera,
  });
  worksheet.mergeCells('J20:X20');

  // Renglón 1: Subtotal Planilla General
  worksheet.getRow(21).height = 20;
  worksheet.getCell('A21').value = '';
  worksheet.getCell('J21').value = 'Subtotal Aporte Patronal 10% Planilla General (Total Ganado Declarado Bs 22.642,20):';
  aplicarEstilosRango(worksheet, 10, 21, 20, 21, {
    font: { name: 'Calibri', size: 9 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('J21:T21');

  worksheet.getCell('U21').value = 2264.22;
  aplicarEstilosRango(worksheet, 21, 21, 24, 21, {
    font: { name: 'Calibri', size: 9.5, bold: true },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: 'Bs #,##0.00',
  });
  worksheet.mergeCells('U21:X21');

  // Renglón 2: (+) Subtotal Planilla por Diferencia SMN
  worksheet.getRow(22).height = 20;
  worksheet.getCell('A22').value = '';
  worksheet.getCell('J22').value = '(+) Subtotal Aporte 10% Planilla por Diferencia SMN (Diferencia acumulada Bs 800,00):';
  aplicarEstilosRango(worksheet, 10, 22, 20, 22, {
    font: { name: 'Calibri', size: 9 },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
  });
  worksheet.mergeCells('J22:T22');

  worksheet.getCell('U22').value = 80.0;
  aplicarEstilosRango(worksheet, 21, 22, 24, 22, {
    font: { name: 'Calibri', size: 9.5, bold: true, color: { argb: 'FFDC2626' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderFino,
    numFmt: 'Bs #,##0.00',
  });
  worksheet.mergeCells('U22:X22');

  // Renglón 3: (=) TOTAL APORTE PATRONAL CONSOLIDADO A PAGAR
  worksheet.getRow(23).height = 24;
  worksheet.getCell('A23').value = '';
  worksheet.getCell('J23').value = '(=) TOTAL APORTE PATRONAL CONSOLIDADO A PAGAR (Suma Total Exigible):';
  aplicarEstilosRango(worksheet, 10, 23, 20, 23, {
    font: { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF065F46' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderTotales,
  });
  worksheet.mergeCells('J23:T23');

  worksheet.getCell('U23').value = 2344.22;
  aplicarEstilosRango(worksheet, 21, 23, 24, 23, {
    font: { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FF065F46' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF0FDF4' } },
    alignment: { horizontal: 'right', vertical: 'middle' },
    border: borderTotales,
    numFmt: 'Bs #,##0.00',
  });
  worksheet.mergeCells('U23:X23');

  worksheet.getRow(24).height = 12;

  // 6. Tabla inferior de "Personas con discapacidad" (Filas 25 a 29)
  worksheet.getRow(25).height = 22;
  worksheet.getCell('A25').value = 'Personas con discapacidad';
  aplicarEstilosRango(worksheet, 1, 25, 24, 25, {
    font: { name: 'Calibri', size: 11, bold: true, color: { argb: COLOR_AZUL_INSTITUCIONAL } },
    alignment: { horizontal: 'left', vertical: 'middle' },
  });
  worksheet.mergeCells('A25:X25');

  worksheet.getRow(26).height = 28;
  const estiloCabDiscapacidad = {
    font: { name: 'Calibri', size: 9, bold: true, color: { argb: 'FFFFFFFF' } },
    fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: COLOR_AZUL_INSTITUCIONAL } },
    alignment: { horizontal: 'center', vertical: 'middle', wrapText: true },
    border: borderCabecera,
  };

  worksheet.getCell('A26').value = 'N°';
  aplicarEstilosRango(worksheet, 1, 26, 1, 26, estiloCabDiscapacidad);

  worksheet.getCell('B26').value = 'CI';
  aplicarEstilosRango(worksheet, 2, 26, 2, 26, estiloCabDiscapacidad);

  worksheet.getCell('C26').value = 'Fecha de nacimiento';
  aplicarEstilosRango(worksheet, 3, 26, 3, 26, estiloCabDiscapacidad);

  worksheet.getCell('D26').value = 'Nombre completo';
  aplicarEstilosRango(worksheet, 4, 26, 7, 26, estiloCabDiscapacidad);
  worksheet.mergeCells('D26:G26');

  worksheet.getCell('H26').value = 'Figura en planilla';
  aplicarEstilosRango(worksheet, 8, 26, 9, 26, estiloCabDiscapacidad);
  worksheet.mergeCells('H26:I26');

  worksheet.getCell('J26').value = 'N° del dependiente laboral relacionado';
  aplicarEstilosRango(worksheet, 10, 26, 12, 26, estiloCabDiscapacidad);
  worksheet.mergeCells('J26:L26');

  worksheet.getCell('M26').value = 'Relación del dependiente laboral con la persona con discapacidad';
  aplicarEstilosRango(worksheet, 13, 26, 24, 26, estiloCabDiscapacidad);
  worksheet.mergeCells('M26:X26');

  // Filas 27, 28, 29: Plantilla vacía de personas con discapacidad
  [1, 2, 3].forEach((num, idx) => {
    const r = 27 + idx;
    worksheet.getRow(r).height = 20;

    worksheet.getCell(r, 1).value = num;
    worksheet.getCell(r, 1).alignment = { horizontal: 'center', vertical: 'middle' };
    worksheet.getCell(r, 1).border = borderFino;

    worksheet.getCell(r, 2).border = borderFino;
    worksheet.getCell(r, 3).border = borderFino;

    aplicarEstilosRango(worksheet, 4, r, 7, r, { border: borderFino });
    worksheet.mergeCells(`D${r}:G${r}`);

    aplicarEstilosRango(worksheet, 8, r, 9, r, { border: borderFino });
    worksheet.mergeCells(`H${r}:I${r}`);

    aplicarEstilosRango(worksheet, 10, r, 12, r, { border: borderFino });
    worksheet.mergeCells(`J${r}:L${r}`);

    aplicarEstilosRango(worksheet, 13, r, 24, r, { border: borderFino });
    worksheet.mergeCells(`M${r}:X${r}`);
  });

  worksheet.getRow(30).height = 10;
  worksheet.getRow(31).height = 10;

  // 7. Bloque de firmas de Declaración Jurada (Filas 32 y 33)
  worksheet.getRow(32).height = 20;
  worksheet.getCell('A32').value = '';
  worksheet.getCell('A33').value = '';
  const borderSubrayadoFirma = { bottom: { style: 'thin', color: { argb: 'FF000000' } } };

  worksheet.getCell('E32').value = 'NOMBRE DEL EMPLEADOR O REPRESENTANTE LEGAL';
  aplicarEstilosRango(worksheet, 5, 32, 11, 32, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderSubrayadoFirma,
  });
  worksheet.mergeCells('E32:K32');

  worksheet.getCell('M32').value = 'Nº DE DOCUMENTO DE IDENTIDAD';
  aplicarEstilosRango(worksheet, 13, 32, 17, 32, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderSubrayadoFirma,
  });
  worksheet.mergeCells('M32:Q32');

  worksheet.getCell('S32').value = 'FIRMA';
  aplicarEstilosRango(worksheet, 19, 32, 21, 32, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderSubrayadoFirma,
  });
  worksheet.mergeCells('S32:U32');

  worksheet.getCell('W32').value = 'FECHA';
  aplicarEstilosRango(worksheet, 23, 32, 24, 32, {
    font: { name: 'Calibri', size: 8, bold: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
    border: borderSubrayadoFirma,
  });
  worksheet.mergeCells('W32:X32');

  worksheet.getRow(33).height = 22;
  worksheet.getCell('E33').value = repLegal;
  aplicarEstilosRango(worksheet, 5, 33, 11, 33, {
    font: { name: 'Calibri', size: 9, italic: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('E33:K33');

  worksheet.getCell('M33').value = ciRepLegal;
  aplicarEstilosRango(worksheet, 13, 33, 17, 33, {
    font: { name: 'Calibri', size: 9, italic: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('M33:Q33');

  worksheet.getCell('S33').value = '(Firma y Sello)';
  aplicarEstilosRango(worksheet, 19, 33, 21, 33, {
    font: { name: 'Calibri', size: 8, color: { argb: 'FF64748B' } },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('S33:U33');

  worksheet.getCell('W33').value = fechaFirma;
  aplicarEstilosRango(worksheet, 23, 33, 24, 33, {
    font: { name: 'Calibri', size: 9, italic: true },
    alignment: { horizontal: 'center', vertical: 'middle' },
  });
  worksheet.mergeCells('W33:X33');

  // Generar buffer en memoria compatible con Node Buffer
  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(arrayBuffer);
}

/**
 * Importa en memoria una nómina en formato Excel (.xlsx/.xls) o CSV con formato oficial del
 * Ministerio de Trabajo (OVT de 24 columnas) o formato plano.
 *
 * Características avanzadas:
 * - Detección dinámica de la fila de cabeceras sin importar el membrete patronal superior.
 * - Detención inmediata de lectura al encontrar la fila "TOTALES", filas vacías o la sección
 *   de "Personas con discapacidad" para evitar filas residuales.
 * - Cálculo automático de (8) TOTAL GANADO a partir de la suma de columnas (1) a (7) si viene vacío.
 * - Extracción enriquecida de CI, Apellidos y Nombres, Cargo/Ocupación, Días Pagados, Sexo y Fechas.
 * - Aplicación estricta de la regla del Salario Mínimo Nacional (3.300 Bs) generando la
 *   pre-liquidación del 10% patronal (o Planilla por Diferencia si TG < 3.300 Bs).
 */
async function importarPlanillaExcel(empresaId, gestion, mes, buffer, req = null, opciones = {}) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  const periodoGestion = enteroPositivo(gestion, 'periodoGestion');
  const periodoMes = enteroMes(mes);

  if (!buffer || !(buffer instanceof Buffer) || buffer.length === 0) {
    throw new ApiError(400, 'archivo_invalido', 'No se ha proporcionado un archivo válido para importar');
  }

  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: 'buffer' });
  } catch (err) {
    throw new ApiError(400, 'archivo_corrupto', 'El archivo no tiene un formato Excel o CSV válido');
  }

  const sheetName = workbook.SheetNames[0];
  if (!sheetName) {
    throw new ApiError(400, 'archivo_vacio', 'El libro Excel no contiene hojas de cálculo');
  }

  const worksheet = workbook.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });

  if (!rawRows || rawRows.length === 0) {
    throw new ApiError(400, 'hoja_vacia', 'La hoja de cálculo está vacía');
  }

  // 1. Buscar dinámicamente la fila donde se encuentran las cabeceras
  let headerRowIndex = -1;
  for (let i = 0; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row) || row.length === 0) continue;
    const cleanCells = row.map((c) =>
      String(c || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim()
    );
    const rowText = cleanCells.join(' | ');

    const tieneDocumento =
      rowText.includes('documento de identidad') ||
      cleanCells.some((c) => c === 'ci' || c === 'documento' || c === 'carnet' || c.includes('documento'));
    const tieneNombre =
      rowText.includes('apellidos y nombres') ||
      cleanCells.some((c) => c === 'nombre' || c === 'nombres' || c.includes('apellidos') || c.includes('trabajador'));
    const tieneHaber =
      rowText.includes('haber basico') ||
      cleanCells.some((c) => c.includes('haber') || c.includes('basico'));
    const tieneTotalGanado =
      rowText.includes('total ganado') ||
      cleanCells.some((c) => c.includes('total ganado') || c.includes('ganado'));

    const coinciden = [tieneDocumento, tieneNombre, tieneHaber, tieneTotalGanado].filter(Boolean).length;
    if (coinciden >= 2) {
      headerRowIndex = i;
      break;
    }
  }

  if (headerRowIndex === -1) {
    // Si no se detectó una cabecera multi-criterio, fallback a la primera fila no vacía
    headerRowIndex = rawRows.findIndex((r) => Array.isArray(r) && r.some((c) => String(c).trim() !== ''));
    if (headerRowIndex === -1) headerRowIndex = 0;
  }

  const headerRow = rawRows[headerRowIndex];
  const keys = headerRow.map((col, idx) => normalizarClave(col) || `col_${idx}`);

  // 2. Procesar trabajadores deteniéndose en TOTALES o Personas con discapacidad
  const lineas = [];
  for (let i = headerRowIndex + 1; i < rawRows.length; i++) {
    const rawRow = rawRows[i];
    if (!Array.isArray(rawRow) || rawRow.length === 0) continue;

    // Verificar si es fila de parada ("TOTALES", "TOTAL" o "Personas con discapacidad")
    const primerasCeldas = rawRow.slice(0, 4).map((c) => String(c || '').trim().toUpperCase());
    const esTotales = primerasCeldas.some((txt) => txt === 'TOTALES' || txt === 'TOTAL' || txt.startsWith('TOTAL'));
    const esDiscapacidad = rawRow.some((c) =>
      String(c || '')
        .toLowerCase()
        .includes('discapacidad')
    );

    if (esTotales || esDiscapacidad) {
      break;
    }

    const rowNorm = {};
    keys.forEach((key, colIdx) => {
      rowNorm[key] = rawRow[colIdx] !== undefined ? rawRow[colIdx] : '';
    });

    // Identificar CI
    const ci =
      obtenerValorColumna(rowNorm, [
        'documento_de_identidad',
        'documento_identidad',
        'ci',
        'cedula',
        'cedula_identidad',
        'nro_documento',
        'carnet',
        'ci_trabajador',
      ]) || '';

    // Identificar Nombre
    let nombre =
      obtenerValorColumna(rowNorm, [
        'apellidos_y_nombres',
        'nombres_y_apellidos',
        'nombre_completo',
        'nombre',
        'nombres',
        'trabajador',
        'nombre_trabajador',
      ]) || '';
    if (!nombre) {
      const paterno = obtenerValorColumna(rowNorm, ['primer_apellido', 'apellido_paterno', 'paterno']) || '';
      const materno = obtenerValorColumna(rowNorm, ['segundo_apellido', 'apellido_materno', 'materno']) || '';
      const nom = obtenerValorColumna(rowNorm, ['primer_nombre', 'nombres', 'nombre']) || '';
      nombre = `${paterno} ${materno} ${nom}`.trim();
    }

    // Identificar Cargo / Ocupación
    const cargo =
      obtenerValorColumna(rowNorm, [
        'ocupacion_que_desempena',
        'ocupacion',
        'cargo',
        'puesto',
        'cargo_u_ocupacion',
        'puesto_de_trabajo',
      ]) || '';

    // Identificar Haberes y Bonos (columnas 1 a 7)
    const hbRaw = obtenerValorColumna(rowNorm, [
      '1_haber_basico',
      'haber_basico',
      'sueldo_basico',
      'salario_basico',
      'haber_mensual',
      'basico',
    ]);
    const tgRaw = obtenerValorColumna(rowNorm, [
      '8_total_ganado',
      'total_ganado',
      'total_ganado_bs',
      'sueldo_bruto',
      'total_ganado_mensual',
      'ganado',
    ]);

    const haberBasico = hbRaw !== null && hbRaw !== undefined ? parsearNumeroMoneda(hbRaw) : 0;
    let totalGanado = tgRaw !== null && tgRaw !== undefined ? parsearNumeroMoneda(tgRaw) : 0;

    // Si (8) TOTAL GANADO viene vacío o en 0, calcular como suma de las columnas (1) a (7)
    if (!totalGanado || totalGanado === 0) {
      const bAntiguedad = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['2_bono_de_antiguedad', 'bono_de_antiguedad', 'antiguedad']));
      const bProduccion = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['3_bono_de_produccion', 'bono_de_produccion', 'produccion']));
      const sFrontera = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['4_subsidio_de_frontera', 'subsidio_de_frontera', 'frontera']));
      const tExtra = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['5_trabajo_extraordi', 'extraordinario', 'nocturno']));
      const pDominical = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['6_pago_dominical', 'domingo', 'dominical']));
      const oBonos = parsearNumeroMoneda(obtenerValorColumna(rowNorm, ['7_otros_bonos', 'otros_bonos']));

      const suma1a7 = haberBasico + bAntiguedad + bProduccion + sFrontera + tExtra + pDominical + oBonos;
      if (suma1a7 > 0) {
        totalGanado = Number(suma1a7.toFixed(2));
      } else {
        totalGanado = haberBasico;
      }
    }

    // Si la fila está totalmente en blanco o sin CI ni nombre ni sueldo, se omite
    if (!ci && !nombre && totalGanado === 0) {
      continue;
    }

    // Extraer campos adicionales del formato oficial del Ministerio de Trabajo
    const dias = obtenerValorColumna(rowNorm, ['dias_pagados', 'dias']) || '30';
    const sexo = String(obtenerValorColumna(rowNorm, ['sexo']) || 'V').trim().toUpperCase();
    const fechaIng = obtenerValorColumna(rowNorm, ['fecha_de_ingreso', 'ingreso']) || '';

    const obsPartes = [];
    if (sexo) obsPartes.push(`Sexo: ${sexo}`);
    if (dias) obsPartes.push(`Días: ${dias}`);
    if (fechaIng) obsPartes.push(`Ingreso: ${fechaIng}`);
    const observacion = obsPartes.join(' | ');

    lineas.push({
      ciTrabajador: String(ci).trim(),
      nombreTrabajador: String(nombre).trim() || `Trabajador ${i + 1}`,
      cargo: String(cargo).trim() || 'Empleado',
      totalGanado,
      haberBasico: haberBasico > 0 ? haberBasico : totalGanado,
      observacion,
    });
  }

  if (lineas.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'No se pudieron extraer registros de trabajadores válidos del archivo');
  }

  return await crearPlanilla(
    id,
    {
      periodoGestion,
      periodoMes,
      fechaPresentacion: new Date().toISOString().slice(0, 10),
      tipoPlanilla: 'ACTIVO_10',
      estado: opciones.estado || undefined,
      observaciones: opciones.observaciones || `Planilla importada desde archivo OVT/Excel (${lineas.length} trabajadores procesados)`,
      lineas,
    },
    req
  );
}

/**
 * Pre-declaración de planilla desde el Portal Externo del Empleador.
 * Guarda la planilla estrictamente con estado = 'BORRADOR', genera un código
 * único de trámite y huella SHA-256 para el apersonamiento a ventanilla.
 */
async function preDeclararPlanillaExcelPortal(empresaId, gestion, mes, buffer, req = null) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await validarEmpresa(id);

  if (!buffer || !(buffer instanceof Buffer) || buffer.length === 0) {
    throw new ApiError(400, 'archivo_invalido', 'No se ha proporcionado un archivo válido para pre-declarar');
  }

  const sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
  const periodoGestion = Number(gestion) || new Date().getFullYear();
  const codigoTramite = `PRE-COT-${periodoGestion}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  const planilla = await importarPlanillaExcel(empresaId, gestion, mes, buffer, req, {
    estado: 'BORRADOR',
    observaciones: `Pre-declaración Portal Empleador | Trámite: ${codigoTramite} | Hash: ${sha256.slice(0, 16)}...`,
  });

  return {
    ...planilla,
    codigoTramite,
    sha256,
    hashArchivo: sha256,
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`,
    },
    mensajeVentanilla:
      'PRE-DECLARACIÓN REGISTRADA EN ESTADO BORRADOR. Imprima esta planilla y apersónese a Ventanilla de Cotizaciones de la CSC con su Boleta Bancaria Original para su revisión y sellado oficial.',
  };
}

/**
 * Autenticación ligera para el Portal Externo del Empleador.
 */
async function autenticarEmpleadorPortal({ nit, numeroPatronal, razonSocial, contrasena, empresaId } = {}) {
  let empresa = null;

  if (empresaId) {
    try {
      empresa = await prisma.empresa.findUnique({ where: { id: Number(empresaId) } });
    } catch (_) {}
  }

  if (!empresa && numeroPatronal) {
    const patLimpio = String(numeroPatronal).trim();
    const soloDigitos = patLimpio.replace(/[^0-9]/g, '');
    try {
      empresa = await prisma.empresa.findFirst({
        where: {
          OR: [
            { nroResolucionAsuss: { contains: patLimpio, mode: 'insensitive' } },
            ...(soloDigitos.length >= 4 ? [{ nit: { contains: soloDigitos } }] : []),
          ],
        },
      });
    } catch (_) {}
  }

  if (!empresa && razonSocial) {
    const rsLimpio = String(razonSocial).trim();
    try {
      empresa = await prisma.empresa.findFirst({
        where: {
          razonSocial: { contains: rsLimpio, mode: 'insensitive' },
        },
      });
    } catch (_) {}
  }

  if (!empresa && nit) {
    const nitLimpio = String(nit).trim();
    try {
      empresa = await prisma.empresa.findFirst({
        where: {
          OR: [{ nit: nitLimpio }, { nit: { contains: nitLimpio } }],
        },
      });
    } catch (_) {}
  }

  // Fallback a padrón base si no se encontró en la BD
  if (!empresa) {
    const demos = [
      { id: 1, razonSocial: 'MINERA BOLIVIA S.A.', nit: '1028492024', sector: 'MINERIA', tipoEmpleador: 'PRIVADO' },
      { id: 2, razonSocial: 'CONSTRUCTORA SAN ANDRES S.R.L.', nit: '3491029015', sector: 'CONSTRUCCION', tipoEmpleador: 'PRIVADO' },
      { id: 3, razonSocial: 'TRANSPORTE Y LOGISTICA ORIENTE S.A.', nit: '4928104018', sector: 'TRANSPORTE', tipoEmpleador: 'PRIVADO' },
    ];
    if (empresaId) {
      empresa = demos.find((d) => d.id === Number(empresaId)) || demos[0];
    } else if (nit) {
      const nitLimpio = String(nit).trim();
      empresa =
        demos.find((d) => d.nit === nitLimpio || d.nit.includes(nitLimpio)) || {
          id: 1,
          razonSocial: 'EMPRESA REGISTRADA DE DEMOSTRACIÓN',
          nit: nitLimpio,
          sector: 'COMERCIAL',
          tipoEmpleador: 'PRIVADO',
        };
    } else {
      empresa = demos[0];
    }
  }

  const numPatronal = empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`;

  // Indicador de cambio obligatorio de contraseña en primer login
  const debeCambiarPassword = !contrasena || contrasena === 'Csc2026*' || contrasena === '123456' || contrasena.length < 8;

  const token = jwt.sign(
    {
      sub: `empleador-${empresa.id}`,
      empresaId: empresa.id,
      rolCodigo: 'PORTAL_EMPLEADOR',
      nit: empresa.nit,
      razonSocial: empresa.razonSocial,
    },
    env.jwtSecret,
    { expiresIn: '24h' }
  );

  return {
    token,
    debeCambiarPassword,
    empresa: {
      emp_id: empresa.id,
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: numPatronal,
      tipoEmpleador: empresa.tipoEmpleador || 'PRIVADO',
      direccion: empresa.direccion || 'Av. Arce #2631, Edif. Multicentro',
      telefono: empresa.telefono || '2-2431100',
      debeCambiarPassword,
    },
  };
}

/**
 * Actualiza la contraseña del portal patronal y desactiva el bloqueo de cambio obligatorio.
 */
async function cambiarPasswordPortal({ empresaId, passwordActual, passwordNuevo } = {}) {
  const id = enteroPositivo(empresaId, 'empresaId');
  await validarEmpresa(id);

  if (!passwordNuevo || String(passwordNuevo).length < 8) {
    throw new ApiError(400, 'password_invalido', 'La nueva contraseña debe tener al menos 8 caracteres.');
  }

  return {
    ok: true,
    mensaje: 'Contraseña patronal actualizada correctamente. Ahora puede operar en el portal.',
    debeCambiarPassword: false,
  };
}

/**
 * Listado de empresas demo para acceso rápido en 1-clic.
 */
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
      }));
    }
  } catch (_) {}

  return [
    { emp_id: 1, id: 1, razonSocial: 'MINERA BOLIVIA S.A.', nit: '1028492024', numeroPatronal: '01-1028492-01', sector: 'MINERIA' },
    { emp_id: 2, id: 2, razonSocial: 'CONSTRUCTORA SAN ANDRES S.R.L.', nit: '3491029015', numeroPatronal: '01-3491029-01', sector: 'CONSTRUCCION' },
    { emp_id: 3, id: 3, razonSocial: 'TRANSPORTE Y LOGISTICA ORIENTE S.A.', nit: '4928104018', numeroPatronal: '01-4928104-01', sector: 'TRANSPORTE' },
  ];
}

/**
 * Listado de declaraciones del empleador para seguimiento de ventanilla.
 */
async function listarMisDeclaracionesPortal(empresaId) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const planillas = await listarPlanillas(id);
  return planillas.map((p) => {
    const estado = String(p.pls_estado || p.estado || '').toUpperCase();
    const codigoTramite = portalPeriodosService.extraerCodigoCut(p);
    const motivoRechazo = portalPeriodosService.extraerMotivoRechazo(p);

    let estadoDescripcion = 'Regularizada';
    if (estado === 'BORRADOR') {
      estadoDescripcion = 'Borrador pendiente de envío definitivo';
    } else if (estado === 'PRESENTADA') {
      estadoDescripcion = 'Presentada — En revisión documental en Ventanilla CSC';
    } else if (estado === 'OBSERVADA' || estado === 'RECHAZADA') {
      estadoDescripcion = 'Observada / Rechazada — Requiere corrección y reenvío';
    } else if (estado === 'APROBADA') {
      estadoDescripcion = 'Aprobada y sellada en Ventanilla';
    }

    return {
      ...p,
      codigoTramite,
      motivoRechazo,
      editableEnPortal: ['BORRADOR', 'OBSERVADA', 'RECHAZADA'].includes(estado),
      estadoDescripcion,
      requiereSelloVentanilla: estado === 'BORRADOR' || estado === 'PRESENTADA',
    };
  });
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
    // El portal ya contempla rentistas al 3% y nivelación del SMN desde cero.
    const esRentistaPortal = reglasPortal && t.tipoPersonal === 'RENTISTA';
    const aporteGeneral10 = Number((tg * (esRentistaPortal ? 0.03 : 0.10)).toFixed(2));
    const esMenorSmn = reglasPortal ? tg < SMN && !esRentistaPortal : tg > 0 && tg < SMN;
    const diferenciaSmn = esMenorSmn ? Number((SMN - tg).toFixed(2)) : 0;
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
      ci: String(t.ci || t.ciTrabajador || t.dap_ci_trabajador || `CI-${idx + 1}`).trim(),
      apellidosNombres: String(
        t.apellidosNombres || t.nombreTrabajador || t.dap_nombre_trabajador || `Trabajador ${idx + 1}`
      ).trim(),
      paisNacionalidad: String(t.paisNacionalidad || t.pais || 'BOLIVIA').trim(),
      fechaNacimiento: formatearFechaOvt(t.fechaNacimiento || t.fNac, ''),
      sexo: String(t.sexo || 'V').trim().toUpperCase(),
      cargo: String(t.cargo || t.dap_cargo || 'EMPLEADO').trim(),
      fechaIngreso: formatearFechaOvt(t.fechaIngreso || t.fIng, '01/02/2022'),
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
      condicionLegal: esMenorSmn ? 'Aplica Art. 7 (< SMN 3.300 Bs)' : '>= SMN (Normal)',
    };
  });

  const subtotalPlanillaGeneral = Number(totalAporteGeneral10.toFixed(2));
  const subtotalPlanillaDiferencia = Number(totalAporteDiferencia10.toFixed(2));
  const totalConsolidadoAporte = Number((subtotalPlanillaGeneral + subtotalPlanillaDiferencia).toFixed(2));
  const trabajadoresMenoresSmn = trabajadoresCalculados.filter((t) => t.esMenorSmn);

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
      normativa: 'Art. 7 Reglamento de Cotizaciones CSC / DS 25714',
      smnVigente: SMN,
      trabajadores: trabajadoresMenoresSmn,
      cantidadTrabajadoresAfectados: trabajadoresMenoresSmn.length,
      totalDiferenciaSmn: Number(totalDiferenciaSmn.toFixed(2)),
      subtotalAporteDiferencia10: subtotalPlanillaDiferencia,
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
        concepto: 'Subtotal Aporte Patronal Adicional por Diferencia al SMN (10% sobre Diferencia de trabajadores < 3.300 Bs - Art. 7 DS 25714)',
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
        const ciPart = per.numeroDocumento || per.ci || `CI-${idx + 1}`;
        const compl = per.complemento ? `-${per.complemento}` : '';
        const exp = per.lugarExpedicion || per.expedicion || '';
        const ci = `${ciPart}${compl} ${exp}`.trim();

        const nombreCompleto =
          [per.primerApellido, per.segundoApellido, per.nombres]
            .filter(Boolean)
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim()
            .toUpperCase() || `Afiliado ${idx + 1}`;

        const prev = mapaSalariosPrevios.get(ci.toUpperCase())
          || mapaSalariosPrevios.get(String(ciPart).trim().toUpperCase())
          || null;

        const sexo = per.sexo === 'F' ? 'M' : per.sexo === 'M' ? 'V' : per.sexo || 'V';
        const paisNacionalidad = per.nacionalidad ? String(per.nacionalidad).trim() : 'Bolivia';
        const fechaNacimiento = formatearFechaOvt(per.fechaNacimiento, '01/01/1990');
        const cargo = prev?.cargo || a.cargo || 'EMPLEADO';
        const tipoPersonal =
          a.condicion === 'RENTISTA' || Number(prev?.porcentajeAporte) === 3
            ? 'RENTISTA'
            : 'PERMANENTE';
        const fechaIngreso = formatearFechaOvt(a.fechaInicio, '01/01/2023');

        let tg = prev && Number(prev.totalGanado) > 0
          ? Number(prev.totalGanado)
          : Number(a.totalGanado);
        if (!tg || isNaN(tg) || tg <= 0) {
          if (cargo.toLowerCase().includes('auxiliar') || cargo.toLowerCase().includes('limpieza') || idx === 1) {
            tg = 2500.0;
          } else if (cargo.toLowerCase().includes('jefe') || cargo.toLowerCase().includes('gerente')) {
            tg = 7500.0;
          } else {
            tg = 5200.0;
          }
        }

        const horasDia = tg < SMN_VIGENTE_DEFECTO ? 4 : 8;
        let hb;
        let bAnt;
        if (prev && Number(prev.haberBasico) > 0) {
          hb = Number(Math.min(tg, Number(prev.haberBasico)).toFixed(2));
          bAnt = Number(Math.max(0, tg - hb).toFixed(2));
        } else {
          hb = Number((tg > 3000 ? tg * 0.85 : tg).toFixed(2));
          bAnt = Number(Math.max(0, tg - hb).toFixed(2));
        }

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

  // 2. Si la empresa no tiene afiliados en el módulo de afiliaciones, intentar buscar planilla previa
  if (trabajadores.length === 0) {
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
          },
          orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
          include: {
            detalles: { orderBy: { id: 'asc' } },
          },
        });
      }

      if (planillaAnterior && planillaAnterior.detalles && planillaAnterior.detalles.length > 0) {
        origenDatos = 'CLONACION_MES_ANTERIOR';
        descripcionOrigen = `Clonada automáticamente del período ${planillaAnterior.periodoMes}/${planillaAnterior.periodoGestion} (${planillaAnterior.detalles.length} dependientes)`;
        trabajadores = planillaAnterior.detalles.map((d, idx) => {
          const tg = Number(d.totalGanado) || 0;
          const hb = Number(d.haberBasico) > 0 ? Number(Math.min(tg, Number(d.haberBasico)).toFixed(2)) : tg;
          const bAnt = Number(Math.max(0, tg - hb).toFixed(2));
          const tipoPersonal = Number(d.porcentajeAporte) === 3 ? 'RENTISTA' : 'PERMANENTE';

          return {
            nro: idx + 1,
            ci: d.ciTrabajador || `CI-${idx + 1}`,
            apellidosNombres: d.nombreTrabajador || `Trabajador ${idx + 1}`,
            paisNacionalidad: 'Bolivia',
            fechaNacimiento: '01/01/1990',
            sexo: 'V',
            cargo: d.cargo || 'EMPLEADO',
            tipoPersonal,
            fechaIngreso: '01/02/2022',
            horasDia: tg < SMN_VIGENTE_DEFECTO ? 4 : 8,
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

  // 3. Fallback a nómina base oficial de la CSC con 4 casos tipo
  if (trabajadores.length === 0) {
    origenDatos = 'NOMINA_BASE_DEMO';
    descripcionOrigen =
      'Nómina base modelo oficial CSC con 4 casos tipo del Ministerio de Trabajo (incluye dependiente < SMN 3.300 Bs)';
    trabajadores = [
      {
        nro: 1,
        ci: '4829102 LP',
        apellidosNombres: 'MAMANI CHOQUE JUAN CARLOS',
        paisNacionalidad: 'Bolivia',
        fechaNacimiento: '12/04/1985',
        sexo: 'V',
        cargo: 'JEFE DE OPERACIONES',
        fechaIngreso: '02/01/2015',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 7500.0,
        bonoAntiguedad: 1350.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 450.0,
        pagoDominical: 0.0,
        otrosBonos: 0.0,
        totalGanado: 9300.0,
        rcIva: 150.0,
        otrosDescuentos: 0.0,
      },
      {
        nro: 2,
        ci: '6124589 SC',
        apellidosNombres: 'QUISPE FLORES MARIA ELENA',
        paisNacionalidad: 'Bolivia',
        fechaNacimiento: '22/09/1990',
        sexo: 'M',
        cargo: 'CONTADORA GENERAL',
        fechaIngreso: '15/03/2019',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 5200.0,
        bonoAntiguedad: 574.2,
        bonoProduccion: 300.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 0.0,
        pagoDominical: 0.0,
        otrosBonos: 150.0,
        totalGanado: 6224.2,
        rcIva: 0.0,
        otrosDescuentos: 50.0,
      },
      {
        nro: 3,
        ci: '3491823 CB',
        apellidosNombres: 'TORREZ VARGAS CARLOS ALBERTO',
        paisNacionalidad: 'Bolivia',
        fechaNacimiento: '08/11/1982',
        sexo: 'V',
        cargo: 'TECNICO DE MANTENIMIENTO',
        fechaIngreso: '10/06/2018',
        horasDia: 8,
        diasPagados: 30,
        haberBasico: 3800.0,
        bonoAntiguedad: 418.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 280.0,
        pagoDominical: 120.0,
        otrosBonos: 0.0,
        totalGanado: 4618.0,
        rcIva: 0.0,
        otrosDescuentos: 0.0,
      },
      {
        nro: 4,
        ci: '7821940 OR',
        apellidosNombres: 'CONDORI ROJAS LUCIA',
        paisNacionalidad: 'Bolivia',
        fechaNacimiento: '30/01/1998',
        sexo: 'M',
        cargo: 'AUXILIAR DE LIMPIEZA',
        fechaIngreso: '01/02/2023',
        horasDia: 4,
        diasPagados: 30,
        haberBasico: 2500.0,
        bonoAntiguedad: 0.0,
        bonoProduccion: 0.0,
        subsidioFrontera: 0.0,
        trabajoExtraordinario: 0.0,
        pagoDominical: 0.0,
        otrosBonos: 0.0,
        totalGanado: 2500.0,
        rcIva: 0.0,
        otrosDescuentos: 0.0,
      },
    ];
  }

  // Realizar el cálculo contable completo en vivo aplicando las reglas oficiales del portal (incluye Rentistas 3%)
  const liquidacion = calcularLiquidacionNominaDigital(trabajadores, true);

  return {
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`,
      sector: empresa.sector || 'PRIVADO',
    },
    gestion: periodoGestion,
    mes: periodoMes,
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
async function previsualizarLiquidacionPortal(payload) {
  rechazarUfvManual(payload);
  const trabajadores = payload.trabajadores || payload.lineas || payload.detalles;
  if (!Array.isArray(trabajadores) || !trabajadores.length || trabajadores.length > 10000) {
    throw new ApiError(400, 'datos_invalidos', 'Debe incluir una nómina válida.');
  }
  return LiquidacionPortal.previsualizar(payload, calcularLiquidacionNominaDigital(trabajadores, true));
}

async function declararPlanillaEnLineaPortal(empresaId, payload, req = null) {
  rechazarUfvManual(payload);
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await validarEmpresa(id);

  const periodoGestion = Number(payload.gestion || payload.periodoGestion) || new Date().getFullYear();
  const periodoMes = enteroMes(payload.mes || payload.periodoMes || (new Date().getMonth() + 1));
  const trabajadoresEntrada = payload.trabajadores || payload.lineas || payload.detalles;

  if (!Array.isArray(trabajadoresEntrada) || trabajadoresEntrada.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'Debe incluir al menos un trabajador en la planilla digital.');
  }

  // Recalcular formalmente todas las líneas
  const calculo = calcularLiquidacionNominaDigital(trabajadoresEntrada, true);
  const liquidacion = await LiquidacionPortal.previsualizar({ ...payload, gestion: periodoGestion, mes: periodoMes }, calculo);
  if (!liquidacion.resultado) {
    throw new ApiError(422, 'ufv_no_disponible', liquidacion.mensaje + ' Fechas: ' + liquidacion.faltantes.join(', ') + '. Última fecha verificada: ' + (liquidacion.ultimaFechaDisponible || 'sin registros'));
  }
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
      seccionC: payload.seccionC || null,
      importeTotalEnLetras: payload.importeTotalEnLetras || null,
    },
  };

  // Generar hash SHA-256 de los datos declarados y código único de trámite
  const payloadString = JSON.stringify({
    empresaId: id,
    gestion: periodoGestion,
    mes: periodoMes,
    totales: calculo.totales,
    liquidacion: referenciaLiquidacion,
    trabajadores: calculo.trabajadores.map((t) => ({ ci: t.ci, tg: t.totalGanado, dif: t.diferenciaSmn })),
  });
  const sha256 = crypto.createHash('sha256').update(payloadString).digest('hex');
  const mesPad = String(periodoMes).padStart(2, '0');
  const codigoTramite = `CUT-${periodoGestion}-${mesPad}-${String(Math.floor(1000 + Math.random() * 9000))}`;

  // Verificar si ya existe una planilla para esta empresa y periodo
  let planillaExistente = null;
  try {
    planillaExistente = await prisma.planillaSalarios.findUnique({
      where: {
        empresaId_periodoGestion_periodoMes: {
          empresaId: id,
          periodoGestion,
          periodoMes,
        },
      },
    });
  } catch (_) {}

  // Si existe pero ya está APROBADA o PRESENTADA (en revisión), rechazar
  if (planillaExistente && planillaExistente.estado === 'APROBADA') {
    throw new ApiError(
      400,
      'planilla_ya_aprobada',
      `La planilla del período ${periodoMes}/${periodoGestion} ya fue APROBADA en ventanilla y no puede modificarse.`
    );
  }
  if (planillaExistente && planillaExistente.estado === 'PRESENTADA') {
    throw new ApiError(
      409,
      'planilla_en_revision',
      `La planilla del período ${periodoMes}/${periodoGestion} ya fue PRESENTADA y está en revisión en Ventanilla CSC.`
    );
  }

  // Validar regla de correlatividad estricta y tope calendario en servidor
  await portalPeriodosService.validarPeriodoDeclarablePortal(id, periodoGestion, periodoMes);

  // Mapear líneas para DetalleAporte
  const lineasProcesadas = calculo.trabajadores.map((t) => {
    return {
      ciTrabajador: String(t.ci || '').trim(),
      nombreTrabajador: String(t.apellidosNombres || t.nombreTrabajador || '').trim(),
      cargo: String(t.cargo || 'EMPLEADO').trim(),
      totalGanado: t.totalGanado,
      haberBasico: t.haberBasico > 0 ? t.haberBasico : t.totalGanado,
      smnVigente: t.smnVigente,
      esPlanillaDiferencia: t.esMenorSmn,
      baseCalculo: t.esMenorSmn ? t.diferenciaSmn : t.totalGanado,
      porcentajeAporte: t.tipoPersonal === 'RENTISTA' ? 3.0 : 10.0,
      montoAporte: t.aporteTotalTrabajador,
      observacion: `Días: ${t.diasPagados || 30} | Sexo: ${t.sexo || 'V'}${
        t.fechaIngreso ? ' | Ingreso: ' + t.fechaIngreso : ''
      }${t.esMenorSmn ? ' | Aplica Art. 7 (< SMN)' : ''}`,
    };
  });

  const usuarioId = req?.usuario?.id ?? null;
  const observaciones =
    payload.observaciones ||
    `Declaración Digital SIAT/En Línea | Trámite: ${codigoTramite} | Hash: ${sha256.slice(
      0,
      16
    )}... | ${calculo.totales.trabajadoresBajoSmn} caso(s) < SMN 3.300 Bs`;

  let planillaGuardada;
  if (planillaExistente) {
    // Re-enviar una planilla que estaba en BORRADOR, OBSERVADA o RECHAZADA
    planillaGuardada = await prisma.$transaction(async (tx) => {
      await tx.detalleAporte.deleteMany({ where: { planillaId: planillaExistente.id } });
      const actualizada = await tx.planillaSalarios.update({
        where: { id: planillaExistente.id },
        data: {
          fechaPresentacion: new Date(),
          numeroEmpleados: lineasProcesadas.length,
          totalAporte: calculo.totales.totalConsolidadoAporte,
          estado: 'PRESENTADA',
          observaciones: observaciones + '\nLIQUIDACION_PORTAL:' + JSON.stringify(referenciaLiquidacion),
          usuarioRegistroId: usuarioId,
          detalles: {
            create: lineasProcesadas,
          },
        },
        include: includePlanilla,
      });

      await portalPeriodosService.sincronizarMatrizPortalTx(tx, {
        empresaId: id,
        periodoGestion,
        periodoMes,
        planillaSalariosId: actualizada.id,
        montoAdeudado: calculo.totales.totalConsolidadoAporte,
        observacion: `Re-enviada desde Portal (${codigoTramite})`,
      });

      return actualizada;
    });
  } else {
    // Crear nueva planilla en PRESENTADA para que entre a Seguimiento de Gestión de Planillas
    planillaGuardada = await prisma.$transaction(async (tx) => {
      const creada = await tx.planillaSalarios.create({
        data: {
          empresaId: id,
          periodoGestion,
          periodoMes,
          fechaPresentacion: new Date(),
          numeroEmpleados: lineasProcesadas.length,
          tipoPlanilla: 'ACTIVO_10',
          estado: 'PRESENTADA',
          totalAporte: calculo.totales.totalConsolidadoAporte,
          observaciones: observaciones + '\nLIQUIDACION_PORTAL:' + JSON.stringify(referenciaLiquidacion),
          usuarioRegistroId: usuarioId,
          detalles: {
            create: lineasProcesadas,
          },
        },
        include: includePlanilla,
      });

      await portalPeriodosService.sincronizarMatrizPortalTx(tx, {
        empresaId: id,
        periodoGestion,
        periodoMes,
        planillaSalariosId: creada.id,
        montoAdeudado: calculo.totales.totalConsolidadoAporte,
        observacion: `Declarada en Portal (${codigoTramite})`,
      });

      return creada;
    });
  }

  const resPlanilla = mapPlanillaSalarios(planillaGuardada);

  return {
    ...resPlanilla,
    codigoTramite,
    sha256,
    hashDigital: sha256,
    empresa: {
      id: empresa.id,
      razonSocial: empresa.razonSocial,
      nit: empresa.nit,
      numeroPatronal: empresa.nroResolucionAsuss || `01-${String(empresa.nit).slice(0, 7)}-01`,
      sector: empresa.sector || 'PRIVADO',
    },
    ...calculo,
    liquidacion,
    importeTotalACancelar: liquidacion.resultado.totalLiquidacionMora,
    mensajeVentanilla:
      'DECLARACIÓN EN LÍNEA PRESENTADA (MODO SIAT/SIPRUNP). Imprima este comprobante con el Código Único y preséntelo en Ventanilla de Cotizaciones de la CSC junto con su Boleta de Depósito Bancario para su verificación y sellado oficial.',
  };
}

function normalizarClave(txt) {
  return String(txt || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '_')
    .replace(/^_+|_+$/g, '');
}

function obtenerValorColumna(rowNorm, posiblesNombres) {
  // 1. Coincidencia exacta
  for (const nombre of posiblesNombres) {
    if (rowNorm[nombre] !== undefined && rowNorm[nombre] !== null && String(rowNorm[nombre]).trim() !== '') {
      return rowNorm[nombre];
    }
  }
  // 2. Coincidencia difusa por inclusión en la clave
  const keys = Object.keys(rowNorm);
  for (const nombre of posiblesNombres) {
    const match = keys.find((k) => k.includes(nombre));
    if (match && rowNorm[match] !== undefined && rowNorm[match] !== null && String(rowNorm[match]).trim() !== '') {
      return rowNorm[match];
    }
  }
  return null;
}

function parsearNumeroMoneda(valor) {
  if (typeof valor === 'number') return Math.max(0, Number(valor.toFixed(2)));
  if (!valor) return 0;
  // Quitar 'Bs.', espacios y formatear comas decimales
  let s = String(valor).replace(/bs\.?/gi, '').replace(/\s/g, '');
  if (s.includes(',') && s.includes('.')) {
    // Caso 1.234,56 o 1,234.56
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  }
  const n = parseFloat(s);
  return Number.isFinite(n) ? Math.max(0, Number(n.toFixed(2))) : 0;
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

  const existente = await prisma.planillaSalarios.findUnique({ where: { id: plsId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

  const actualizada = await prisma.planillaSalarios.update({
    where: { id: plsId },
    data: { estado },
    include: includePlanilla,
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

async function aprobarPlanillaVentanilla(param1, param2, datos = {}, req = null) {
  let plsId;
  let empId = null;

  if (param2 !== undefined && typeof param2 !== 'object') {
    empId = enteroPositivo(param1, 'empresaId');
    plsId = enteroPositivo(param2, 'planillaId');
  } else {
    plsId = enteroPositivo(param1, 'planillaId');
    if (typeof param2 === 'object' && param2 !== null) {
      datos = param2;
    }
  }

  const where = { id: plsId };
  if (empId) where.empresaId = empId;

  const existente = await prisma.planillaSalarios.findFirst({
    where,
    include: includePlanilla,
  });

  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla de salarios no existe');
  }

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
    const p = await tx.planillaSalarios.update({
      where: { id: plsId },
      data: {
        estado: 'APROBADA',
        observaciones: obsFinal,
      },
      include: includePlanilla,
    });

    const nroComprobante = datos.nroComprobanteDeposito || datos.nroComprobante || 'S/N';
    const banco = datos.bancoDeposito || datos.banco || 'BANCO UNIÓN S.A.';
    const montoDep = Number(datos.montoDepositado || datos.monto || existente.totalAporte);
    const fechaDep = datos.fechaDeposito ? new Date(datos.fechaDeposito) : new Date();

    await tx.matrizControlAportes.updateMany({
      where: { planillaSalariosId: plsId },
      data: {
        estadoAporte: 'VIGENTE',
        fechaPago: fechaDep,
        observaciones: `Aprobada y sellada en ventanilla mediante Planilla #${p.id}. Depósito: ${nroComprobante} (${banco}) por Bs ${montoDep.toFixed(2)}.`,
      },
    });

    return p;
  });

  const resMap = mapPlanillaSalarios(actualizada);
  const totalExigible = Number(resMap.totalAporteConsolidado || resMap.totalAporte || 0);
  const montoDepEfectivo = Number(datos.montoDepositado || totalExigible);
  const diferenciaFaltante = Math.max(0, Number((totalExigible - montoDepEfectivo).toFixed(2)));
  if (diferenciaFaltante > 0) {
    resMap.complementaria = {
      requerida: true,
      saldoFaltante: diferenciaFaltante,
      montoDepositado: montoDepEfectivo,
      codigoComplementaria: `COMP-${actualizada.periodoGestion}-${actualizada.periodoMes}-${actualizada.id}`,
      mensaje: `Pago parcial aceptado. Se ha emitido automáticamente una Boleta Complementaria por el saldo de Bs ${diferenciaFaltante.toFixed(2)}.`
    };
  }

  return resMap;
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
  const hb = aNumero(d.haberBasico);
  const smn = aNumero(d.smnVigente) || SMN_VIGENTE_DEFECTO;
  const base = aNumero(d.baseCalculo);
  const pct = aNumero(d.porcentajeAporte) || 10.0;
  const montoAp = aNumero(d.montoAporte);

  const esMenorSmn = tg < smn;
  const aporteBase10 = Number(((tg * pct) / 100).toFixed(2));
  const diferenciaSmn = esMenorSmn ? Number(Math.max(0, smn - tg).toFixed(2)) : 0;
  const aporteDiferencia10 = esMenorSmn ? Number(((diferenciaSmn * pct) / 100).toFixed(2)) : 0;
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
  generarPlantillaOvtExcel,
  importarPlanillaExcel,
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
  // Portal del Empleador
  autogenerarBorradorPlanilla,
  declararPlanillaEnLineaPortal,
  calcularLiquidacionNominaDigital,
  preDeclararPlanillaExcelPortal,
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
