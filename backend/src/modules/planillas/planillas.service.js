const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');


/**
 * Planillas de cotización de una empresa.
 *
 * Una planilla es lo que la empresa **declara** por un mes devengado: cuántos
 * empleados tiene y cuánto aporta. Los montos no van en la cabecera sino en el
 * detalle, un renglón por tipo de asegurado, así que una planilla produce
 * varios registros. Los totales se calculan sumando esos renglones y no se
 * guardan, para que no puedan quedar en desacuerdo con el detalle.
 *
 * Los tipos de asegurado nacieron de las condiciones de la afiliación y
 * siguen coincidiendo, pero se declaran acá: ver TIPOS_ASEGURADO.
 */

/**
 * Tipos de asegurado que desglosa el detalle de la planilla.
 *
 * Nacieron como las condiciones de la afiliación y siguen coincidiendo, pero
 * ya **no se importan de ahí**: una condición nueva en el padrón no tiene por
 * qué convertirse en un renglón de una planilla de cotización. Es el caso de
 * DERECHOHABIENTE, que es beneficiario de un titular y por eso ya se cuenta en
 * `cantidadBeneficiarios` de cada renglón; agregarlo como tipo lo contaría dos
 * veces. Si alguna vez hace falta uno nuevo acá, se agrega acá.
 */
const TIPOS_ASEGURADO = ['TRABAJADOR', 'RENTISTA', 'OTROS'];
const MONTO_MAXIMO = 999999999999.99; // lo que admite Decimal(14, 2)

const conDetalles = { detalles: { orderBy: { tipoAsegurado: 'asc' } } };

async function listarPorEmpresa(empresaId) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await prisma.empresa.findUnique({ where: { id } });
  if (!empresa) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  const planillas = await prisma.planillaCotizacion.findMany({
    where: { empresaId: id },
    include: conDetalles,
    orderBy: [{ periodoGestion: 'desc' }, { periodoMes: 'desc' }],
  });
  return planillas.map(mapPlanilla);
}

async function obtener(id) {
  const planilla = await prisma.planillaCotizacion.findUnique({
    where: { id: enteroPositivo(id, 'id') },
    include: conDetalles,
  });
  if (!planilla) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla no existe');
  }
  return mapPlanilla(planilla);
}

async function crear(empresaId, datos) {
  const id = enteroPositivo(empresaId, 'empresaId');
  const empresa = await prisma.empresa.findUnique({ where: { id } });
  if (!empresa) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  const cabecera = cabeceraDesdeEntrada(datos);
  const detalles = detallesDesdeEntrada(datos.detalles);

  const creada = await prisma.planillaCotizacion
    .create({
      data: { empresaId: id, ...cabecera, detalles: { create: detalles } },
      include: conDetalles,
    })
    .catch(traducirPeriodoDuplicado);
  return mapPlanilla(creada);
}

async function actualizar(id, datos) {
  const planillaId = enteroPositivo(id, 'id');
  const existente = await prisma.planillaCotizacion.findUnique({ where: { id: planillaId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla no existe');
  }
  const cabecera = cabeceraDesdeEntrada(datos);
  const detalles = detallesDesdeEntrada(datos.detalles);

  // El detalle se reemplaza entero: es más simple y más seguro que casar
  // renglón por renglón, y la planilla se edita como una unidad.
  const actualizada = await prisma
    .$transaction(async (tx) => {
      await tx.detallePlanillaCotizacion.deleteMany({ where: { planillaId } });
      return tx.planillaCotizacion.update({
        where: { id: planillaId },
        data: { ...cabecera, detalles: { create: detalles } },
        include: conDetalles,
      });
    })
    .catch(traducirPeriodoDuplicado);
  return mapPlanilla(actualizada);
}

async function eliminar(id) {
  const planillaId = enteroPositivo(id, 'id');
  const existente = await prisma.planillaCotizacion.findUnique({ where: { id: planillaId } });
  if (!existente) {
    throw new ApiError(404, 'planilla_no_encontrada', 'La planilla no existe');
  }
  // Los renglones se van con ella por la cascada declarada en el esquema.
  await prisma.planillaCotizacion.delete({ where: { id: planillaId } });
}

// ── Entrada ──────────────────────────────────────────────────────────────────

function enteroPositivo(valor, campo) {
  const n = Number(valor);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un entero positivo`);
  }
  return n;
}

/** Entero declarado (cantidades): cero es válido, negativo no. */
function enteroNoNegativo(valor, campo) {
  const n = Number(valor ?? 0);
  if (!Number.isInteger(n) || n < 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un entero mayor o igual a cero`);
  }
  return n;
}

/** Monto en bolivianos, con dos decimales. Cero es válido, negativo no. */
function monto(valor, campo) {
  const n = Number(valor ?? 0);
  if (!Number.isFinite(n) || n < 0) {
    throw new ApiError(400, 'datos_invalidos', `${campo} debe ser un monto mayor o igual a cero`);
  }
  if (n > MONTO_MAXIMO) {
    throw new ApiError(400, 'datos_invalidos', `${campo} excede el máximo admitido`);
  }
  return Number(n.toFixed(2));
}

