const ApiError = require('../../utils/api-error');
const { normalizarTipoDocumento } = require('../../utils/documento-identidad');

const fechaCivil = (fecha) => fecha.toISOString().slice(0, 10);
const patronalCanonico = (valor) => String(valor ?? '').trim().replace(/^(\d{3})(\d{2})(\d{4})$/, '$1-$2-$3');

function limitesPeriodo(periodo) {
  const actual = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' }).format(new Date());
  if (typeof periodo !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(periodo) || periodo < '1900-01' || periodo > actual) {
    throw new ApiError(422, 'periodo_invalido', 'Seleccione un mes y año válidos hasta el período actual.');
  }
  const inicio = new Date(`${periodo}-01T00:00:00Z`);
  const fin = new Date(Date.UTC(inicio.getUTCFullYear(), inicio.getUTCMonth() + 1, 0));
  return { inicio, fin };
}

function identidadDe(persona) {
  return {
    tipoDocumento: normalizarTipoDocumento(persona.tipoDocumento),
    numeroDocumento: persona.numeroDocumento?.trim() ?? '',
    complemento: persona.complemento?.trim() ?? '',
    nombres: persona.nombres,
    primerApellido: persona.primerApellido,
    segundoApellido: persona.segundoApellido ?? '',
  };
}

async function consultarPadron(db, portal, periodo) {
  const { inicio, fin } = limitesPeriodo(periodo);
  const afiliaciones = await db.afiliacion.findMany({
    where: {
      empleadorId: portal.empresaId,
      condicion: { in: ['TRABAJADOR', 'RENTISTA', 'OTROS'] },
      fechaInicio: { lte: fin },
      OR: [{ fechaFin: null }, { fechaFin: { gte: inicio } }],
    },
    select: {
      id: true, estado: true, condicion: true, numeroPatronal: true, fechaInicio: true, fechaFin: true,
      persona: { select: {
        id: true, tipoDocumento: true, numeroDocumento: true, complemento: true,
        nombres: true, primerApellido: true, segundoApellido: true,
      } },
    },
    orderBy: { id: 'asc' },
    take: 10001,
  });
  if (afiliaciones.length > 10000) {
    throw new ApiError(422, 'padron_demasiado_grande', 'El padrón supera el límite de procesamiento de esta herramienta. Consulte a Cotizaciones.');
  }
  // Los trámites de baja titular cierran Afiliacion.fechaFin con el último día trabajado.
  // Los estados históricos requieren una fecha de cierre comprobable.
  const porPersona = new Map();
  for (const afiliacion of afiliaciones) {
    const activa = ['ACTIVA', 'ACTIVO'].includes(afiliacion.estado);
    const historica = ['INACTIVA', 'DESAFILIADA'].includes(afiliacion.estado) && !!afiliacion.fechaFin;
    if (afiliacion.estado === 'PENDIENTE') continue;
    const verificada = (activa || historica) && patronalCanonico(afiliacion.numeroPatronal) !== ''
      && patronalCanonico(afiliacion.numeroPatronal) === patronalCanonico(portal.numeroPatronal)
      && (!afiliacion.fechaFin || afiliacion.fechaFin >= afiliacion.fechaInicio);
    const id = afiliacion.persona.id;
    const previo = porPersona.get(id);
    if (previo && (previo.verificada || !verificada)) continue;
    porPersona.set(id, {
      id: `padron-${id}`,
      identidad: identidadDe(afiliacion.persona),
      tipoPersonal: afiliacion.condicion === 'RENTISTA' ? 'RENTISTA' : 'PERMANENTE',
      fechaIngreso: fechaCivil(afiliacion.fechaInicio),
      fechaBaja: afiliacion.fechaFin ? fechaCivil(afiliacion.fechaFin) : null,
      verificada,
    });
  }
  return [...porPersona.values()];
}

module.exports = { limitesPeriodo, consultarPadron };
