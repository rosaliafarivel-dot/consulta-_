const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const ExcelJS = require('exceljs');

// Utilidad para convertir números a palabras en español para montos oficiales
function numeroALetras(numero) {
  const unidades = ['', 'UN', 'DOS', 'TRES', 'CUATRO', 'CINCO', 'SEIS', 'SIETE', 'OCHO', 'NUEVE'];
  const especiales = ['DIEZ', 'ONCE', 'DOCE', 'TRECE', 'CATORCE', 'QUINCE', 'DIECISEIS', 'DIECISIETE', 'DIECIOCHO', 'DIECINUEVE'];
  const decenas = ['', '', 'VEINTE', 'TREINTA', 'CUARENTA', 'CINCUENTA', 'SESENTA', 'SETENTA', 'OCHENTA', 'NOVENTA'];
  const centenas = ['', 'CIENTO', 'DOSCIENTOS', 'TRESCIENTOS', 'CUATROCIENTOS', 'QUINIENTOS', 'SEISCIENTOS', 'SETECIENTOS', 'OCHOCIENTOS', 'NOVECIENTOS'];

  const num = Math.abs(Number(numero) || 0);
  const entero = Math.floor(num);
  const centavos = Math.round((num - entero) * 100);
  const centavosStr = String(centavos).padStart(2, '0') + '/100 BOLIVIANOS';

  if (entero === 0) return `CERO CON ${centavosStr}`;

  function resolverMenorMil(n) {
    if (n === 0) return '';
    if (n === 100) return 'CIEN';
    let res = '';
    if (n >= 100) {
      res += centenas[Math.floor(n / 100)] + ' ';
      n %= 100;
    }
    if (n >= 10 && n <= 19) {
      res += especiales[n - 10] + ' ';
      return res.trim();
    }
    if (n >= 20) {
      const d = Math.floor(n / 10);
      const u = n % 10;
      if (d === 2 && u > 0) {
        res += 'VEINTI' + unidades[u] + ' ';
      } else {
        res += decenas[d] + (u > 0 ? ' Y ' + unidades[u] : '') + ' ';
      }
      return res.trim();
    }
    if (n > 0) {
      res += unidades[n] + ' ';
    }
    return res.trim();
  }

  function resolver(n) {
    if (n === 0) return '';
    let res = '';
    if (n >= 1000000) {
      const mill = Math.floor(n / 1000000);
      res += (mill === 1 ? 'UN MILLON ' : resolverMenorMil(mill) + ' MILLONES ');
      n %= 1000000;
    }
    if (n >= 1000) {
      const mil = Math.floor(n / 1000);
      res += (mil === 1 ? 'MIL ' : resolverMenorMil(mil) + ' MIL ');
      n %= 1000;
    }
    res += resolverMenorMil(n);
    return res.trim();
  }

  return `${resolver(entero)} CON ${centavosStr}`.trim();
}

/**
 * 1. Genera la liquidación técnica del Recibo de Aportes a partir de una planilla/COT-01.
 * Calcula 10% patronal, 5% deducción Min. Salud, mora y total liquidado.
 */