function cabeceraDesdeEntrada(d = {}) {
  const periodoMes = Number(d.periodoMes);
  if (!Number.isInteger(periodoMes) || periodoMes < 1 || periodoMes > 12) {
    throw new ApiError(400, 'datos_invalidos', 'periodoMes debe ser un mes entre 1 y 12');
  }
  const periodoGestion = Number(d.periodoGestion);
  const gestionMaxima = new Date().getFullYear() + 1;
  if (!Number.isInteger(periodoGestion) || periodoGestion < 1950 || periodoGestion > gestionMaxima) {
    throw new ApiError(400, 'datos_invalidos', `periodoGestion debe ser un año entre 1950 y ${gestionMaxima}`);
  }
  if (!d.fechaRegistro || String(d.fechaRegistro).trim() === '') {
    throw new ApiError(400, 'datos_invalidos', 'La fecha de registro de la planilla es requerida');
  }
  const fechaRegistro = new Date(d.fechaRegistro);
  if (Number.isNaN(fechaRegistro.getTime())) {
    throw new ApiError(400, 'datos_invalidos', 'La fecha de registro no es una fecha válida');
  }
  return {
    periodoGestion,
    periodoMes,
    fechaRegistro,
    numeroEmpleados: enteroNoNegativo(d.numeroEmpleados, 'numeroEmpleados'),
  };
}

/**
 * Renglones del detalle. Se descartan los tipos sin nada que declarar (todo en
 * cero): no aportan información y ensucian la planilla. Tiene que quedar al
 * menos uno, porque una planilla sin detalle no declara nada.
 */
function detallesDesdeEntrada(entrada) {
  if (!Array.isArray(entrada) || entrada.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La planilla necesita al menos un detalle por tipo de asegurado');
  }
  const vistos = new Set();
  const detalles = [];

  for (const fila of entrada) {
    const tipo = String(fila?.tipoAsegurado ?? '').trim().toUpperCase();
    if (!TIPOS_ASEGURADO.includes(tipo)) {
      throw new ApiError(400, 'datos_invalidos', `tipoAsegurado debe ser uno de: ${TIPOS_ASEGURADO.join(', ')}`);
    }
    if (vistos.has(tipo)) {
      throw new ApiError(400, 'datos_invalidos', `El tipo de asegurado ${tipo} está repetido en la planilla`);
    }
    vistos.add(tipo);

    const renglon = {
      tipoAsegurado: tipo,
      cantidadTitulares: enteroNoNegativo(fila.cantidadTitulares, `cantidadTitulares de ${tipo}`),
      cantidadBeneficiarios: enteroNoNegativo(fila.cantidadBeneficiarios, `cantidadBeneficiarios de ${tipo}`),
      montoTitulares: monto(fila.montoTitulares, `montoTitulares de ${tipo}`),
      montoBeneficiarios: monto(fila.montoBeneficiarios, `montoBeneficiarios de ${tipo}`),
    };
    const vacio = renglon.cantidadTitulares === 0 && renglon.cantidadBeneficiarios === 0
      && renglon.montoTitulares === 0 && renglon.montoBeneficiarios === 0;
    if (!vacio) detalles.push(renglon);
  }

  if (detalles.length === 0) {
    throw new ApiError(400, 'datos_invalidos', 'La planilla no declara ningún asegurado ni monto');
  }
  return detalles;
}

/** El índice único de (empresa, gestión, mes) hablando en castellano. */
function traducirPeriodoDuplicado(e) {
  if (e?.code === 'P2002') {
    throw new ApiError(409, 'periodo_duplicado', 'Esta empresa ya tiene una planilla registrada para ese mes');
  }
  throw e;
}

// ── Salida ───────────────────────────────────────────────────────────────────

/** Los Decimal de Prisma salen como número con dos decimales. */
const aNumero = (decimal) => Number(Number(decimal).toFixed(2));
const redondear = (n) => Math.round(n * 100) / 100;

function mapDetalle(d) {
  const montoTitulares = aNumero(d.montoTitulares);
  const montoBeneficiarios = aNumero(d.montoBeneficiarios);
  return {
    dpc_id: d.id,
    dpc_planilla_id: d.planillaId,
    dpc_tipo_asegurado: d.tipoAsegurado,
    dpc_cantidad_titulares: d.cantidadTitulares,
    dpc_cantidad_beneficiarios: d.cantidadBeneficiarios,
    dpc_monto_titulares: montoTitulares,
    dpc_monto_beneficiarios: montoBeneficiarios,
    dpc_monto_total: redondear(montoTitulares + montoBeneficiarios),
  };
}

function mapPlanilla(p) {
  const detalles = (p.detalles ?? []).map(mapDetalle);
  const suma = (campo) => redondear(detalles.reduce((acc, d) => acc + d[campo], 0));
  const totalTitulares = suma('dpc_monto_titulares');
  const totalBeneficiarios = suma('dpc_monto_beneficiarios');
  const asegurados = detalles.reduce(
    (acc, d) => acc + d.dpc_cantidad_titulares + d.dpc_cantidad_beneficiarios, 0,
  );

  return {
    plc_id: p.id,
    plc_empresa_id: p.empresaId,
    plc_periodo_gestion: p.periodoGestion,
    plc_periodo_mes: p.periodoMes,
    plc_fecha_registro: p.fechaRegistro.toISOString().slice(0, 10),
    plc_numero_empleados: p.numeroEmpleados,
    detalles,
    // Calculados, nunca guardados: siempre concuerdan con el detalle.
    plc_total_titulares: totalTitulares,
    plc_total_beneficiarios: totalBeneficiarios,
    plc_total_general: redondear(totalTitulares + totalBeneficiarios),
    plc_total_titulares_declarados: detalles.reduce((a, d) => a + d.dpc_cantidad_titulares, 0),
    plc_total_beneficiarios_declarados: detalles.reduce((a, d) => a + d.dpc_cantidad_beneficiarios, 0),
    plc_total_asegurados: asegurados,
  };
}

module.exports = {
  listarPorEmpresa, obtener, crear, actualizar, eliminar,
  mapPlanilla, TIPOS_ASEGURADO,
};
