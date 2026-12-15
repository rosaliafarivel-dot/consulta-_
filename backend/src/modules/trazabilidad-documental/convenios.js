const path = require('node:path');
const { readFile } = require('node:fs/promises');
const qrLocal = require('qrcode-generator');
const { z } = require('zod/v4');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const cotizaciones = require('../cotizaciones/cotizaciones.service');
const registro = require('./documentos.service');
const { htmlPdf } = require('./html-pdf');

const tipos = {
  AMORTIZACION: 'Tabla de amortización',
  INFORME_TECNICO: 'Informe técnico de convenio de pagos',
  RECIBO_CUOTA: 'Recibo de amortización de cuota',
  ORDEN_DEPOSITO_CUOTA: 'Orden de depósito de cuota de convenio',
  NOTA_AVISO: 'Nota de Aviso',
  NOTA_CARGO: 'Nota de Cargo',
  INFORME_COACTIVO: 'Informe de proceso coactivo',
  ORDEN_PAGO_INICIAL: 'Orden de depósito inicial del 30%',
};
const plantilla = () => require('../../../generated/documentos/app/features/cotizaciones/convenios/convenios-plantillas');
let logo;
function obtenerLogo() {
  return logo ??= readFile(path.resolve(__dirname, '../../../../frontend/src/assets/icon/logo-cscra.png'))
    .then(b => 'data:image/png;base64,' + b.toString('base64'));
}
const dia = fecha => new Date(fecha).toISOString().slice(0, 10);

function idValido(valor) {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) {
    throw new ApiError(400, 'identificador_invalido', 'Seleccione una referencia documental válida.');
  }
  return id;
}

function datosEmpresa(e) {
  return {
    mpr_id: e.id, mpr_razon_social: e.razonSocial, mpr_nit: e.nit,
    mpr_representante_legal: e.representanteLegal, mpr_direccion: e.direccion, mpr_telefono: e.telefono,
    mpr_regional_patronal: e.regionalPatronal, mpr_tipo_empleador: e.tipoEmpleador,
  };
}
async function empresa(id) {
  const encontrada = await prisma.empresa.findUnique({ where: { id }, select: {
    id: true, razonSocial: true, nit: true, representanteLegal: true, direccion: true, telefono: true, regionalPatronal: true, tipoEmpleador: true,
  } });
  if (!encontrada) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  return datosEmpresa(encontrada);
}

function emitir({ origen, referencia, empresaId, tipo, familia = tipo, usuario, fecha, nombre, datos, html }) {
  return registro.emitir({
    origen, referencia: String(referencia), empresaId, tipo: familia, titulo: tipos[tipo],
    gestion: fecha ? Number(dia(fecha).slice(0, 4)) : undefined,
    revision: registro.revisionDe(datos), usuarioId: usuario.id, nombre,
    renderizar: async () => htmlPdf(await html()),
  });
}

async function deConvenio(id, tipo, cuotaId, usuario) {
  const p = plantilla();
  const convenio = await cotizaciones.obtenerConvenio(idValido(id));
  const empresaId = convenio.cvp_empresa_id;
  const e = await empresa(empresaId);
  let cuota;
  if (tipo === 'RECIBO_CUOTA') {
    cuota = convenio.cuotas.find(c => c.id === idValido(cuotaId));
    if (!cuota || cuota.estado !== 'PAGADA') {
      throw new ApiError(404, 'cuota_no_pagada', 'El convenio no registra un pago para esta cuota.');
    }
  }
  const metadata = convenio.metadataAmortizacion;
  const base = { cvp_monto_total: convenio.cvp_monto_total, cvp_cuota_inicial: convenio.cvp_cuota_inicial,
    cvp_numero_cuotas: convenio.cvp_numero_cuotas, cvp_fecha_suscripcion: convenio.cvp_fecha_suscripcion,
    cvp_numero_convenio: convenio.cvp_numero_convenio, metadataAmortizacion: metadata };
  const datos = cuota ? { base, e, cuota } : { base, e, cuotas: convenio.cuotas.map(c => ({
    numeroCuota: c.numeroCuota, fechaVencimiento: c.fechaVencimiento, saldoInicialCuota: c.saldoInicialCuota,
    interesCuota: c.interesCuota, capitalCuota: c.capitalCuota, totalCuota: c.totalCuota, cuotaUfv: c.cuotaUfv,
  })) };
  const nombreArchivo = cuota
    ? 'Recibo_Cuota_' + cuota.numeroCuota + '_' + id + '.pdf'
    : tipo === 'INFORME_TECNICO'
      ? 'Informe_Tecnico_Convenio_' + id + '.pdf'
      : 'Tabla_Amortizacion_' + id + '.pdf';
  const familia = cuota ? 'RECIBO_CUOTA_' + cuota.id : tipo;
  const logoActual = tipo === 'INFORME_TECNICO' ? await obtenerLogo() : '';
  return emitir({ origen: 'CONVENIO_PAGO', referencia: id, empresaId, tipo, usuario,
    familia, fecha: convenio.cvp_fecha_suscripcion,
    nombre: nombreArchivo,
    datos,
    html: () => cuota
      ? p.reciboCuotaHtml(p.escaparDatosHtml(convenio), p.escaparDatosHtml(cuota), p.escaparDatosHtml(e))
      : tipo === 'INFORME_TECNICO'
        ? p.informeTecnicoConvenioHtml(p.escaparDatosHtml(convenio), p.escaparDatosHtml(e), logoActual)
        : p.tablaAmortizacionHtml(p.escaparDatosHtml(convenio), p.escaparDatosHtml(e)),
  });
}

