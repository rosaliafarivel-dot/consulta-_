const prisma = require('../../config/prisma-client');
const { sedeDeSolicitud } = require('../../middleware/sede-afiliacion');
const { cargarSedesAfiliacion, filtroRegional } = require('../../middleware/regional-afiliacion');
const { sqlDeRegistro } = require('../../middleware/sql-sede');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');
const ApiError = require('../../utils/api-error');

const MAX_FILAS = 20_000;
const CI = /^(\d{1,10})(?:\s*-\s*([A-Z0-9]{1,16}))?$/;
const texto = (valor) => typeof valor === 'string' ? valor.trim() : '';

function validarFilas(filas) {
  if (!Array.isArray(filas) || filas.length < 1 || filas.length > MAX_FILAS) {
    throw new ApiError(400, 'planilla_invalida', 'Envíe entre 1 y 20.000 filas válidas de la planilla.');
  }
  const documentos = new Set();
  return filas.map((fila, indice) => {
    const referencia = texto(fila?.id);
    const nombreCompleto = texto(fila?.nombre).replace(/\s+/g, ' ');
    const ci = CI.exec(texto(fila?.documento).toUpperCase().replace(/^CI\s+/, ''));
    if (!referencia || referencia.length > 80 || !nombreCompleto || nombreCompleto.length > 200 ||
        !/^[-\p{L}\p{M} ,.'’]+$/u.test(nombreCompleto) || !/\p{L}/u.test(nombreCompleto) || !ci) {
      throw new ApiError(400, 'fila_planilla_invalida', `La fila válida n.º ${indice + 1} debe incluir ID, nombre y un CI como 5765312 o 5765312-1A.`);
    }
    const numeroDocumento = ci[1];
    const complemento = ci[2] ?? '';
    const clave = `${numeroDocumento}-${complemento}`;
    if (documentos.has(clave)) {
      throw new ApiError(400, 'ci_planilla_duplicado', `La fila válida n.º ${indice + 1} repite el carnet de otra fila.`);
    }
    documentos.add(clave);
    return { referencia, nombreCompleto, numeroDocumento, complemento };
  });
}

function validarEmpresaId(id) {
  const empresaId = Number(id);
  if (!Number.isSafeInteger(empresaId) || empresaId < 1 || empresaId > 2147483647) {
    throw new ApiError(400, 'empresa_invalida', 'Identificador de empresa inválido.');
  }
  return empresaId;
}

async function listarPlanillaGuardada(id, req) {
  const empresaId = validarEmpresaId(id);
  if (!await prisma.empresa.findUnique({ where: { id: empresaId }, select: { id: true } })) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe.');
  }
  const vistaGlobal = esSesionPrincipal(req) && !req.sedeOperacionId;
  const sedeId = vistaGlobal ? null : sedeDeSolicitud(req);
  if (sedeId) await cargarSedesAfiliacion(prisma, sedeId, req);
  const filas = await prisma.ingresoPlanillaAfiliacion.findMany({
    where: { empresaId, ...(sedeId ? { sedeId: filtroRegional(sedeId, req) } : {}) },
    distinct: ['numeroDocumento', 'complemento'],
    orderBy: [{ actualizadoEn: 'desc' }, { numeroDocumento: 'asc' }, { complemento: 'asc' }, { sedeId: 'asc' }],
    select: { referencia: true, nombreCompleto: true, numeroDocumento: true, complemento: true },
  });
  return filas.map(fila => ({
    id: fila.referencia,
    nombre: fila.nombreCompleto,
    documento: [fila.numeroDocumento, fila.complemento].filter(Boolean).join('-'),
  }));
}

async function importarPlanilla(id, filas, req) {
  const empresaId = validarEmpresaId(id);
  const sedeId = sedeDeSolicitud(req);
  const ingresos = validarFilas(filas);
  // Una sola instrucción permite repetir una carga o corregir filas sin borrar otras planillas.
  const guardadas = await sqlDeRegistro(prisma, 'empresa', { id: empresaId }, () => prisma.$executeRaw`
    INSERT INTO "ingresos_planilla_afiliacion" (
      "sede_establecimiento_id", "ipa_empresa_id", "ipa_numero_documento", "ipa_complemento",
      "ipa_referencia", "ipa_nombre_completo"
    )
    SELECT ${sedeId}::int, ${empresaId}::int, fila."numeroDocumento", fila."complemento",
      fila."referencia", fila."nombreCompleto"
    FROM jsonb_to_recordset(${JSON.stringify(ingresos)}::jsonb)
      AS fila("numeroDocumento" text, "complemento" text, "referencia" text, "nombreCompleto" text)
    ORDER BY fila."numeroDocumento", fila."complemento"
    ON CONFLICT ("sede_establecimiento_id", "ipa_empresa_id", "ipa_numero_documento", "ipa_complemento")
    DO UPDATE SET "ipa_referencia" = EXCLUDED."ipa_referencia",
      "ipa_nombre_completo" = EXCLUDED."ipa_nombre_completo", "ipa_actualizado_en" = CURRENT_TIMESTAMP
  `);
  return { guardadas };
}

async function buscarEnPlanillas({ numeroDocumento: valor, complemento: valorComplemento }, req) {
  const numeroDocumento = texto(valor);
  const complemento = texto(valorComplemento).toUpperCase();
  if (!/^\d{1,10}$/.test(numeroDocumento) || !/^[A-Z0-9]{0,16}$/.test(complemento)) {
    throw new ApiError(400, 'ci_invalido', 'Ingrese un número de carnet válido.');
  }
  const sedeId = sedeDeSolicitud(req);
  await cargarSedesAfiliacion(prisma, sedeId, req);
  const alcance = filtroRegional(sedeId, req);
  const filas = await prisma.ingresoPlanillaAfiliacion.findMany({
    where: { sedeId: alcance, numeroDocumento, ...(complemento ? { complemento } : {}) },
    distinct: ['empresaId', 'complemento'],
    orderBy: [{ actualizadoEn: 'desc' }, { sedeId: 'asc' }],
    select: {
      nombreCompleto: true, complemento: true,
      empresa: { select: { id: true, razonSocial: true, numeroPatronal: true } },
    },
  });
  if (!filas.length) return [];

  const existentes = await prisma.persona.findMany({
    where: { establecimientoId: alcance, tipoDocumento: 'CI', numeroDocumento },
    select: { id: true, complemento: true },
  });
  const porComplemento = new Map(existentes.map(p => [p.complemento?.toUpperCase() ?? '', p.id]));
  return filas.map(fila => ({ ...fila, personaId: porComplemento.get(fila.complemento) ?? null }));
}

module.exports = { importarPlanilla, buscarEnPlanillas, listarPlanillaGuardada };
