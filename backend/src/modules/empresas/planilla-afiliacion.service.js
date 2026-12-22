const prisma = require('../../config/prisma-client');
const { sedeDeSolicitud } = require('../../middleware/sede-afiliacion');
const { cargarSedesAfiliacion, filtroRegional } = require('../../middleware/regional-afiliacion');
const { sqlDeRegistro } = require('../../middleware/sql-sede');
const { esSesionPrincipal } = require('../../config/servidor-principal-local');
const ApiError = require('../../utils/api-error');
const { filtroTipoDocumento } = require('../../utils/documento-identidad');

const MAX_FILAS = 20_000;
const CI = /^(\d{1,10})(?:\s*-\s*([A-Z0-9]{1,16}))?$/;
const texto = (valor) => typeof valor === 'string' ? valor.trim() : '';
const normalizarTipo = valor => valor.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
const tiposDocumento = new Map([
  ['CEDULA DE IDENTIDAD', 'CI'], ['CERTIFICADO DE NACIMIENTO', 'CERT_NAC'],
  ['PASAPORTE', 'PAS'], ['CEDULA DE IDENTIDAD DE EXTRANJERO', 'CIE'],
  ['P', 'PAS'], ['CN', 'CERT_NAC'], ['CI', 'CI'], ['CERT_NAC', 'CERT_NAC'], ['PAS', 'PAS'], ['CIE', 'CIE'],
]);

