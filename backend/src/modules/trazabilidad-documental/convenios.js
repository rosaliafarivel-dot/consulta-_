const path = require('node:path');
const { readFile } = require('node:fs/promises');
const qrLocal = require('qrcode-generator');
const { z } = require('zod');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const cotizaciones = require('../cotizaciones/cotizaciones.service');
const registro = require('./documentos.service');
const { htmlPdf } = require('./html-pdf');

const tipos = {
  AMORTIZACION: 'Tabla de amortización',
  RECIBO_CUOTA: 'Recibo de amortización de cuota',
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
  };
}
async function empresa(id) {
  const encontrada = await prisma.empresa.findUnique({ where: { id }, select: {
    id: true, razonSocial: true, nit: true, representanteLegal: true, direccion: true, telefono: true,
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
  return emitir({ origen: 'CONVENIO_PAGO', referencia: id, empresaId, tipo, usuario,
    familia: cuota ? 'RECIBO_CUOTA_' + cuota.id : tipo, fecha: convenio.cvp_fecha_suscripcion,
    nombre: cuota ? 'Recibo_Cuota_' + cuota.numeroCuota + '_' + id + '.pdf' : 'Tabla_Amortizacion_' + id + '.pdf',
    datos,
    html: () => cuota ? p.reciboCuotaHtml(p.escaparDatosHtml(convenio), p.escaparDatosHtml(cuota), p.escaparDatosHtml(e))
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
  numeroCuotas: z.number().int().min(1).max(60),
  importeInicial: z.number().positive(),
}).strict();

async function ordenInicial(empresaId, solicitud, usuario) {
  const id = idValido(empresaId);
  const parseado = ordenSchema.safeParse(solicitud);
  if (!parseado.success) throw new ApiError(400, 'orden_invalida', 'Revise la fecha y las cuotas de la orden inicial.');
  const { fechaReporte, fechaDepositoInicial, numeroCuotas, importeInicial } = parseado.data;
  const e = await empresa(id);
  const deuda = await cotizaciones.obtenerDesgloseDeudaConvenioEmpresa(id, fechaReporte);
  if (!deuda.tieneDeudaEnBd || deuda.enProcesoJudicial || deuda.convenioVigenteActivo ||
    Math.round(importeInicial * 100) !== Math.round(deuda.cuotaInicial30 * 100)) {
    throw new ApiError(409, 'orden_no_disponible', 'Actualice la deuda oficial antes de emitir la orden de depósito.');
  }
  const banco = 'Banco Unión S.A.';
  const orden = { bancoDepositoInicial: banco, cuotaInicial: deuda.cuotaInicial30, fechaDepositoInicial,
    montoTotal: deuda.subtotalDeuda, numeroCuotas, numeroPatronal: deuda.numeroPatronal, saldoInsoluto: deuda.importeTotalFinanciar,
    periodosEnMoraLista: deuda.periodosEnMoraLista };
  // Este código preexistente identifica datos de pago en la plantilla. El QR
  // documental, agregado por el motor, contiene exclusivamente la URL pública.
  const qrPago = qrLocal(0, 'M');
  qrPago.addData(['CSCRA|CONVENIO_DS25714|PAGO_30_INICIAL', 'ENTIDAD=Caja de Salud de Caminos y R.A.',
    'BANCO=' + banco, 'CUENTA=1-0000000', 'EMPRESA=' + e.mpr_razon_social, 'NIT=' + e.mpr_nit,
    'PATRONAL=' + deuda.numeroPatronal, 'MONEDA=BOB', 'IMPORTE_EXACTO=' + deuda.cuotaInicial30.toFixed(2),
    'FECHA_LIMITE=' + fechaDepositoInicial, 'SOLO_30_PCT=SI'].join('\n'));
  qrPago.make();
  const p = plantilla();
  const clave = registro.revisionDe({ empresaId: id, fechaReporte, orden });
  return emitir({
    origen: 'ORDEN_PAGO_CONVENIO', referencia: clave, empresaId: id, tipo: 'ORDEN_PAGO_INICIAL', usuario,
    fecha: fechaReporte, nombre: 'Formulario-Pago-30-' + id + '.pdf', datos: { orden, e },
    html: async () => p.ordenPagoInicialHtml(p.escaparDatosHtml(e), {
      ...p.escaparDatosHtml(orden), qrPago30DataUrl: 'data:image/svg+xml;base64,' + Buffer.from(qrPago.createSvgTag(4, 16)).toString('base64'),
    }, await obtenerLogo()),
  });
}

module.exports = { deConvenio, deCobranza, ordenInicial };
