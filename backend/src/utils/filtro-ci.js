/**
 * Filtro por CI para los servicios de dominio clínico.
 *
 * El modismo anterior, `where: ci ? { ci } : undefined`, colapsaba dos
 * intenciones distintas en la misma consulta:
 *
 *   listar()              → "todos"                    (legítimo: lo usa FHIR)
 *   listar({ ci: null })  → "los de esta persona, que no tiene documento"
 *
 * El segundo caso terminaba devolviendo **todos los registros del sistema**, y
 * una persona sin CI —un recién nacido se afilia antes de tenerlo— mostraba en
 * su historia clínica la de todos los demás pacientes.
 *
 * La diferencia se decide por la **presencia de la clave**, no por su valor,
 * que es justo lo que se perdía al desestructurar.
 */

/** Un `where` que no matchea ninguna fila. */
const NINGUNO = { id: { in: [] } };

function porCi(filtro = {}) {
  if (!filtro || !('ci' in filtro)) return undefined; // nadie filtró: todos
  const ci = filtro.ci == null ? '' : String(filtro.ci).trim();
  return ci ? { ci } : NINGUNO; // filtró por vacío: nadie, nunca todos
}

module.exports = { porCi, NINGUNO };
