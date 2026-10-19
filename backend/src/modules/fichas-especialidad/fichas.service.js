const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { calcularFpp, calcularEdadGestacional } = require('../../utils/obstetricia');

/**
 * Fichas clínicas por especialidad. Cada una acompaña a una NotaConsulta.
 *
 * El cliente manda un objeto plano; acá se recorta a los campos conocidos
 * (whitelist) antes de tocar la base, igual que `normalizarOdontograma` en el
 * módulo de odontología. Lo que no está en la lista se descarta en silencio:
 * es un formulario, no una API pública.
 */

const fecha = (v) => {
  if (!v) return null;
  const f = new Date(`${String(v).slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(f.getTime()) ? null : f;
};
const numero = (v) => (v === null || v === undefined || v === '' ? null : Number(v));
const entero = (v) => {
  const n = numero(v);
  return n === null ? null : Math.trunc(n);
};
const texto = (v) => (v === null || v === undefined || v === '' ? null : String(v).trim());
const booleano = (v) => (v === null || v === undefined || v === '' ? null : Boolean(v));

/** Segmentos admitidos en el examen ocular; el resto se descarta. */
const SEGMENTOS_OCULARES = [
  'parpados', 'conjuntiva', 'cornea', 'iris', 'pupila', 'cristalino', 'retina', 'fondoOjo',
];
const LATERALIDADES = ['od', 'oi', 'bilateral'];

function normalizarExamenOcular(valor, ojo) {
  if (valor === null || valor === undefined) return {};
  if (typeof valor !== 'object' || Array.isArray(valor)) {
    throw new ApiError(400, 'examen_ocular_invalido', `El examen del ojo ${ojo} debe ser un objeto`);
  }
  const salida = {};
  for (const clave of SEGMENTOS_OCULARES) {
    const t = texto(valor[clave]);
    if (t) salida[clave] = t;
  }
  return salida;
}

/** Campos comunes a las cuatro fichas. */
function comunes(d) {
  if (!d.ci || !String(d.ci).trim()) {
    throw new ApiError(400, 'ci_requerido', 'El documento del paciente es obligatorio');
  }
  if (!d.paciente || !String(d.paciente).trim()) {
    throw new ApiError(400, 'paciente_requerido', 'El nombre del paciente es obligatorio');
  }
  return {
    personaId: d.personaId ? Number(d.personaId) : null,
    reservaId: d.reservaId ? Number(d.reservaId) : null,
    notaConsultaId: d.notaConsultaId ? Number(d.notaConsultaId) : null,
    ci: String(d.ci).trim(),
    paciente: String(d.paciente).trim(),
  };
}

const NORMALIZADORES = {
  ginecologica: (d) => ({
    menarquiaEdad: entero(d.menarquiaEdad),
    fum: fecha(d.fum),
    cicloDuracionDias: entero(d.cicloDuracionDias),
    cicloFrecuenciaDias: entero(d.cicloFrecuenciaDias),
    cicloRegular: booleano(d.cicloRegular),
    caracteristicasSangrado: texto(d.caracteristicasSangrado),
    dismenorrea: texto(d.dismenorrea),
    menopausia: booleano(d.menopausia),
    edadMenopausia: entero(d.edadMenopausia),
    metodoAnticonceptivo: texto(d.metodoAnticonceptivo),
    antecedentesGinecologicos: texto(d.antecedentesGinecologicos),
    antecedentesIts: texto(d.antecedentesIts),
    inspeccionGenital: texto(d.inspeccionGenital),
    especuloscopia: texto(d.especuloscopia),
    cuelloUterino: texto(d.cuelloUterino),
    flujoVaginal: texto(d.flujoVaginal),
    tactoVaginal: texto(d.tactoVaginal),
    uteroAnexos: texto(d.uteroAnexos),
    hallazgos: texto(d.hallazgos),
    papFecha: fecha(d.papFecha),
    papResultado: texto(d.papResultado),
    hpvFecha: fecha(d.hpvFecha),
    hpvResultado: texto(d.hpvResultado),
    mamografiaFecha: fecha(d.mamografiaFecha),
    mamografiaResultado: texto(d.mamografiaResultado),
    procedimientos: texto(d.procedimientos),
  }),

  obstetrica: (d) => {
    const fum = fecha(d.fum);
    // La edad gestacional y la FPP se recalculan siempre en el servidor: lo que
    // mande el cliente es sólo el eco de lo que vio mientras tipeaba.
    const eg = fum ? calcularEdadGestacional(fum, new Date()) : null;
    return {
      gestaciones: entero(d.gestaciones),
      partos: entero(d.partos),
      cesareas: entero(d.cesareas),
      abortos: entero(d.abortos),
      hijosVivos: entero(d.hijosVivos),
      complicacionesPrevias: texto(d.complicacionesPrevias),
      fum,
      edadGestacionalSemanas: eg ? eg.semanas : null,
      edadGestacionalDias: eg ? eg.dias : null,
      fpp: fum ? calcularFpp(fum) : null,
      tipoEmbarazo: texto(d.tipoEmbarazo),
      embarazoRiesgo: booleano(d.embarazoRiesgo),
      motivoRiesgo: texto(d.motivoRiesgo),
      numeroControles: entero(d.numeroControles),
      peso: numero(d.peso),
      presionArterial: texto(d.presionArterial),
      alturaUterina: numero(d.alturaUterina),
      frecuenciaCardiacaFetal: entero(d.frecuenciaCardiacaFetal),
      movimientosFetales: booleano(d.movimientosFetales),
      presentacionFetal: texto(d.presentacionFetal),
      edema: texto(d.edema),
      sangrado: booleano(d.sangrado),
      contracciones: booleano(d.contracciones),
      signosAlarma: texto(d.signosAlarma),
      grupoRh: texto(d.grupoRh),
      laboratorios: texto(d.laboratorios),
      ecografia: texto(d.ecografia),
      tamizajes: texto(d.tamizajes),
    };
  },

  pediatrica: (d) => ({
    desarrolloMotor: texto(d.desarrolloMotor),
    desarrolloLenguaje: texto(d.desarrolloLenguaje),
    desarrolloSocial: texto(d.desarrolloSocial),
    desarrolloCognitivo: texto(d.desarrolloCognitivo),
    hitosAlcanzados: texto(d.hitosAlcanzados),
    lactancia: texto(d.lactancia),
    alimentacionComplementaria: texto(d.alimentacionComplementaria),
    alimentacionActual: texto(d.alimentacionActual),
    evaluacionNutricional: texto(d.evaluacionNutricional),
    prematuridad: booleano(d.prematuridad),
    semanasGestacionNacer: entero(d.semanasGestacionNacer),
    pesoNacer: numero(d.pesoNacer),
    complicacionesNeonatales: texto(d.complicacionesNeonatales),
    hospitalizaciones: texto(d.hospitalizaciones),
    responsableNombre: texto(d.responsableNombre),
    responsableParentesco: texto(d.responsableParentesco),
  }),

  oftalmologica: (d) => {
    const lateralidad = texto(d.diagnosticoLateralidad);
    if (lateralidad && !LATERALIDADES.includes(lateralidad)) {
      throw new ApiError(400, 'lateralidad_invalida',
        `La lateralidad debe ser una de: ${LATERALIDADES.join(', ')}`);
    }
    return {
      avScOd: texto(d.avScOd),
      avScOi: texto(d.avScOi),
      avCcOd: texto(d.avCcOd),
      avCcOi: texto(d.avCcOi),
      esferaOd: numero(d.esferaOd),
      cilindroOd: numero(d.cilindroOd),
      ejeOd: entero(d.ejeOd),
      adicionOd: numero(d.adicionOd),
      esferaOi: numero(d.esferaOi),
      cilindroOi: numero(d.cilindroOi),
      ejeOi: entero(d.ejeOi),
      adicionOi: numero(d.adicionOi),
      distanciaPupilar: numero(d.distanciaPupilar),
      examenOd: normalizarExamenOcular(d.examenOd, 'derecho'),
      examenOi: normalizarExamenOcular(d.examenOi, 'izquierdo'),
      pioOd: numero(d.pioOd),
      pioOi: numero(d.pioOi),
      pioMetodo: texto(d.pioMetodo),
      movimientosOculares: texto(d.movimientosOculares),
      alineacion: texto(d.alineacion),
      diplopia: booleano(d.diplopia),
      camposVisuales: texto(d.camposVisuales),
      diagnosticoLateralidad: lateralidad,
      diagnosticoDetalle: texto(d.diagnosticoDetalle),
    };
  },
};

const MODELOS = {
  ginecologica: 'fichaGinecologica',
  obstetrica: 'fichaObstetrica',
  pediatrica: 'fichaPediatrica',
  oftalmologica: 'fichaOftalmologica',
};

const TIPOS = Object.keys(MODELOS);

function modeloDe(tipo) {
  const modelo = MODELOS[tipo];
  if (!modelo) {
    throw new ApiError(404, 'tipo_ficha_desconocido', `No existe la ficha "${tipo}"`);
  }
  return prisma[modelo];
}

/** Las fechas viajan como `YYYY-MM-DD`; el resto del objeto va tal cual. */
function mapFicha(f) {
  if (!f) return null;
  const salida = {};
  for (const [clave, valor] of Object.entries(f)) {
    salida[clave] = valor instanceof Date ? valor.toISOString().slice(0, 10) : valor;
  }
  return salida;
}

/** Historial del paciente, de la más reciente a la más antigua. */
async function listar(tipo, { personaId, ci } = {}) {
  const where = {};
  if (personaId) where.personaId = Number(personaId);
  else if (ci) where.ci = String(ci).trim();
  else throw new ApiError(400, 'filtro_requerido', 'Debe informar personaId o ci');

  const filas = await modeloDe(tipo).findMany({ where, orderBy: { fecha: 'desc' } });
  return filas.map(mapFicha);
}

async function crear(tipo, datos) {
  const modelo = modeloDe(tipo);
  const data = { ...comunes(datos), ...NORMALIZADORES[tipo](datos) };

  if (data.notaConsultaId) {
    const yaExiste = await modelo.findUnique({ where: { notaConsultaId: data.notaConsultaId } });
    // Doble submit: se devuelve la ficha existente en vez de reventar con un 409.
    if (yaExiste) return mapFicha(yaExiste);
  }

  return mapFicha(await modelo.create({ data }));
}

module.exports = { listar, crear, TIPOS, mapFicha };