async function generarReciboAporte({ planillaId, totalSalarioCotizable, diasMora, actualizacionUfv, interesMora, multas, observaciones, usuarioId }) {
  if (!planillaId) {
    throw new ApiError(400, 'planilla_id_requerido', 'Debe indicar el ID de la planilla');
  }

  const planilla = await prisma.planillaSalarios.findUnique({
    where: { id: Number(planillaId) },
    include: {
      empresa: true,
      detalles: true,
      liquidaciones: { orderBy: { id: 'desc' }, take: 1 },
      sancion: true,
      recibosAporte: { orderBy: { id: 'desc' }, take: 1, include: { reciboOficial: true } }
    }
  });

  if (!planilla) {
    throw new ApiError(404, 'planilla_no_encontrada', `No se encontró la planilla con ID ${planillaId}`);
  }

  // Si ya tiene un recibo pendiente o pagado, podemos reutilizarlo o actualizarlo
  const reciboExistente = planilla.recibosAporte && planilla.recibosAporte.length > 0 ? planilla.recibosAporte[0] : null;

  // Calcular salario cotizable si no viene especificado
  let salarioCotizableCalc = Number(totalSalarioCotizable);
  if (!salarioCotizableCalc || isNaN(salarioCotizableCalc)) {
    if (planilla.detalles && planilla.detalles.length > 0) {
      salarioCotizableCalc = planilla.detalles.reduce((acc, d) => acc + Number(d.baseCalculo || d.totalGanado || 0), 0);
    } else {
      salarioCotizableCalc = Number(planilla.totalAporte || 0) * 10; // Inferencia 10%
    }
  }

  const aportePatronal10 = Number((salarioCotizableCalc * 0.10).toFixed(2));
  // Deducción legal del 5% destinada al Ministerio de Salud sobre el aporte patronal
  const deduccionMinSalud5 = Number((aportePatronal10 * 0.05).toFixed(2));

  // Mora y recargos: usar valores proporcionados o de la última liquidación de mora
  let dMora = Number(diasMora || 0);
  let actUfv = Number(actualizacionUfv || 0);
  let intMora = Number(interesMora || 0);
  let mlts = Number(multas || 0);

  if (dMora === 0 && planilla.liquidaciones && planilla.liquidaciones.length > 0) {
    const lqm = planilla.liquidaciones[0];
    dMora = lqm.diasMora || 0;
    actUfv = Number(lqm.montoActualizadoUfv || 0) - Number(lqm.montoOriginal || 0);
    intMora = Number(lqm.interesesMora || 0);
    mlts = Number(lqm.multaSobreIntereses || 0);
    if (planilla.sancion) {
      mlts += Number(planilla.sancion.montoMulta || 0);
    }
  }

  const recargosTotal = Number((actUfv + intMora + mlts).toFixed(2));
  // Total a cancelar: Aporte Patronal 10% - Deducción Min Salud 5% + Recargos Mora
  // O en caso de aporte patronal íntegro a transferir a CSCyRA:
  // Se detalla la deducción del 5% y el líquido exigible
  const totalLiquidado = Number((aportePatronal10 - deduccionMinSalud5 + recargosTotal).toFixed(2));

  if (reciboExistente && reciboExistente.estado === 'PENDIENTE_PAGO') {
    const actualizado = await prisma.reciboAporte.update({
      where: { id: reciboExistente.id },
      data: {
        totalSalarioCotizable: salarioCotizableCalc,
        aportePatronal10,
        diasMora: dMora,
        actualizacionUfv: actUfv,
        interesMora: intMora,
        multas: mlts,
        deduccionMinSalud5,
        totalLiquidado,
        observaciones: observaciones || reciboExistente.observaciones,
        usuarioId: usuarioId || reciboExistente.usuarioId
      },
      include: {
        planillaSalarios: { include: { empresa: true } },
        reciboOficial: true
      }
    });
    return formatReciboAporte(actualizado);
  }

  const nuevo = await prisma.reciboAporte.create({
    data: {
      planillaSalariosId: planilla.id,
      totalSalarioCotizable: salarioCotizableCalc,
      aportePatronal10,
      diasMora: dMora,
      actualizacionUfv: actUfv,
      interesMora: intMora,
      multas: mlts,
      deduccionMinSalud5,
      totalLiquidado,
      estado: 'PENDIENTE_PAGO',
      observaciones: observaciones || `Recibo de Liquidación emitido para FORM. COT-01 período ${planilla.periodoMes}/${planilla.periodoGestion}`,
      usuarioId: usuarioId || null
    },
    include: {
      planillaSalarios: { include: { empresa: true } },
      reciboOficial: true
    }
  });

  return formatReciboAporte(nuevo);
}

/**
 * 2. Empleador reporta el comprobante de depósito bancario.
 */
