const resumenService = require('./historia-clinica.service');
const expedienteService = require('./expediente.service');
const ApiError = require('../../utils/api-error');

/**
 * Línea de tiempo unificada: todo lo que le pasó al paciente, en orden.
 *
 * No consulta nada por su cuenta: toma lo que ya devuelven el resumen y el
 * expediente y lo lleva a un único formato. Así la línea de tiempo y las
 * pestañas muestran siempre los mismos datos.
 *
 * Los registros sin fecha (hoy, el triaje y la observación de emergencias) no
 * se pueden ubicar en el tiempo y quedan fuera: mejor omitirlos que inventar
 * una fecha.
 */

const TIPOS = [
  'consulta', 'internacion', 'prescripcion', 'laboratorio', 'imagen', 'vacuna',
  'odontologia', 'trabajo_social', 'cirugia', 'interconsulta', 'transfusion',
  'ficha', 'notificacion_epi',
];

const LIMITE_POR_DEFECTO = 200;
const LIMITE_MAXIMO = 500;

const corto = (t, max = 140) => {
  const s = String(t ?? '').trim().replace(/\s+/g, ' ');
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
};

function evento(tipo, id, fecha, titulo, detalle = null, estado = null) {
  return { id: `${tipo}-${id}`, tipo, fecha: fecha ? String(fecha) : null, titulo, detalle: detalle ? corto(detalle) : null, estado };
}

/** Pasa el resumen y el expediente al formato común. Función pura. */
function aEventos(resumen, expediente) {
  const eventos = [];

  for (const c of resumen.consultas ?? []) {
    const dx = c.diagnostico ? `${c.diagnostico.dgn_codigo_cie10} ${c.diagnostico.dgn_nombre}` : null;
    eventos.push(evento('consulta', c.id, c.fecha, 'Consulta médica', dx || c.analisis || c.subjetivo));
  }
  for (const e of resumen.encuentros ?? []) {
    if (e.tipo === 'internacion') {
      eventos.push(evento('internacion', e.origenId, e.fecha, 'Internación', e.detalle, e.estado));
    }
  }
  for (const p of resumen.prescripciones ?? []) {
    const meds = (p.prs_items ?? []).map((i) => i.itp_medicamento_nombre).filter(Boolean).join(', ');
    eventos.push(evento('prescripcion', p.prs_id ?? p.prs_codigo, p.prs_fecha, `Receta ${p.prs_codigo ?? ''}`.trim(), meds, p.prs_estado));
  }
  for (const r of resumen.resultados_laboratorio ?? []) {
    eventos.push(evento('laboratorio', r.id, r.fecha, 'Resultado de laboratorio', r.estudio, r.estado));
  }
  for (const i of resumen.informes_imagen ?? []) {
    eventos.push(evento('imagen', i.id, i.fecha, 'Informe de imagenología', `${i.estudio ?? ''} ${i.conclusion ? `— ${i.conclusion}` : ''}`, i.estado));
  }
  for (const v of resumen.vacunas_aplicadas ?? []) {
    eventos.push(evento('vacuna', v.apv_id, v.apv_fecha_aplicacion, `Vacuna ${v.apv_vacuna_nombre ?? ''}`.trim(), `Dosis ${v.apv_dosis_numero ?? '-'}`, v.apv_estado));
  }
  for (const o of resumen.consultas_odontologicas ?? []) {
    eventos.push(evento('odontologia', o.cod_id, o.cod_fecha, 'Consulta odontológica', o.cod_diagnostico || o.cod_motivo, o.cod_estado));
  }
  for (const s of resumen.casos_sociales ?? []) {
    eventos.push(evento('trabajo_social', s.cst_id, s.cst_fecha_apertura, 'Caso de trabajo social', s.cst_motivo, s.cst_estado));
  }

  for (const c of expediente.cirugias ?? []) {
    eventos.push(evento('cirugia', c.id, c.fecha, `Cirugía: ${c.procedimiento}`, c.diagnostico, c.estado));
  }
  for (const i of expediente.interconsultas ?? []) {
    eventos.push(evento('interconsulta', i.id, i.fecha, `Interconsulta${i.especialidad ? ` — ${i.especialidad}` : ''}`, i.motivo, i.estado));
  }
  for (const t of expediente.transfusiones ?? []) {
    eventos.push(evento('transfusion', t.id, t.fecha, 'Solicitud de transfusión', `${t.componente} ${t.tipo_sangre} × ${t.unidades}`, t.estado));
  }
  for (const f of expediente.fichas ?? []) {
    eventos.push(evento('ficha', `${f.tipo}-${f.id}`, f.fecha, `Ficha ${f.nombre.toLowerCase()}`));
  }
  for (const n of expediente.notificaciones_epidemiologicas ?? []) {
    eventos.push(evento('notificacion_epi', n.id, n.fecha, 'Notificación epidemiológica', n.enfermedad, n.estado));
  }

  return eventos.filter((e) => e.fecha);
}

/** Valida y normaliza los filtros que llegan por query string. */
function normalizarFiltros({ tipos, desde, hasta, limite } = {}) {
  const lista = typeof tipos === 'string' && tipos.trim() ? tipos.split(',').map((t) => t.trim()).filter(Boolean) : [];
  const invalidos = lista.filter((t) => !TIPOS.includes(t));
  if (invalidos.length) {
    throw new ApiError(400, 'filtro_invalido', `Tipos desconocidos: ${invalidos.join(', ')}`);
  }
  const fechaValida = (v, campo) => {
    if (v === undefined || v === '') return null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(v)) || Number.isNaN(new Date(`${v}T00:00:00Z`).getTime())) {
      throw new ApiError(400, 'filtro_invalido', `${campo} debe tener el formato AAAA-MM-DD`);
    }
    return String(v);
  };
  const d = fechaValida(desde, 'desde');
  const h = fechaValida(hasta, 'hasta');
  if (d && h && d > h) throw new ApiError(400, 'filtro_invalido', 'La fecha "desde" no puede ser posterior a "hasta"');

  const n = limite === undefined || limite === '' ? LIMITE_POR_DEFECTO : Number(limite);
  if (!Number.isInteger(n) || n < 1) throw new ApiError(400, 'filtro_invalido', 'limite debe ser un entero positivo');

  return { tipos: lista, desde: d, hasta: h, limite: Math.min(n, LIMITE_MAXIMO) };
}

/** Filtra, ordena del más reciente al más antiguo y recorta. Función pura. */
function filtrarEventos(eventos, { tipos, desde, hasta, limite }) {
  const dia = (e) => e.fecha.slice(0, 10);
  const filtrados = eventos
    .filter((e) => (tipos.length ? tipos.includes(e.tipo) : true))
    .filter((e) => (desde ? dia(e) >= desde : true))
    .filter((e) => (hasta ? dia(e) <= hasta : true))
    .sort((a, b) => b.fecha.localeCompare(a.fecha) || a.id.localeCompare(b.id));
  return { total: filtrados.length, eventos: filtrados.slice(0, limite) };
}

async function obtenerLineaTiempo(personaId, query = {}) {
  const filtros = normalizarFiltros(query);
  const [resumen, expediente] = await Promise.all([
    resumenService.obtenerResumenClinico(personaId),
    expedienteService.obtenerExpediente(personaId),
  ]);
  return { ...filtrarEventos(aEventos(resumen, expediente), filtros), filtros };
}

module.exports = { obtenerLineaTiempo, aEventos, filtrarEventos, normalizarFiltros, TIPOS };