async function deCobranza(id, tipo, usuario) {
  const p = plantilla();
  const fuentes = {
    NOTA_AVISO: [prisma.notaAviso, cotizaciones.mapNotaAviso],
    NOTA_CARGO: [prisma.notaCargo, cotizaciones.mapNotaCargo],
    INFORME_COACTIVO: [prisma.informeCoactivo, cotizaciones.mapInformeCoactivo],
  };
  const [modelo, mapear] = fuentes[tipo];
  const original = await modelo.findUnique({ where: { id: idValido(id) } });
  if (!original || original.estado === 'ANULADA' || original.estadoProceso === 'ANULADO') {
    throw new ApiError(404, 'actuacion_no_disponible', 'La actuación no está disponible para emitir.');
  }
  const doc = mapear(original);
  const e = await empresa(original.empresaId);
  const cargo = tipo === 'NOTA_CARGO' ? original : original.notaCargoId
    ? await prisma.notaCargo.findUnique({ where: { id: original.notaCargoId } }) : null;
  const aviso = tipo === 'NOTA_AVISO' ? original : cargo?.notaAvisoId
    ? await prisma.notaAviso.findUnique({ where: { id: cargo.notaAvisoId } }) : null;
  const vinculo = aviso?.empresaId === original.empresaId ? cotizaciones.mapNotaAviso(aviso) : undefined;
  const referencia = vinculo ? 'AVISO:' + vinculo.id : cargo?.empresaId === original.empresaId
    ? 'CARGO:' + cargo.id : 'INFORME:' + id;
  const desglose = tipo === 'INFORME_COACTIVO' ? null
    : await cotizaciones.obtenerDesgloseDeudaConvenioEmpresa(original.empresaId, doc.fechaEmision).catch(() => null);
  const datos = { doc, e, vinculo, desglose: desglose && {
    numeroPatronal: desglose.numeroPatronal, aportesDevengados: desglose.aportesDevengados,
    actualizaciones: desglose.actualizaciones, intereses: desglose.intereses, multas: desglose.multas,
    periodosEnMoraLista: desglose.periodosEnMoraLista,
  } };
  return emitir({ origen: 'COBRANZA_MORA', referencia, empresaId: original.empresaId, tipo, usuario,
    familia: tipo + '_' + id, fecha: original.fechaEmision, nombre: tipo + '_' + id + '.pdf', datos,
    html: async () => {
      const v = p.escaparDatosHtml(datos);
      if (tipo === 'NOTA_AVISO') return p.notaAvisoHtml(v.doc, v.e, v.desglose, await obtenerLogo());
      if (tipo === 'NOTA_CARGO') return p.notaCargoHtml(v.doc, v.e, v.desglose, v.vinculo, await obtenerLogo());
      return p.informeCoactivoHtml(v.doc, v.e);
    },
  });
}

const ordenSchema = z.object({
  fechaReporte: z.iso.date(),
  fechaDepositoInicial: z.iso.date(),
  numeroCuotas: z.number().int().min(0).max(60).default(0),
  importeInicial: z.number().positive(),
}).strict();