async function reportarPagoEmpleador({ reciboAporteId, planillaId, nroTransaccion, fechaDeposito, montoDepositado, bancoOrigen, adjuntoComprobante, observaciones }) {
  let rId = reciboAporteId ? Number(reciboAporteId) : null;

  if (!rId && planillaId) {
    const r = await prisma.reciboAporte.findFirst({
      where: { planillaSalariosId: Number(planillaId) },
      orderBy: { id: 'desc' }
    });
    if (r) rId = r.id;
  }

  if (!rId) {
    throw new ApiError(404, 'recibo_no_encontrado', 'No se encontró un Recibo de Aporte para registrar el pago');
  }

  if (!nroTransaccion || !nroTransaccion.trim()) {
    throw new ApiError(400, 'transaccion_requerida', 'Debe registrar el N° de transacción o depósito bancario');
  }

  const fechaDep = fechaDeposito ? new Date(fechaDeposito) : new Date();
  const monto = Number(montoDepositado || 0);

  const actualizado = await prisma.reciboAporte.update({
    where: { id: rId },
    data: {
      estado: 'PAGADO',
      nroTransaccion: nroTransaccion.trim(),
      fechaDepositoReportada: fechaDep,
      montoDepositadoReportado: monto,
      bancoOrigen: bancoOrigen || 'BANCO_UNION',
      adjuntoComprobante: adjuntoComprobante || null,
      observaciones: observaciones ? `Reportado por empleador: ${observaciones}` : undefined
    },
    include: {
      planillaSalarios: { include: { empresa: true } },
      reciboOficial: true
    }
  });

  return formatReciboAporte(actualizado);
}

/**
 * 3. Tesorería emite el Recibo Oficial de Ingreso de Caja y concilia.
 */
async function emitirReciboOficial({ reciboAporteId, nroDepositoTransferencia, banco, cuentaCorriente, fechaDeposito, importeDepositadoBs, observaciones, usuarioTesoreriaId }) {
  if (!reciboAporteId) {
    throw new ApiError(400, 'recibo_id_requerido', 'Debe indicar el ID del Recibo de Aporte a conciliar');
  }

  const recibo = await prisma.reciboAporte.findUnique({
    where: { id: Number(reciboAporteId) },
    include: {
      planillaSalarios: { include: { empresa: true } },
      reciboOficial: true
    }
  });

  if (!recibo) {
    throw new ApiError(404, 'recibo_no_encontrado', 'Recibo de Aporte no encontrado');
  }

  if (recibo.reciboOficial) {
    return formatReciboAporte(recibo);
  }

  // Generar correlativo institucional único de caja
  const anio = new Date().getFullYear();
  const countAnio = await prisma.reciboOficialCaja.count();
  const nroCorrelativo = String(countAnio + 1).padStart(6, '0');
  const nroReciboOficial = `ROC-${anio}-${nroCorrelativo}`;

  const fechaDep = fechaDeposito ? new Date(fechaDeposito) : (recibo.fechaDepositoReportada || new Date());
  const importe = importeDepositadoBs !== undefined && importeDepositadoBs !== null ? Number(importeDepositadoBs) : Number(recibo.totalLiquidado);
  const nroDep = nroDepositoTransferencia || recibo.nroTransaccion || `DEP-${Date.now()}`;

  const resultado = await prisma.$transaction(async (tx) => {
    // 1. Crear el Recibo Oficial de Caja
    const roc = await tx.reciboOficialCaja.create({
      data: {
        reciboAporteId: recibo.id,
        nroReciboOficial,
        nroDepositoTransferencia: nroDep,
        banco: banco || 'BANCO_UNION',
        cuentaCorriente: cuentaCorriente || '10000004671158',
        fechaDeposito: fechaDep,
        importeDepositadoBs: importe,
        usuarioTesoreriaId: usuarioTesoreriaId || null,
        observaciones: observaciones || 'Conciliado contra cuenta corriente Banco Unión CSCyRA'
      }
    });

    // 2. Marcar Recibo de Aporte como CONCILIADO
    const rca = await tx.reciboAporte.update({
      where: { id: recibo.id },
      data: {
        estado: 'CONCILIADO',
        nroTransaccion: nroDep,
        fechaDepositoReportada: fechaDep,
        montoDepositadoReportado: importe
      },
      include: {
        planillaSalarios: { include: { empresa: true } },
        reciboOficial: true
      }
    });

    // 3. Actualizar Planilla a APROBADA si no lo estaba
    await tx.planillaSalarios.update({
      where: { id: recibo.planillaSalariosId },
      data: { estado: 'APROBADA' }
    });

    // 4. Actualizar matriz de control
    await tx.matrizControlAportes.updateMany({
      where: { planillaSalariosId: recibo.planillaSalariosId },
      data: {
        estadoAporte: 'VIGENTE',
        fechaPago: fechaDep,
        observaciones: `Conciliado en Tesorería. ${nroReciboOficial} - Cta. 10000004671158`
      }
    });

    return { ...rca, reciboOficial: roc };
  });

  return formatReciboAporte(resultado);
}

