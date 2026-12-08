const path = require('node:path');
const { readFile } = require('node:fs/promises');
const { PDFDocument } = require('pdf-lib');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const registro = require('./documentos.service');

const titulos = {
  PLANILLA_SUELDOS: 'Planilla salarial',
  LIQUIDACION_MORA: 'Liquidación de aportes y mora',
  COT_01: 'Formulario COT-01',
  PAQUETE_TRAMITE: 'Paquete documental del trámite',
};
const tiposRestringidos = ['COT_01', 'PAQUETE_TRAMITE'];

const NOMBRES_MESES_PORTAL = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

async function cotBloqueado(empresaId, gestion = null, mes = null) {
  const convenio = await require('../cotizaciones/cotizaciones.service').obtenerHabilitacionPlanillasEmpresa(empresaId);
  if (!(convenio?.habilitado && convenio.cotBloqueado)) return false;
  if (gestion && mes && Array.isArray(convenio.mesesHabilitados) && convenio.mesesHabilitados.length > 0) {
    const nombreMes = NOMBRES_MESES_PORTAL[Number(mes) - 1] || '';
    const claveNum = `${Number(gestion)}-${String(Number(mes)).padStart(2, '0')}`;
    const claveTxt = `${nombreMes} ${Number(gestion)}`.toLowerCase();
    return convenio.mesesHabilitados.some(m => {
      const norm = String(m || '').trim().toLowerCase();
      return norm === claveTxt || norm === claveNum;
    });
  }
  return true;
}

async function alcancePortal(empresaId) {
  return {
    estado: 'VIGENTE',
    expediente: { empresaId, origen: { in: ['PLANILLA_SALARIOS', 'GESTION_PLANILLAS', 'OPERACION_PAGO'] } },
    ...(await cotBloqueado(empresaId) && { tipo: { notIn: tiposRestringidos } }),
  };
}

function plantilla() {
  const ruta = '../../../generated/documentos/app/features/cotizaciones/';
  const { PortalDocumentosPlantilla } = require(ruta + 'portal-empleador/services/portal-documentos-plantilla');
  const { datosPdfPortal } = require(ruta + 'planillas/documentos-portal');
  const logo = () => readFile(path.resolve(__dirname, '../../../../frontend/src/assets/icon/logo-cscra.png'))
    .then(bytes => 'data:image/png;base64,' + bytes.toString('base64'));
  return { pdf: new PortalDocumentosPlantilla(logo), datosPdfPortal };
}

const periodo = (gestion, mes) => gestion + '-' + String(mes).padStart(2, '0');

function expedienteDePlanilla(planilla) {
  let formulario = planilla.portalDatos?.formulario;
  const referencia = /(?:^|\n)LIQUIDACION_PORTAL:(\{[^\n]+\})\s*$/.exec(planilla.observaciones || '')?.[1];
  if (referencia) formulario = { ...JSON.parse(referencia).cot01, ...formulario };
  return {
    codigo: planilla.codigoTramite, gestion: planilla.periodoGestion, mes: planilla.periodoMes,
    presentadaEn: planilla.presentadaEn, portal: { ...planilla.portalDatos, formulario },
  };
}

async function generar(expediente, origen, tipo, usuarioId, historico = false) {
  if (!Object.hasOwn(titulos, tipo) || !expediente?.portal?.trabajadores?.length ||
    !expediente.portal.liquidacion?.resultado || !expediente.portal.liquidacion.parametrosInstitucionales ||
    !expediente.presentadaEn || !expediente.codigo) {
    throw new ApiError(404, 'fuente_documental_no_disponible', 'El trámite no contiene una fuente documental oficial.');
  }
  const { pdf, datosPdfPortal } = plantilla();
  const datos = datosPdfPortal(expediente);
  const disponibles = pdf.obtenerDocumentosDisponibles(datos);
  const elegidos = tipo === 'PAQUETE_TRAMITE' ? disponibles : disponibles.filter(d => d.tipo === tipo);
  if (!elegidos.length) throw new ApiError(404, 'tipo_documental_no_disponible', 'El tipo documental no corresponde al trámite.');

  return registro.emitir({
    origen: 'PLANILLA_SALARIOS', referencia: String(origen.id), empresaId: origen.empresaId,
    gestion: expediente.gestion, periodo: periodo(expediente.gestion, expediente.mes),
    tipo, titulo: titulos[tipo], revision: expediente.codigo + ':' + new Date(expediente.presentadaEn).toISOString(),
    usuarioId, historico,
    vigente: async tx => {
      const planilla = await tx.planillaSalarios.findUnique({ where: { id: origen.id },
        select: { codigoTramite: true, presentadaEn: true, estado: true } });
        return planilla?.codigoTramite === expediente.codigo && !['BORRADOR', 'RECHAZADA', 'OBSERVADA'].includes(planilla.estado) &&
        Number(planilla.presentadaEn) === Number(new Date(expediente.presentadaEn));
    },
    nombre: tipo === 'PAQUETE_TRAMITE' ? 'Documentos_' + expediente.codigo + '.pdf' : elegidos[0].nombreArchivo,
    renderizar: async () => {
      if (tipo !== 'PAQUETE_TRAMITE') {
        const { doc } = await pdf.construirDocumento(tipo, datos);
        return Buffer.from(doc.output('arraybuffer'));
      }
      const paquete = await PDFDocument.create();
      for (const item of elegidos) {
        const { doc } = await pdf.construirDocumento(item.tipo, datos);
        const original = await PDFDocument.load(doc.output('arraybuffer'));
        for (const pagina of await paquete.copyPages(original, original.getPageIndices())) paquete.addPage(pagina);
      }
      return Buffer.from(await paquete.save());
    },
  });
}

