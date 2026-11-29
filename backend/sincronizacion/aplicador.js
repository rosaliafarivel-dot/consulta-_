'use strict';

// Motor de actualización. El almacén suministrado debe participar en UNA misma
// transacción de base de datos. No deduce identidades por coincidencia de IDs.
const normalizar = v => Array.isArray(v) ? v.map(normalizar) : v && typeof v === 'object'
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, normalizar(v[k])])) : v;
const canon = v => JSON.stringify(normalizar(v));
const igual = (a, b) => canon(a) === canon(b);
class Pendiente extends Error {
  constructor(codigo) { super(codigo); this.codigo = codigo; }
}
const detener = codigo => { throw new Pendiente(codigo); };
const tiene = (r, c) => Object.prototype.hasOwnProperty.call(r, c);
const clave = (meta, row) => Object.fromEntries(meta.claves.map(c => [c, row[c]]));

function validarEvento(e, meta) {
  if (!meta || meta.modelo !== e.modelo || meta.tabla !== e.tabla || meta.huella !== e.huella_modelo)
    detener('ESTRUCTURA_NO_COMPATIBLE');
  if (!['INSERT', 'UPDATE', 'DELETE'].includes(e.operacion)) detener('OPERACION_INVALIDA');
  const campos = new Set(meta.campos.map(f => f.columna));
  for (const row of [e.antes, e.despues].filter(Boolean)) {
    if (Object.keys(row).length !== campos.size || [...campos].some(c => !tiene(row, c)))
      detener('FILA_INCOMPLETA');
    const revisar = v => {
      if (typeof v === 'number' && (!Number.isFinite(v) || (Number.isInteger(v) && !Number.isSafeInteger(v))))
        detener('PRECISION_NUMERICA_NO_GARANTIZADA');
      if (v && typeof v === 'object') Object.values(v).forEach(revisar);
    };
    revisar(row);
  }
  if (e.operacion === 'UPDATE' && (!e.antes || !e.despues)) detener('FALTA_VERSION');
  if (e.operacion === 'INSERT' && (e.antes || !e.despues)) detener('FALTA_VERSION');
  if (e.operacion === 'DELETE' && (!e.antes || e.despues)) detener('FALTA_VERSION');
  if (!igual(e.clave, clave(meta, e.despues || e.antes))) detener('CLAVE_INVALIDA');
  if (e.antes && e.despues && !igual(clave(meta, e.antes), clave(meta, e.despues)))
    detener('CAMBIO_DE_CLAVE_PRIMARIA');
  for (const lado of ['antes', 'despues']) {
    const ns = e['sql_null_' + lado];
    if (!Array.isArray(ns) || new Set(ns).size !== ns.length || ns.some(c =>
      !meta.campos.some(f => f.columna === c && f.tipo === 'Json') || e[lado]?.[c] !== null))
      detener('INDICADORES_NULL_INVALIDOS');
  }
}

// Devuelve sólo las columnas tocadas por el origen. Una edición local de otra
// columna se conserva; si ambos cambiaron la misma columna no elige un ganador.
function combinar(meta, antes, despues, actual, nAntes = [], nDespues = [], nActual = []) {
  const cambios = {}, nulosJson = {}, conflictos = [];
  for (const f of meta.campos) {
    const c = f.columna;
    if (meta.claves.includes(c)) continue;
    const valor = (r, ns) => ({ valor: r[c], sqlNull: f.tipo === 'Json' && ns.includes(c) });
    const a = valor(antes, nAntes), d = valor(despues, nDespues), l = valor(actual, nActual);
    if (igual(a, d) || igual(l, d)) continue;
    if (!igual(l, a)) { conflictos.push(c); continue; }
    // El transporte v2 lee JSON numérico con JSON.parse. No escribir un importe
    // Decimal hasta introducir representación exacta en el protocolo.
    if (f.tipo === 'Decimal' && typeof d.valor === 'number') detener('DECIMAL_REQUIERE_PROTOCOLO_EXACTO');
    cambios[c] = d.valor;
    if (f.tipo === 'Json') nulosJson[c] = d.sqlNull;
  }
  return { cambios, nulosJson, conflictos };
}