async function ordenInicial(empresaId, solicitud, usuario) {
  const id = idValido(empresaId);
  const parseado = ordenSchema.safeParse(solicitud);
  if (!parseado.success) throw new ApiError(400, 'orden_invalida', 'Revise la fecha y el importe de la orden inicial.');
  const { fechaReporte, fechaDepositoInicial, numeroCuotas, importeInicial } = parseado.data;
  const e = await empresa(id);
  const deuda = await cotizaciones.obtenerDesgloseDeudaConvenioEmpresa(id, fechaReporte);
  if (!deuda.tieneDeudaEnBd || deuda.convenioVigenteActivo ||
    Math.round(importeInicial * 100) !== Math.round(deuda.cuotaInicial30 * 100)) {
    throw new ApiError(409, 'orden_no_disponible', 'Actualice la deuda oficial antes de emitir la orden de depósito.');
  }
  const banco = 'Banco Unión S.A.';
  const cuentaFiscal = '1-0000004928124';
  const orden = {
    bancoDepositoInicial: banco,
    cuentaFiscal,
    cuotaInicial: deuda.cuotaInicial30,
    fechaDepositoInicial,
    ufvReporte: Number(deuda.ufvReporte || 0),
    montoTotal: deuda.subtotalDeuda,
    numeroCuotas,
    numeroPatronal: deuda.numeroPatronal,
    saldoInsoluto: deuda.importeTotalFinanciar,
    periodosEnMoraLista: deuda.periodosEnMoraLista,
  };
  const p = plantilla();
  const clave = registro.revisionDe({ empresaId: id, fechaReporte, orden });
  return emitir({
    origen: 'ORDEN_PAGO_CONVENIO', referencia: clave, empresaId: id, tipo: 'ORDEN_PAGO_INICIAL', usuario,
    fecha: fechaReporte, nombre: 'Orden-Deposito-30-' + id + '.pdf', datos: { orden, e },
    html: async () => p.ordenPagoInicialHtml(p.escaparDatosHtml(e), p.escaparDatosHtml(orden), await obtenerLogo()),
  });
}

const ordenCuotaSchema = z.object({
  fechaPago: z.iso.date(),
}).strict();

async function ordenCuota(convenioId, cuotaId, solicitud, { usuario = null, empresaPortalId = null } = {}) {
  const convId = idValido(convenioId);
  const cuId = idValido(cuotaId);
  const parseado = ordenCuotaSchema.safeParse(solicitud);
  if (!parseado.success) {
    throw new ApiError(400, 'fecha_invalida', 'Seleccione una fecha válida (YYYY-MM-DD) para emitir la orden de depósito.');
  }
  const { fechaPago } = parseado.data;
  const convenio = await cotizaciones.obtenerConvenio(convId);
  const empresaId = convenio.cvp_empresa_id;
  if (empresaPortalId && Number(empresaPortalId) !== Number(empresaId)) {
    throw new ApiError(403, 'acceso_denegado', 'El convenio no pertenece a la empresa autenticada.');
  }
  const cuota = convenio.cuotas.find(c => c.id === cuId);
  if (!cuota) {
    throw new ApiError(404, 'cuota_no_encontrada', 'La cuota solicitada no pertenece al convenio.');
  }
  if (cuota.estado === 'PAGADA') {
    throw new ApiError(409, 'cuota_ya_pagada', 'Esta cuota ya se encuentra cancelada.');
  }
  const infoUfv = await cotizaciones.obtenerUfvTablaAmortizacion(fechaPago);
  const ufvDia = Number(infoUfv?.ufvDiaReporte || 0);
  if (infoUfv?.ufvDisponible === false || ufvDia <= 0) {
    throw new ApiError(409, 'ufv_no_disponible', infoUfv?.mensajeError || 'No existe UFV oficial del BCB publicada para la fecha seleccionada.');
  }
  const e = await empresa(empresaId);
  const acceso = await prisma.accesoPortal.findUnique({ where: { empresaId }, select: { numeroPatronal: true } }).catch(() => null);
  const meta = convenio.metadataAmortizacion || {};
  const cuotaBaseBs = Number(cuota.totalCuota || 0);
  const ufvBase = Number(cuota.ufvBase || meta.ufvReporte || 0);
  const cuotaUfv = Number(cuota.cuotaUfv || (ufvBase > 0 ? Number((cuotaBaseBs / ufvBase).toFixed(2)) : 0));
  const montoActualizadoBs = Number((cuotaUfv * ufvDia).toFixed(2));
  const diferenciaUfvBs = Number((montoActualizadoBs - cuotaBaseBs).toFixed(2));

  const datosOrden = {
    origenPortal: Boolean(empresaPortalId),
    numeroConvenio: convenio.cvp_numero_convenio,
    numeroCuota: cuota.numeroCuota,
    totalCuotas: convenio.cvp_numero_cuotas,
    razonSocial: meta.empresaNombre || e.mpr_razon_social,
    nit: meta.nit || e.mpr_nit,
    numeroPatronal: acceso?.numeroPatronal || meta.numeroPatronal || 'S/N',
    representanteLegal: e.mpr_representante_legal || e.mpr_razon_social,
    fechaVencimiento: dia(cuota.fechaVencimiento),
    cuotaBaseBs,
    cuotaUfv,
    fechaDeposito: fechaPago,
    ufvDia,
    diferenciaUfvBs,
    montoActualizadoBs,
    banco: 'Banco Unión S.A.',
    cuentaFiscal: '1-0000004928124',
  };
  const p = plantilla();
  return registro.emitir({
    origen: 'CONVENIO_PAGO',
    referencia: String(convId),
    empresaId,
    tipo: 'ORDEN_CUOTA_' + cuota.id,
    titulo: tipos.ORDEN_DEPOSITO_CUOTA,
    gestion: Number(fechaPago.slice(0, 4)),
    revision: registro.revisionDe(datosOrden),
    usuarioId: usuario?.id,
    nombre: `Orden_Cuota_${cuota.numeroCuota}_${convId}.pdf`,
    renderizar: async () => htmlPdf(p.ordenDepositoCuotaHtml(p.escaparDatosHtml(datosOrden), await obtenerLogo())),
  });
}

