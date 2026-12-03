const { normalizarRegional } = require('../../utils/regional-afiliacion');
const prisma = require('../../config/prisma-client');
const monitor = require('../../integrations/monitor.client');

/**
 * Totales de población asegurada.
 *
 * Ojo con la distinción, que es la que exige la normativa:
 *  - POBLACIÓN VALIDADA = identidad VALIDADO + afiliación ACTIVA (+ relación
 *    VALIDADA si es beneficiario). Es lo que se reporta a la ASUSS.
 *  - DERECHOS VIGENTES = solo afiliación ACTIVA. Es lo operativo, lo que decide
 *    si se puede atender a alguien. Un observado se atiende pero NO se reporta
 *    como validado.
 */

const DIAS_RECIEN_NACIDO = 28;

async function calcularTotales() {
  const [titulares, relaciones] = await Promise.all([
    prisma.afiliacion.findMany({
      where: { fechaFin: null },
      include: { persona: true },
    }),
    prisma.relacionFamiliar.findMany({
      where: { fechaFin: null },
      include: {
        beneficiario: true,
        titular: { include: { afiliaciones: { where: { fechaFin: null } } } },
      },
    }),
  ]);

  const porRegional = new Map();
  const acumular = (regional, campo) => {
    const clave = normalizarRegional(regional) ?? 'SIN REGIONAL';
    if (!porRegional.has(clave)) {
      porRegional.set(clave, {
        departamento: clave,
        regional: clave,
        titularesValidos: 0,
        beneficiariosValidados: 0,
        titularesObservados: 0,
        beneficiarioObservado: 0,
        recienNacidos: 0,
      });
    }
    porRegional.get(clave)[campo] += 1;
  };

  for (const afiliacion of titulares) {
    const validado =
      afiliacion.estado === 'ACTIVA' && afiliacion.persona.estadoIdentidad === 'VALIDADO';
    acumular(afiliacion.regional, validado ? 'titularesValidos' : 'titularesObservados');
  }

  const corte = new Date(Date.now() - DIAS_RECIEN_NACIDO * 24 * 60 * 60 * 1000);

  for (const relacion of relaciones) {
    const afiliacionTitular = relacion.titular.afiliaciones[0];
    const regional = afiliacionTitular?.regional;
    const validado =
      relacion.estado === 'VALIDADA' &&
      afiliacionTitular?.estado === 'ACTIVA' &&
      relacion.beneficiario.estadoIdentidad === 'VALIDADO';
    acumular(regional, validado ? 'beneficiariosValidados' : 'beneficiarioObservado');

    if (new Date(relacion.beneficiario.fechaNacimiento) >= corte) {
      acumular(regional, 'recienNacidos');
    }
  }

  const detalle = [...porRegional.values()];
  const nacional = detalle.reduce(
    (total, fila) => ({
      titularesValidos: total.titularesValidos + fila.titularesValidos,
      beneficiariosValidados: total.beneficiariosValidados + fila.beneficiariosValidados,
      titularesObservados: total.titularesObservados + fila.titularesObservados,
      beneficiarioObservado: total.beneficiarioObservado + fila.beneficiarioObservado,
      recienNacidos: total.recienNacidos + fila.recienNacidos,
    }),
    {
      titularesValidos: 0,
      beneficiariosValidados: 0,
      titularesObservados: 0,
      beneficiarioObservado: 0,
      recienNacidos: 0,
    },
  );

  return { fechaCorte: new Date().toISOString().slice(0, 10), nacional, detalle };
}

/** Arma la declaración y la envía a MONITOR (simulada si no hay credenciales). */
async function enviarAMonitor() {
  const totales = await calcularTotales();
  const respuesta = await monitor.save({
    fecha: totales.fechaCorte,
    ...totales.nacional,
    detalle: totales.detalle,
  });
  return { totales, respuesta };
}

async function ultimaDeclaracion() {
  return monitor.findDeclaracion();
}

module.exports = { calcularTotales, enviarAMonitor, ultimaDeclaracion };