async function traducir(meta, row, origen, almacen, localPk) {
  const r = { ...row, ...localPk };
  for (const rel of meta.relaciones) {
    if (rel.desde.some(c => row[c] == null)) continue;
    const destino = await almacen.metadatos(rel.destino);
    if (!destino) detener('REFERENCIA_SIN_ESTRUCTURA');
    const cols = rel.hacia.map(n => destino.campos.find(f => f.campo === n)?.columna);
    if (cols.some(c => !c) || !igual(cols, destino.claves)) detener('REFERENCIA_NO_PRIMARIA');
    const origenPk = Object.fromEntries(cols.map((c, i) => [c, row[rel.desde[i]]]));
    const mapeo = await almacen.identidad(origen, rel.destino, origenPk);
    if (!mapeo) detener('REFERENCIA_SIN_IDENTIDAD');
    if (!igual(Object.keys(mapeo).sort(), destino.claves.slice().sort())) detener('MAPA_INVALIDO');
    if (!(await almacen.existe(destino, mapeo))) detener('REFERENCIA_LOCAL_AUSENTE');
    rel.desde.forEach((c, i) => { r[c] = mapeo[cols[i]]; });
  }
  return r;
}

async function prepararActualizacion(e, almacen) {
  const meta = await almacen.metadatos(e.modelo);
  validarEvento(e, meta);
  // La carga inicial y las eliminaciones requieren una política separada de
  // inserción/identidad y de cascadas. Quedan pendientes, nunca se descartan.
  if (e.operacion !== 'UPDATE') detener('CARGA_O_BORRADO_PENDIENTE');
  const politica = await almacen.politica(e.modelo);
  if (!politica || !Array.isArray(politica.columnas)) detener('MODELO_SIN_REVISION');
  const pk = await almacen.identidad(e.origen, e.modelo, e.clave);
  if (!pk) detener('IDENTIDAD_NO_CONCILIADA');
  if (!igual(Object.keys(pk).sort(), meta.claves.slice().sort())) detener('MAPA_INVALIDO');
  const local = await almacen.bloquear(meta, pk);
  if (!local) detener('REGISTRO_LOCAL_AUSENTE');
  const antes = await traducir(meta, e.antes, e.origen, almacen, pk);
  const despues = await traducir(meta, e.despues, e.origen, almacen, pk);
  if (!(await almacen.autorizar(e, meta, antes, despues, local.fila))) detener('SEDE_NO_AUTORIZADA');
  // Una relación invariable en origen debe corresponder a la misma entidad aquí.
  // Impide aplicar cambios clínicos a un episodio con un paciente diferente.
  for (const rel of meta.relaciones) {
    if (rel.desde.every(c => igual(antes[c], despues[c])) && rel.desde.some(c => !igual(antes[c], local.fila[c])))
      detener('SUJETO_O_REFERENCIA_DIFERENTE');
  }
  const plan = combinar(meta, antes, despues, local.fila,
    e.sql_null_antes, e.sql_null_despues, local.sqlNull);
  if (plan.conflictos.length) detener('CONFLICTO_DE_EDICION');
  if (Object.keys(plan.cambios).some(c => !politica.columnas.includes(c))) detener('CAMPO_SIN_REVISION');
  return { meta, pk, ...plan };
}

// La recepción duradera NO es aplicación. Los estados sólo se confirman junto
// con las escrituras; un error o un grupo incompleto revierte el grupo entero.
async function aplicarGrupo(eventos, esperados, almacen) {
  if (!eventos.length || String(eventos.length) !== String(esperados)) detener('TRANSACCION_INCOMPLETA');
  const primero = eventos[0];
  if (new Set(eventos.map(e => e.evento_id)).size !== eventos.length || eventos.some(e =>
    e.origen !== primero.origen || e.transaccion !== primero.transaccion || !/^\d+$/.test(String(e.orden))))
    detener('GRUPO_INVALIDO');
  const ordenados = [...eventos].sort((a, b) => BigInt(a.orden) < BigInt(b.orden) ? -1 : BigInt(a.orden) > BigInt(b.orden) ? 1 : 0);
  if (new Set(ordenados.map(e => String(e.orden))).size !== eventos.length) detener('ORDEN_REPETIDO');
  return almacen.transaccion(async tx => {
    // El adaptador PostgreSQL usa SET LOCAL; no deja desactivada la captura
    // de cambios de sesiones posteriores.
    await tx.suprimirRecaptura();
    const estados = await Promise.all(ordenados.map(e => tx.aplicado(e.evento_id)));
    if (estados.every(Boolean)) return { aplicados: 0, yaAplicados: eventos.length };
    if (estados.some(Boolean)) detener('GRUPO_APLICADO_PARCIALMENTE');
    let modificados = 0;
    for (const e of ordenados) {
      const plan = await prepararActualizacion(e, tx);
      if (Object.keys(plan.cambios).length) { await tx.actualizar(plan); modificados++; }
      await tx.marcarAplicado(e.evento_id);
    }
    return { aplicados: eventos.length, registrosModificados: modificados };
  });
}

module.exports = { canon, igual, Pendiente, validarEvento, combinar, traducir, prepararActualizacion, aplicarGrupo };