async function notaAvisoDesdeMora({ empresaId, fila, usuarioId = null }) {
  const id = idValido(empresaId);
  const p = plantilla();
  const e = await empresa(id);
  const existente = typeof prisma.notaAviso?.findFirst === 'function'
    ? await prisma.notaAviso.findFirst({
      where: { empresaId: id, estado: { not: 'ANULADA' } },
      orderBy: { id: 'desc' },
    })
    : null;
  const fechaEmision = existente?.fechaEmision || new Date();
  const numeroNota = existente?.numeroNota || `NAV-${id}-${String(fila.primerVencimientoMora || dia(fechaEmision)).replace(/[^0-9A-Za-z-]/g, '')}`;
  const periodosLista = (fila.periodosSeleccionados || fila.detallePeriodos || []).map(per => per.periodo).filter(Boolean);
  const periodosDetalle = (fila.periodosSeleccionados || fila.detallePeriodos || []).map(per => ({
    periodo: per.periodo,
    capital: Number(per.capital || 0),
    actualizacionUfv: Number(per.actualizacionUfv || 0),
    intereses: Number(per.intereses || 0),
    multas: Number(per.multas || 0),
    total: Number(per.total || 0),
  }));
  const doc = {
    id: existente?.id || 0,
    empresaId: id,
    numeroNota,
    fechaEmision: dia(fechaEmision),
    montoNotificado: Number(fila.montoDeuda || 0),
    periodosDeudores: fila.periodosEnMora || null,
  };
  const desglose = {
    numeroPatronal: fila.numeroPatronal || 'S/N',
    aportesDevengados: Number(fila.desgloseMora?.capital ?? fila.desgloseDeuda?.capital ?? 0),
    actualizaciones: Number(fila.desgloseMora?.actualizacionUfv ?? fila.desgloseDeuda?.actualizacionUfv ?? 0),
    intereses: Number(fila.desgloseMora?.intereses ?? fila.desgloseDeuda?.intereses ?? 0),
    multas: Number(fila.desgloseMora?.multas ?? fila.desgloseDeuda?.multas ?? 0),
    periodosEnMoraLista: periodosLista,
    periodosDetalle,
  };
  const referencia = existente ? `AVISO:${existente.id}` : `AVISO_MORA:${id}:${fila.primerVencimientoMora || dia(fechaEmision)}`;
  const familia = existente ? `NOTA_AVISO_${existente.id}` : `NOTA_AVISO_MORA_${id}`;
  const datos = { doc, e, desglose };
  return emitir({
    origen: 'COBRANZA_MORA',
    referencia,
    empresaId: id,
    tipo: 'NOTA_AVISO',
    familia,
    usuario: { id: usuarioId ?? null },
    fecha: fechaEmision,
    nombre: `Nota_de_Aviso_${(fila.numeroPatronal || id).toString().replace(/[^0-9A-Za-z_-]/g, '_')}.pdf`,
    datos,
    html: async () => {
      const v = p.escaparDatosHtml(datos);
      return p.notaAvisoHtml(v.doc, v.e, v.desglose, await obtenerLogo());
    },
  });
}