function validarFilaCI(fila, indice) {
  const referencia = texto(fila?.id);
  const nombreCompleto = texto(fila?.nombre).replace(/\s+/g, ' ');
  const ci = CI.exec(texto(fila?.documento).toUpperCase().replace(/^CI\s+/, ''));
  if (!referencia || referencia.length > 80 || !nombreCompleto || nombreCompleto.length > 200 ||
      !/^[-\p{L}\p{M} ,.'’]+$/u.test(nombreCompleto) || !/\p{L}/u.test(nombreCompleto) || !ci) {
    throw new ApiError(400, 'fila_planilla_invalida', `La fila válida n.º ${indice + 1} debe incluir ID, nombre y un CI como 5765312 o 5765312-1A.`);
  }
  const numeroDocumento = ci[1];
  const complemento = ci[2] ?? '';
  return { referencia, nombreCompleto, numeroDocumento, complemento };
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
    where: { empresaId, tipoDocumento: 'CI', ...(sedeId ? { sedeId: filtroRegional(sedeId, req) } : {}) },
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

async function recuperarCarga(id, req) {
  const empresaId = validarEmpresaId(id);
  const global = esSesionPrincipal(req) && !req.sedeOperacionId;
  const sedeId = global ? null : sedeDeSolicitud(req);
  const carga = await prisma.cargaPlanillaAfiliacion.findFirst({
    where: { empresaId, ...(sedeId ? { sedeId } : {}) },
    orderBy: [{ actualizadoEn: 'desc' }, { sedeId: 'asc' }],
    select: { archivo: true, filas: true },
  });
  return carga ?? { archivo: 'Planilla guardada', filas: await listarPlanillaGuardada(id, req) };
}

function prepararCarga(filas) {
  if (!Array.isArray(filas) || !filas.length || filas.length > MAX_FILAS) {
    throw new ApiError(400, 'planilla_invalida', 'La planilla debe contener entre 1 y 20.000 filas.');
  }
  const claves = new Set();
  const ingresos = [];
  const guardadas = filas.map((f, i) => {
    if (!Array.isArray(f?.campos)) {
      const ingreso = validarFilaCI(f, i);
      const clave = ['CI', ingreso.numeroDocumento, ingreso.complemento].join(':');
      if (claves.has(clave)) throw new ApiError(400, 'documento_duplicado', 'Documento repetido en la planilla');
      claves.add(clave);
      ingresos.push({ ...ingreso, tipoDocumento: 'CI' });
      return { id: f?.id, nombre: f?.nombre, documento: f?.documento };
    }
    if (![17, 22].includes(f.campos.length) || f.campos.some(v => typeof v !== 'string' || v.length > 300)) {
      throw new ApiError(400, 'campos_invalidos', 'Revise las columnas de la fila ' + (i+1));
    }
    const campos = f.campos.map(v => v.trim());
    const tipo = tiposDocumento.get(normalizarTipo(campos[0]));
    const numero = campos[1].toUpperCase();
    const comp = campos[2].toUpperCase();
    const id = [tipo,numero,comp].join(':');
    const nombre = campos.slice(4,7).filter(Boolean).join(' ');
    const modalidad = campos.length === 22 ? campos[18].toUpperCase().replace(/\s+/g, '_') : '';
    const salario = campos.length === 22 ? campos[19].replace(',', '.') : '';
    const fechaLaboralInvalida = campos.length === 22 && [20, 21].some(indice => {
      const valor = campos[indice];
      if (!valor) return false;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) return true;
      const fecha = new Date(`${valor}T00:00:00.000Z`);
      return !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== valor;
    });
    if (!tipo || !(tipo === 'CI' ? /^\d{1,10}$/ : /^[A-Z0-9-]{1,40}$/).test(numero) ||
        !/^[A-Z0-9]{0,16}$/.test(comp) || !campos[4] || !campos[5] || nombre.length > 200 ||
        !/^[-\p{L}\p{M} ,.'’]+$/u.test(nombre) || claves.has(id) ||
        (modalidad && !['INDEFINIDO', 'LABORAL_EVENTUAL'].includes(modalidad)) ||
        (salario && !/^\d{1,12}(?:\.\d{1,2})?$/.test(salario)) || fechaLaboralInvalida) {
      throw new ApiError(400, 'fila_planilla_invalida', 'Documento o nombre inválido o repetido en la fila ' + (i+1));
    }
    claves.add(id);
    const documento = [numero,comp].filter(Boolean).join('-');
    ingresos.push({ referencia: id, tipoDocumento: tipo, nombreCompleto: nombre,
      numeroDocumento: numero, complemento: comp, campos });
    return { id, nombre, documento, campos };
  });
  return { guardadas, ingresos };
}

async function importarPlanilla(id, filas, req, archivo) {
  const empresaId = validarEmpresaId(id);
  const sedeId = sedeDeSolicitud(req);
  const { guardadas, ingresos } = prepararCarga(filas);
  const nombreArchivo = texto(archivo).slice(0,255) || 'Planilla guardada';
  // Confirmar juntos la última planilla y los carnets disponibles para altas.
  await sqlDeRegistro(prisma, 'empresa', { id: empresaId }, () => prisma.$transaction(async tx => {
    await tx.$executeRaw`
      INSERT INTO cargas_planilla_afiliacion (sede_establecimiento_id, empresa_id, archivo, filas)
      VALUES (${sedeId}, ${empresaId}, ${nombreArchivo}, ${JSON.stringify(guardadas)}::jsonb)
      ON CONFLICT (sede_establecimiento_id, empresa_id) DO UPDATE SET
        archivo = EXCLUDED.archivo, filas = EXCLUDED.filas, actualizado_en = CURRENT_TIMESTAMP
    `;
    if (ingresos.length) await tx.$executeRaw`
    INSERT INTO "ingresos_planilla_afiliacion" (
      "sede_establecimiento_id", "ipa_empresa_id", "ipa_numero_documento", "ipa_complemento",
      "ipa_referencia", "ipa_nombre_completo", "ipa_tipo_documento", "ipa_campos"
    )
    SELECT ${sedeId}::int, ${empresaId}::int, fila."numeroDocumento", fila."complemento",
      fila."referencia", fila."nombreCompleto", fila."tipoDocumento", fila.campos
    FROM jsonb_to_recordset(${JSON.stringify(ingresos)}::jsonb)
      AS fila("numeroDocumento" text, "complemento" text, "referencia" text, "nombreCompleto" text, "tipoDocumento" text, campos jsonb)
    ORDER BY fila."numeroDocumento", fila."complemento"
    ON CONFLICT ("sede_establecimiento_id", "ipa_empresa_id", "ipa_tipo_documento", "ipa_numero_documento", "ipa_complemento")
    DO UPDATE SET ipa_campos = EXCLUDED.ipa_campos, "ipa_referencia" = EXCLUDED."ipa_referencia",
      "ipa_nombre_completo" = EXCLUDED."ipa_nombre_completo", "ipa_actualizado_en" = CURRENT_TIMESTAMP
  `;
  }));
  return { guardadas: guardadas.length };
}

async function buscarEnPlanillas({ numeroDocumento: valor, complemento: valorComplemento, tipoDocumento: tipo = 'CI' }, req) {
  const numeroDocumento = texto(valor).toUpperCase();
  const tipoDocumento = tiposDocumento.get(normalizarTipo(texto(tipo)));
  const complemento = texto(valorComplemento).toUpperCase();
  if (!tipoDocumento || !(tipoDocumento === 'CI' ? /^\d{1,10}$/ : /^[A-Z0-9-]{1,40}$/).test(numeroDocumento) || !/^[A-Z0-9]{0,16}$/.test(complemento)) {
    throw new ApiError(400, 'documento_invalido', 'Revise el tipo, número y complemento del documento.');
  }
  const sedeId = sedeDeSolicitud(req);
  await cargarSedesAfiliacion(prisma, sedeId, req);
  const alcance = filtroRegional(sedeId, req);
  const filas = await prisma.ingresoPlanillaAfiliacion.findMany({
    where: { sedeId: alcance, tipoDocumento, numeroDocumento, ...(complemento ? { complemento } : {}) },
    distinct: ['empresaId', 'complemento'],
    orderBy: [{ actualizadoEn: 'desc' }, { sedeId: 'asc' }],
    select: {
      nombreCompleto: true, campos: true, complemento: true,
      empresa: { select: { id: true, razonSocial: true, numeroPatronal: true } },
    },
  });
  if (!filas.length) return [];

  const existentes = await prisma.persona.findMany({
    where: { establecimientoId: alcance, tipoDocumento: filtroTipoDocumento(tipoDocumento),
      numeroDocumento: { equals: numeroDocumento, mode: 'insensitive' } },
    select: { id: true, complemento: true },
  });
  const porComplemento = new Map(existentes.map(p => [p.complemento?.toUpperCase() ?? '', p.id]));
  return filas.map(fila => ({ ...fila, personaId: porComplemento.get(fila.complemento) ?? null }));
}

module.exports = { recuperarCarga, importarPlanilla, buscarEnPlanillas, listarPlanillaGuardada };