async function propio(codigo, empresaId, tipo) {
  const planilla = await prisma.planillaSalarios.findFirst({ where: {
    codigoTramite: codigo, empresaId, presentadaEn: { not: null }, estado: { notIn: ['BORRADOR', 'RECHAZADA', 'OBSERVADA'] },
  } });
  if (!planilla) {
    throw new ApiError(404, 'tramite_no_encontrado', 'Documento no disponible para este trámite.');
  }
  if (tiposRestringidos.includes(tipo) && await cotBloqueado(empresaId, original.periodoGestion, original.periodoMes)) {
    throw new ApiError(403, 'cot01_bloqueado', 'El formulario COT-01 seguirá bloqueado hasta la cancelación del convenio.');
  }
  return generar(expedienteDePlanilla(planilla), planilla, tipo, undefined, false);
}

async function listarTramite(codigo, empresaId) {
  const declaracion = await prisma.declaracionGestion.findFirst({ where: { codigo, empresaId },
    select: { id: true, planillaId: true, estado: true } });
  if (['RECHAZADA', 'OBSERVADA'].includes(declaracion?.estado)) return [];
  const planilla = declaracion?.planillaId
    ? await prisma.planillaSalarios.findUnique({ where: { id: declaracion.planillaId }, select: { id: true, estado: true, codigoTramite: true } })
    : await prisma.planillaSalarios.findFirst({
      where: { codigoTramite: codigo, empresaId, presentadaEn: { not: null } }, select: { id: true, estado: true, codigoTramite: true },
    });
  if (!planilla && !declaracion) return [];
  if (planilla && (['BORRADOR', 'RECHAZADA', 'OBSERVADA'].includes(planilla.estado) || planilla.codigoTramite !== codigo)) return [];
  const fuentes = [];
  if (planilla) fuentes.push({ origen: 'PLANILLA_SALARIOS', referencia: String(planilla.id) });
  if (declaracion) {
    fuentes.push({ origen: 'GESTION_PLANILLAS', referencia: declaracion.id });
    const operaciones = await prisma.periodoOperacionGestion.findMany({
      where: { empresaId, declaracion: planilla ? { planillaId: planilla.id } : { id: declaracion.id }, operacion: { recibo: { isNot: null } } },
      select: { operacionId: true },
    });
    fuentes.push(...operaciones.map(op => ({ origen: 'OPERACION_PAGO', referencia: op.operacionId })));
  }
  return registro.listar({ AND: [await alcancePortal(empresaId), { expediente: { OR: fuentes } }] });
}

async function institucional(id, tipo, usuario, control) {
  const expediente = await require('../gestion-planillas/gestion.service').documentosPortal(id, usuario, control);
  const original = await prisma.declaracionGestion.findUniqueOrThrow({
    where: { id }, select: { planillaId: true, empresaId: true, planilla: { select: { codigoTramite: true, presentadaEn: true } } },
  });
  const vigente = original.planilla?.codigoTramite === expediente.codigo &&
    Number(original.planilla.presentadaEn) === Number(new Date(expediente.presentadaEn));
  return generar(expediente, { id: original.planillaId, empresaId: original.empresaId }, tipo, usuario.id, !vigente);
}

module.exports = { propio, institucional, expedienteDePlanilla, alcancePortal, listarTramite };