async function notaCargoDesdeMora({ empresaId, fila, usuarioId = null }) {
  const id = idValido(empresaId);
  const p = plantilla();
  const e = await empresa(id);
  const avisoDb = typeof prisma.notaAviso?.findFirst === 'function'
    ? await prisma.notaAviso.findFirst({
      where: { empresaId: id, estado: { not: 'ANULADA' } },
      orderBy: { id: 'desc' },
    })
    : null;
  const notifAviso = typeof prisma.notificacionMora?.findFirst === 'function'
    ? await prisma.notificacionMora.findFirst({
      where: { empresaId: id, etapaAccion: 'NOTA_DE_AVISO', estado: { in: ['ENVIADO', 'SIMULADO'] } },
      orderBy: { enviadoEn: 'desc' },
    })
    : null;
  if (!avisoDb && !notifAviso) {
    throw new ApiError(409, 'nota_aviso_requerida', 'No se puede emitir una Nota de Cargo sin una Nota de Aviso previa.');
  }
  const cargoDb = typeof prisma.notaCargo?.findFirst === 'function'
    ? await prisma.notaCargo.findFirst({
      where: { empresaId: id, estado: { not: 'ANULADA' } },
      orderBy: { id: 'desc' },
    })
    : null;
  const fechaEmision = cargoDb?.fechaEmision || new Date();
  const numeroNota = cargoDb?.numeroNota || `NC-${id}-${String(fila.primerVencimientoMora || dia(fechaEmision)).replace(/[^0-9A-Za-z-]/g, '')}`;
  const montoBase = Number(fila.montoDeuda || 0);
  const recargo3Pct = Number((montoBase * 0.03).toFixed(2));
  const totalConRecargo = Number((montoBase + recargo3Pct).toFixed(2));
  const periodosLista = (fila.periodosSeleccionados || fila.detallePeriodos || []).map(per => per.periodo).filter(Boolean);
  const periodosDetalle = (fila.periodosSeleccionados || fila.detallePeriodos || []).map(per => ({
    periodo: per.periodo,
    capital: Number(per.capital || 0),
    actualizacionUfv: Number(per.actualizacionUfv || 0),
    intereses: Number(per.intereses || 0),
    multas: Number(per.multas || 0),
    total: Number(per.total || 0),
  }));
  const doc = {
    id: cargoDb?.id || 0,
    empresaId: id,
    numeroNota,
    fechaEmision: dia(fechaEmision),
    montoBase,
    recargo3Pct,
    totalConRecargo,
    observaciones: fila.periodosEnMora || null,
  };
  const fechaAvisoBase = avisoDb?.fechaEmision || notifAviso.enviadoEn;
  const vinculo = {
    id: avisoDb?.id || 0,
    empresaId: id,
    numeroNota: avisoDb?.numeroNota || `NAV-${id}-${String(fila.primerVencimientoMora || dia(fechaAvisoBase)).replace(/[^0-9A-Za-z-]/g, '')}`,
    fechaEmision: dia(fechaAvisoBase),
    archivoFirmadoFecha: dia(notifAviso?.enviadoEn || avisoDb?.archivoFirmadoFecha || fechaAvisoBase),
  };
  const desglose = {
    numeroPatronal: fila.numeroPatronal || 'S/N',
    aportesDevengados: Number(fila.desgloseMora?.capital ?? fila.desgloseDeuda?.capital ?? 0),
    actualizaciones: Number(fila.desgloseMora?.actualizacionUfv ?? fila.desgloseDeuda?.actualizacionUfv ?? 0),
    intereses: Number(fila.desgloseMora?.intereses ?? fila.desgloseDeuda?.intereses ?? 0),
    multas: Number(fila.desgloseMora?.multas ?? fila.desgloseDeuda?.multas ?? 0),
    periodosEnMoraLista: periodosLista,
    periodosDetalle,
  };
  const referencia = avisoDb ? `AVISO:${avisoDb.id}` : `CARGO_MORA:${id}:${fila.primerVencimientoMora || dia(fechaEmision)}`;
  const familia = cargoDb ? `NOTA_CARGO_${cargoDb.id}` : `NOTA_CARGO_MORA_${id}`;
  const datos = { doc, e, vinculo, desglose };
  return emitir({
    origen: 'COBRANZA_MORA',
    referencia,
    empresaId: id,
    tipo: 'NOTA_CARGO',
    familia,
    usuario: { id: usuarioId ?? null },
    fecha: fechaEmision,
    nombre: `Nota_de_Cargo_${(fila.numeroPatronal || id).toString().replace(/[^0-9A-Za-z_-]/g, '_')}.pdf`,
    datos,
    html: async () => {
      const v = p.escaparDatosHtml(datos);
      return p.notaCargoHtml(v.doc, v.e, v.desglose, v.vinculo, await obtenerLogo());
    },
  });
}

module.exports = { deConvenio, deCobranza, ordenInicial, ordenCuota, notaAvisoDesdeMora, notaCargoDesdeMora };