/**
 * 4. Obtiene el Recibo por ID con todos sus datos relacionados
 */
async function obtenerReciboPorId(id) {
  const recibo = await prisma.reciboAporte.findUnique({
    where: { id: Number(id) },
    include: {
      planillaSalarios: { include: { empresa: true, detalles: true } },
      reciboOficial: true
    }
  });

  if (!recibo) {
    throw new ApiError(404, 'recibo_no_encontrado', 'Recibo no encontrado');
  }

  return formatReciboAporte(recibo);
}

/**
 * 5. Obtiene o busca el recibo de una planilla
 */
async function obtenerReciboPorPlanilla(planillaId) {
  const recibos = await prisma.reciboAporte.findMany({
    where: { planillaSalariosId: Number(planillaId) },
    orderBy: { id: 'desc' },
    include: {
      planillaSalarios: { include: { empresa: true, detalles: true } },
      reciboOficial: true
    }
  });

  if (!recibos || recibos.length === 0) return null;
  const validado = recibos.find(r => r.reciboOficial || r.estado === 'CONCILIADO' || r.estado === 'PAGADO');
  return formatReciboAporte(validado || recibos[0]);
}

/**
 * 6. Listar recibos para Tesorería / Ventanilla
 */
async function listarRecibosTesoreria({ estado, limit = 50, offset = 0 } = {}) {
  const where = {};
  if (estado && estado !== 'TODOS') {
    where.estado = estado;
  }

  const [total, recibos] = await Promise.all([
    prisma.reciboAporte.count({ where }),
    prisma.reciboAporte.findMany({
      where,
      orderBy: { id: 'desc' },
      skip: Number(offset),
      take: Number(limit),
      include: {
        planillaSalarios: { include: { empresa: true } },
        reciboOficial: true
      }
    })
  ]);

  return {
    total,
    recibos: recibos.map(formatReciboAporte)
  };
}

/**
 * Formatea el objeto para frontend y respuestas API
 */
function formatReciboAporte(r) {
  if (!r) return null;
  const totalLiq = Number(r.totalLiquidado || 0);
  const totalAporte = Number(r.aportePatronal10 || 0);
  const dedMinSalud = Number(r.deduccionMinSalud5 || 0);
  const totalSalario = Number(r.totalSalarioCotizable || 0);

  return {
    id: r.id,
    planillaSalariosId: r.planillaSalariosId,
    totalSalarioCotizable: totalSalario,
    aportePatronal10: totalAporte,
    diasMora: r.diasMora || 0,
    actualizacionUfv: Number(r.actualizacionUfv || 0),
    interesMora: Number(r.interesMora || 0),
    multas: Number(r.multas || 0),
    deduccionMinSalud5: dedMinSalud,
    totalLiquidado: totalLiq,
    totalLiquidadoLiteral: numeroALetras(totalLiq),
    estado: r.estado,
    fechaLiquidacion: r.fechaLiquidacion,
    nroTransaccion: r.nroTransaccion,
    fechaDepositoReportada: r.fechaDepositoReportada,
    montoDepositadoReportado: r.montoDepositadoReportado ? Number(r.montoDepositadoReportado) : null,
    bancoOrigen: r.bancoOrigen || 'BANCO_UNION',
    adjuntoComprobante: r.adjuntoComprobante,
    observaciones: r.observaciones,
    planilla: r.planillaSalarios ? {
      id: r.planillaSalarios.id,
      gestion: r.planillaSalarios.periodoGestion,
      mes: r.planillaSalarios.periodoMes,
      tipoPlanilla: r.planillaSalarios.tipoPlanilla,
      estado: r.planillaSalarios.estado,
      empresa: r.planillaSalarios.empresa ? {
        id: r.planillaSalarios.empresa.id,
        razonSocial: r.planillaSalarios.empresa.razonSocial,
        nroPatronal: r.planillaSalarios.empresa.nroPatronal,
        nit: r.planillaSalarios.empresa.nit
      } : null
    } : null,
    reciboOficial: r.reciboOficial ? {
      id: r.reciboOficial.id,
      nroReciboOficial: r.reciboOficial.nroReciboOficial,
      nroDepositoTransferencia: r.reciboOficial.nroDepositoTransferencia,
      banco: r.reciboOficial.banco,
      cuentaCorriente: r.reciboOficial.cuentaCorriente,
      fechaDeposito: r.reciboOficial.fechaDeposito,
      importeDepositadoBs: Number(r.reciboOficial.importeDepositadoBs),
      importeLiteral: numeroALetras(Number(r.reciboOficial.importeDepositadoBs)),
      fechaEmision: r.reciboOficial.fechaEmision,
      observaciones: r.reciboOficial.observaciones
    } : null
  };
}

/**
 * 7. Genera el libro Excel con las hojas oficiales 'RECIBO APORTES' y 'RECIBO OFICIAL'
 */
async function generarExcelRecibos(reciboId) {
  const recibo = await obtenerReciboPorId(reciboId);
  const wb = new ExcelJS.Workbook();
  wb.creator = 'INTEGRA 2.0 - CSCyRA';
  wb.created = new Date();

  const primaryBlue = '1B365D';
  const headerBg = 'E8F0FE';
  const greenAcc = '137333';

  // ─────────────────────────────────────────────────────────────
  // HOJA 1: RECIBO APORTES
  // ─────────────────────────────────────────────────────────────
  const ws1 = wb.addWorksheet('RECIBO APORTES', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 }
  });

  ws1.columns = [
    { width: 5 },
    { width: 28 },
    { width: 22 },
    { width: 18 },
    { width: 18 }
  ];

  // Membrete
  ws1.mergeCells('B2:E2');
  ws1.getCell('B2').value = 'CAJA DE SALUD DE CAMINOS Y R.A.';
  ws1.getCell('B2').font = { name: 'Arial', size: 14, bold: true, color: { argb: primaryBlue } };
  ws1.getCell('B2').alignment = { horizontal: 'center' };

  ws1.mergeCells('B3:E3');
  ws1.getCell('B3').value = 'DEPARTAMENTO NACIONAL DE COTIZACIONES — SISTEMA INTEGRADO INTEGRA 2.0';
  ws1.getCell('B3').font = { name: 'Arial', size: 9, italic: true };
  ws1.getCell('B3').alignment = { horizontal: 'center' };

  ws1.mergeCells('B4:E4');
  ws1.getCell('B4').value = 'RECIBO DE LIQUIDACIÓN Y PAGO DE APORTES (Ley 2024 / D.S. 25714)';
  ws1.getCell('B4').font = { name: 'Arial', size: 11, bold: true, color: { argb: '000000' } };
  ws1.getCell('B4').alignment = { horizontal: 'center' };

  // Datos de cabecera
  const emp = recibo.planilla?.empresa || {};
  const perStr = `${recibo.planilla?.mes || ''}/${recibo.planilla?.gestion || ''}`;

  ws1.getCell('B6').value = 'RAZÓN SOCIAL:';
  ws1.getCell('B6').font = { bold: true, size: 9 };
  ws1.getCell('C6').value = emp.razonSocial || 'N/A';
  ws1.getCell('C6').font = { size: 9 };

  ws1.getCell('D6').value = 'N° RECIBO:';
  ws1.getCell('D6').font = { bold: true, size: 9 };
  ws1.getCell('E6').value = `RCA-${recibo.id}`;
  ws1.getCell('E6').font = { bold: true, size: 9, color: { argb: primaryBlue } };

  ws1.getCell('B7').value = 'N° PATRONAL:';
  ws1.getCell('B7').font = { bold: true, size: 9 };
  ws1.getCell('C7').value = emp.nroPatronal || 'N/A';
  ws1.getCell('C7').font = { size: 9 };

  ws1.getCell('D7').value = 'PERÍODO:';
  ws1.getCell('D7').font = { bold: true, size: 9 };
  ws1.getCell('E7').value = perStr;
  ws1.getCell('E7').font = { size: 9 };

  ws1.getCell('B8').value = 'NIT:';
  ws1.getCell('B8').font = { bold: true, size: 9 };
  ws1.getCell('C8').value = emp.nit || 'N/A';
  ws1.getCell('C8').font = { size: 9 };

  ws1.getCell('D8').value = 'FECHA LIQ.:';
  ws1.getCell('D8').font = { bold: true, size: 9 };
  ws1.getCell('E8').value = new Date(recibo.fechaLiquidacion).toLocaleDateString('es-BO');
  ws1.getCell('E8').font = { size: 9 };

  // Tabla de desglose técnico
  const startRow = 10;
  ws1.mergeCells(`B${startRow}:D${startRow}`);
  ws1.getCell(`B${startRow}`).value = 'CONCEPTO / DETALLE DE LIQUIDACIÓN';
  ws1.getCell(`E${startRow}`).value = 'IMPORTE (BS.)';
  
  [`B${startRow}`, `E${startRow}`].forEach(cell => {
    ws1.getCell(cell).font = { bold: true, color: { argb: 'FFFFFF' }, size: 9 };
    ws1.getCell(cell).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryBlue } };
    ws1.getCell(cell).alignment = { horizontal: cell.startsWith('B') ? 'left' : 'right' };
  });

  const items = [
    { concepto: '1. Total Masa Salarial Cotizable Declarada', importe: recibo.totalSalarioCotizable },
    { concepto: '2. Aporte Patronal 10% (Seguro a Corto Plazo - Ley 2024)', importe: recibo.aportePatronal10 },
    { concepto: '3. Deducción Legal 5% Ministerio de Salud y Deportes', importe: -recibo.deduccionMinSalud5 },
    { concepto: `4. Actualización UFV (Ley 2434) - ${recibo.diasMora} días mora`, importe: recibo.actualizacionUfv },
    { concepto: '5. Intereses por Mora (Tasa Activa BCB - D.S. 25714)', importe: recibo.interesMora },
    { concepto: '6. Multas e Incumplimiento (10% s/interés y 1% extemporáneo)', importe: recibo.multas }
  ];

  let rIdx = startRow + 1;
  items.forEach(it => {
    ws1.mergeCells(`B${rIdx}:D${rIdx}`);
    ws1.getCell(`B${rIdx}`).value = it.concepto;
    ws1.getCell(`B${rIdx}`).font = { size: 9 };
    ws1.getCell(`E${rIdx}`).value = it.importe;
    ws1.getCell(`E${rIdx}`).numFmt = '#,##0.00';
    ws1.getCell(`E${rIdx}`).alignment = { horizontal: 'right' };
    ws1.getCell(`E${rIdx}`).font = { size: 9 };
    rIdx++;
  });

  // Fila Total
  ws1.mergeCells(`B${rIdx}:D${rIdx}`);
  ws1.getCell(`B${rIdx}`).value = 'TOTAL LIQUIDADO EXIGIBLE A CANCELAR:';
  ws1.getCell(`B${rIdx}`).font = { bold: true, size: 10, color: { argb: primaryBlue } };
  ws1.getCell(`E${rIdx}`).value = recibo.totalLiquidado;
  ws1.getCell(`E${rIdx}`).numFmt = '#,##0.00';
  ws1.getCell(`E${rIdx}`).font = { bold: true, size: 10, color: { argb: greenAcc } };
  ws1.getCell(`E${rIdx}`).alignment = { horizontal: 'right' };
  ws1.getCell(`B${rIdx}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerBg } };
  ws1.getCell(`E${rIdx}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: headerBg } };

  rIdx += 2;
  ws1.mergeCells(`B${rIdx}:E${rIdx}`);
  ws1.getCell(`B${rIdx}`).value = `SON: ${recibo.totalLiquidadoLiteral}`;
  ws1.getCell(`B${rIdx}`).font = { bold: true, italic: true, size: 9 };

  rIdx += 1;
  ws1.mergeCells(`B${rIdx}:E${rIdx}`);
  ws1.getCell(`B${rIdx}`).value = `ESTADO: ${recibo.estado} | BANCO RECEPTOR: BANCO UNIÓN S.A. | CTA. CTE: 10000004671158`;
  ws1.getCell(`B${rIdx}`).font = { size: 8, color: { argb: '555555' } };

  // Firmas
  rIdx += 4;
  ws1.getCell(`B${rIdx}`).value = '_____________________________';
  ws1.getCell(`B${rIdx}`).alignment = { horizontal: 'center' };
  ws1.getCell(`D${rIdx}`).value = '_____________________________';
  ws1.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };

  rIdx += 1;
  ws1.getCell(`B${rIdx}`).value = 'Firma Representante Empleador';
  ws1.getCell(`B${rIdx}`).font = { size: 8 };
  ws1.getCell(`B${rIdx}`).alignment = { horizontal: 'center' };
  ws1.getCell(`D${rIdx}`).value = 'Firma y Sello Ventanilla Cotizaciones';
  ws1.getCell(`D${rIdx}`).font = { size: 8 };
  ws1.getCell(`D${rIdx}`).alignment = { horizontal: 'center' };

  // ─────────────────────────────────────────────────────────────
  // HOJA 2: RECIBO OFICIAL (DE INGRESO DE CAJA)
  // ─────────────────────────────────────────────────────────────
  const ws2 = wb.addWorksheet('RECIBO OFICIAL', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1 }
  });

  ws2.columns = [
    { width: 5 },
    { width: 25 },
    { width: 25 },
    { width: 20 },
    { width: 18 }
  ];

  const roc = recibo.reciboOficial || {
    nroReciboOficial: `ROC-${new Date().getFullYear()}-BORRADOR`,
    nroDepositoTransferencia: recibo.nroTransaccion || 'PENDIENTE',
    banco: 'BANCO_UNION',
    cuentaCorriente: '10000004671158',
    fechaDeposito: recibo.fechaDepositoReportada || new Date(),
    importeDepositadoBs: recibo.totalLiquidado,
    importeLiteral: recibo.totalLiquidadoLiteral,
    fechaEmision: new Date()
  };

  // Encabezado
  ws2.mergeCells('B2:E2');
  ws2.getCell('B2').value = 'CAJA DE SALUD DE CAMINOS Y R.A.';
  ws2.getCell('B2').font = { name: 'Arial', size: 14, bold: true, color: { argb: primaryBlue } };
  ws2.getCell('B2').alignment = { horizontal: 'center' };

  ws2.mergeCells('B3:E3');
  ws2.getCell('B3').value = 'TESORERÍA NACIONAL — RECIBO OFICIAL DE INGRESO DE CAJA';
  ws2.getCell('B3').font = { name: 'Arial', size: 10, bold: true, color: { argb: '333333' } };
  ws2.getCell('B3').alignment = { horizontal: 'center' };

  ws2.mergeCells('B4:C4');
  ws2.getCell('B4').value = `CORRELATIVO OFICIAL: ${roc.nroReciboOficial}`;
  ws2.getCell('B4').font = { bold: true, size: 11, color: { argb: primaryBlue } };

  ws2.mergeCells('D4:E4');
  ws2.getCell('D4').value = `EMISIÓN: ${new Date(roc.fechaEmision).toLocaleDateString('es-BO')}`;
  ws2.getCell('D4').font = { size: 9 };
  ws2.getCell('D4').alignment = { horizontal: 'right' };

  // Bloque datos bancarios y depósito
  const bRow = 6;
  ws2.mergeCells(`B${bRow}:E${bRow}`);
  ws2.getCell(`B${bRow}`).value = 'DATOS DEL DEPÓSITO / TRANSFERENCIA BANCARIA';
  ws2.getCell(`B${bRow}`).font = { bold: true, color: { argb: 'FFFFFF' }, size: 9 };
  ws2.getCell(`B${bRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryBlue } };

  ws2.getCell('B7').value = 'BANCO RECEPTOR:';
  ws2.getCell('B7').font = { bold: true, size: 9 };
  ws2.getCell('C7').value = 'BANCO UNIÓN S.A.';
  ws2.getCell('C7').font = { size: 9 };

  ws2.getCell('D7').value = 'CUENTA CORRIENTE:';
  ws2.getCell('D7').font = { bold: true, size: 9 };
  ws2.getCell('E7').value = '10000004671158';
  ws2.getCell('E7').font = { bold: true, size: 9 };

  ws2.getCell('B8').value = 'N° TRANS./DEPÓSITO:';
  ws2.getCell('B8').font = { bold: true, size: 9 };
  ws2.getCell('C8').value = roc.nroDepositoTransferencia;
  ws2.getCell('C8').font = { size: 9 };

  ws2.getCell('D8').value = 'FECHA DEPÓSITO:';
  ws2.getCell('D8').font = { bold: true, size: 9 };
  ws2.getCell('E8').value = new Date(roc.fechaDeposito).toLocaleDateString('es-BO');
  ws2.getCell('E8').font = { size: 9 };

  // Bloque Recibido De
  const cRow = 10;
  ws2.mergeCells(`B${cRow}:E${cRow}`);
  ws2.getCell(`B${cRow}`).value = 'DETALLE DEL INGRESO PERCIBIDO';
  ws2.getCell(`B${cRow}`).font = { bold: true, color: { argb: 'FFFFFF' }, size: 9 };
  ws2.getCell(`B${cRow}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: primaryBlue } };

  ws2.getCell('B11').value = 'RECIBIDO DE:';
  ws2.getCell('B11').font = { bold: true, size: 9 };
  ws2.mergeCells('C11:E11');
  ws2.getCell('C11').value = `${emp.razonSocial || ''} (N° PATRONAL: ${emp.nroPatronal || ''} - NIT: ${emp.nit || ''})`;
  ws2.getCell('C11').font = { bold: true, size: 9 };

  ws2.getCell('B12').value = 'LA SUMA DE:';
  ws2.getCell('B12').font = { bold: true, size: 9 };
  ws2.mergeCells('C12:E12');
  ws2.getCell('C12').value = `Bs ${Number(roc.importeDepositadoBs).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  ws2.getCell('C12').font = { bold: true, size: 11, color: { argb: greenAcc } };

  ws2.getCell('B13').value = 'SON:';
  ws2.getCell('B13').font = { bold: true, size: 9 };
  ws2.mergeCells('C13:E13');
  ws2.getCell('C13').value = roc.importeLiteral || numeroALetras(roc.importeDepositadoBs);
  ws2.getCell('C13').font = { italic: true, size: 9 };

  ws2.getCell('B14').value = 'CONCEPTO:';
  ws2.getCell('B14').font = { bold: true, size: 9 };
  ws2.mergeCells('C14:E14');
  ws2.getCell('C14').value = `Aporte patronal de salud del 10% correspondiente al mes de ${perStr}, según FORM. COT-01 y Recibo de Aporte RCA-${recibo.id}. Conciliado en Tesorería.`;
  ws2.getCell('C14').font = { size: 9 };

  // Firmas de Tesorería
  const fRow = 18;
  ws2.getCell(`B${fRow}`).value = '_____________________________';
  ws2.getCell(`B${fRow}`).alignment = { horizontal: 'center' };
  ws2.getCell(`D${fRow}`).value = '_____________________________';
  ws2.getCell(`D${fRow}`).alignment = { horizontal: 'center' };

  ws2.getCell(`B${fRow + 1}`).value = 'Interesado / Empleador';
  ws2.getCell(`B${fRow + 1}`).font = { size: 8 };
  ws2.getCell(`B${fRow + 1}`).alignment = { horizontal: 'center' };
  ws2.getCell(`D${fRow + 1}`).value = 'Cajero / Tesorero General CSCyRA';
  ws2.getCell(`D${fRow + 1}`).font = { size: 8, bold: true };
  ws2.getCell(`D${fRow + 1}`).alignment = { horizontal: 'center' };

  return wb.xlsx.writeBuffer();
}

module.exports = {
  numeroALetras,
  generarReciboAporte,
  reportarPagoEmpleador,
  emitirReciboOficial,
  obtenerReciboPorId,
  obtenerReciboPorPlanilla,
  listarRecibosTesoreria,
  generarExcelRecibos
};
