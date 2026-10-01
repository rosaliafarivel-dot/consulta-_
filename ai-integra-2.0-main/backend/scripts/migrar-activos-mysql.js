#!/usr/bin/env node
/**
 * Convierte el volcado MySQL de SIACFI (oswa_inv.sql) en `seed/data/activos.json`,
 * que `seed/activos.seed.js` carga en PostgreSQL.
 *
 * Uso (desde backend/):
 *   node scripts/migrar-activos-mysql.js ruta/al/oswa_inv.sql
 *
 * Qué hace:
 *  - Lee sólo los INSERT del volcado (no necesita MySQL instalado).
 *  - Renombra tablas y columnas a los nombres de INTEGRA (ver el mapa al pie).
 *  - Reconstruye el custodio vigente de cada activo: en SIACFI `products.asignacion_id`
 *    apunta a la última asignación, y las anteriores podían quedar sin fecha de
 *    devolución. Aquí sólo la asignación vigente queda abierta; a las demás se les
 *    cierra la fecha con la de la asignación siguiente del mismo activo.
 *
 * Qué NO migra: la tabla `users` (contraseñas ni niveles). Los usuarios de INTEGRA se
 * crean desde el módulo Seguridad; luego se enlazan al custodio con `cus_usuario_id`.
 * `media` tampoco: sólo guardaba nombres de archivo; las fotos se suben de nuevo desde
 * la ficha del activo (ver README del módulo).
 *
 * El JSON resultante contiene CI y fechas de nacimiento de empleados: está en
 * `backend/seed/data/` y NO debe subirse al repositorio (ver .gitignore).
 */
const fs = require('fs');
const path = require('path');

const ENTRADA = process.argv[2];
if (!ENTRADA) {
  console.error('Uso: node scripts/migrar-activos-mysql.js ruta/al/oswa_inv.sql');
  process.exit(1);
}
const SALIDA = path.resolve(__dirname, '../seed/data/activos.json');

/** Recorre el texto de un INSERT y devuelve las filas como arreglos de valores JS. */
function parsearValores(texto) {
  const filas = [];
  let i = 0;
  const n = texto.length;

  const leerValor = () => {
    while (texto[i] === ' ' || texto[i] === '\n' || texto[i] === '\r' || texto[i] === '\t') i++;
    if (texto[i] === "'") {
      i++;
      let s = '';
      while (i < n) {
        const c = texto[i];
        if (c === '\\') {
          const sig = texto[i + 1];
          const mapa = { n: '\n', r: '\r', t: '\t', '0': '\0', Z: '\x1a' };
          s += mapa[sig] !== undefined ? mapa[sig] : sig;
          i += 2;
        } else if (c === "'") {
          if (texto[i + 1] === "'") { s += "'"; i += 2; } else { i++; break; }
        } else { s += c; i++; }
      }
      return s;
    }
    let j = i;
    while (j < n && texto[j] !== ',' && texto[j] !== ')') j++;
    const crudo = texto.slice(i, j).trim();
    i = j;
    if (crudo.toUpperCase() === 'NULL') return null;
    const num = Number(crudo);
    return Number.isNaN(num) ? crudo : num;
  };

  while (i < n) {
    while (i < n && texto[i] !== '(') i++;
    if (i >= n) break;
    i++; // (
    const fila = [];
    for (;;) {
      fila.push(leerValor());
      while (texto[i] === ' ') i++;
      if (texto[i] === ',') { i++; continue; }
      if (texto[i] === ')') { i++; break; }
      throw new Error(`Volcado inesperado cerca de la posición ${i}: ${texto.slice(i, i + 40)}`);
    }
    filas.push(fila);
    while (i < n && texto[i] !== ',' && texto[i] !== ';' && texto[i] !== '(') i++;
    if (texto[i] === ';') break;
    if (texto[i] === ',') i++;
  }
  return filas;
}

/** Devuelve las filas de una tabla como objetos {columna: valor}, juntando todos sus INSERT. */
function leerTabla(sql, tabla) {
  const re = new RegExp('INSERT INTO `' + tabla + '` \\(([^)]*)\\) VALUES', 'g');
  const filas = [];
  let m;
  while ((m = re.exec(sql)) !== null) {
    const columnas = m[1].split(',').map((c) => c.trim().replace(/`/g, ''));
    const inicio = re.lastIndex;
    // El INSERT termina en el primer `;` que no esté dentro de una cadena.
    let j = inicio;
    let enCadena = false;
    while (j < sql.length) {
      const c = sql[j];
      if (enCadena) {
        if (c === '\\') j++;
        else if (c === "'") { if (sql[j + 1] === "'") j++; else enCadena = false; }
      } else if (c === "'") enCadena = true;
      else if (c === ';') break;
      j++;
    }
    for (const valores of parsearValores(sql.slice(inicio, j + 1))) {
      const fila = {};
      columnas.forEach((col, k) => { fila[col] = valores[k]; });
      filas.push(fila);
    }
  }
  return filas;
}

const texto = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};
// Los datetime de MySQL vienen como 'YYYY-MM-DD HH:MM:SS' sin zona: se toman como hora de Bolivia (UTC-4).
const fechaHora = (v) => (v && !String(v).startsWith('0000') ? new Date(String(v).replace(' ', 'T') + '-04:00').toISOString() : null);
const soloFecha = (v) => (v && !String(v).startsWith('0000') ? String(v).slice(0, 10) : null);

function main() {
  const sql = fs.readFileSync(path.resolve(ENTRADA), 'utf-8');

  const categorias = leerTabla(sql, 'categories').map((r) => ({ id: r.id, nombre: texto(r.name) }));
  const zonas = leerTabla(sql, 'zona').map((r) => ({ id: r.id, nombre: texto(r.nombre) }));
  const areas = leerTabla(sql, 'area').map((r) => ({
    id: r.id, nombre: texto(r.nombre), ubicacion: texto(r.ubicacion), observaciones: texto(r.observaciones),
  }));
  const custodios = leerTabla(sql, 'empleados').map((r) => ({
    id: r.id,
    areaId: r.area_id,
    nombre: texto(r.employee_name) || 'SIN NOMBRE',
    apellido: texto(r.employee_lastname) || '',
    ci: texto(r.ci),
    cargo: texto(r.cargo) || 'SIN CARGO',
    modalidad: texto(r.modalidad),
    fechaNacimiento: soloFecha(r.fecha_nacimiento),
    fechaRegistro: soloFecha(r.fechaderegistro),
    observaciones: texto(r.observaciones),
  }));
  const productos = leerTabla(sql, 'products');
  const asignacionesSql = leerTabla(sql, 'asignacion');
  const salidasSql = leerTabla(sql, 'salidas');

  const activos = productos.map((r) => ({
    id: r.id,
    codigo: texto(r.codactivo),
    nombre: texto(r.name) || 'SIN NOMBRE',
    marca: texto(r.marca),
    modelo: texto(r.modelo),
    serie: texto(r.serie),
    calidad: texto(r.calidad) || 'REGULAR',
    descripcion: texto(r.descripcion),
    categoriaId: r.categorie_id,
    zonaId: r.zona_id,
    estado: texto(r.estado) || 'ASIGNACION',
    fechaAlta: fechaHora(r.date),
    fechaTransferencia: fechaHora(r.transferencia),
    fechaBaja: fechaHora(r.baja),
    _vigente: r.asignacion_id,
  }));

  // ── Asignaciones: sólo la vigente queda abierta ──────────────────────────
  const porActivo = new Map();
  for (const a of asignacionesSql) {
    if (a.products_id == null) continue;
    if (!porActivo.has(a.products_id)) porActivo.set(a.products_id, []);
    porActivo.get(a.products_id).push(a);
  }
  const vigentePorActivo = new Map(activos.map((a) => [a.id, a._vigente]));
  const asignaciones = [];
  for (const [activoId, lista] of porActivo) {
    lista.sort((x, y) => x.id - y.id);
    lista.forEach((a, k) => {
      const esVigente = vigentePorActivo.get(activoId) === a.id;
      const siguiente = lista[k + 1];
      let devolucion = null;
      if (!esVigente) {
        devolucion = fechaHora(a.fechaDevolucion) || fechaHora(siguiente ? siguiente.fechaAsignacion : a.fechaAsignacion);
      }
      asignaciones.push({
        id: a.id,
        activoId,
        custodioId: a.empleados_id,
        custodioAnterior: texto(a.antiguocustodio),
        observaciones: texto(a.observaciones),
        fechaAsignacion: fechaHora(a.fechaAsignacion),
        fechaDevolucion: devolucion,
      });
    });
  }
  asignaciones.sort((x, y) => x.id - y.id);

  // Integridad referencial: en SIACFI había asignaciones de activos borrados y de
  // custodio 0/inexistente. PostgreSQL no las acepta (FK), así que se descartan y se avisa.
  const idsActivos = new Set(activos.map((a) => a.id));
  const idsCustodios = new Set(custodios.map((c) => c.id));
  const asignacionesValidas = asignaciones.filter((a) => idsActivos.has(a.activoId) && idsCustodios.has(a.custodioId));
  const asignacionesDescartadas = asignaciones.length - asignacionesValidas.length;
  asignaciones.length = 0;
  asignaciones.push(...asignacionesValidas);

  const salidas = salidasSql.map((r) => ({
    id: r.id,
    activoId: r.products_id,
    motivo: texto(r.motivo) || 'OTRO',
    destino: texto(r.destino),
    fechaSalida: fechaHora(r.fecha_salida),
    fechaRetornoEstimada: soloFecha(r.fecha_retorno_estimada),
    fechaRetornoReal: fechaHora(r.fecha_retorno_real),
    estadoAnterior: texto(r.estado_anterior),
    observaciones: texto(r.observaciones),
    registradoPor: texto(r.registrado_por),
  }));

  for (const a of activos) delete a._vigente;

  const resultado = { generadoDesde: path.basename(ENTRADA), categorias, zonas, areas, custodios, activos, asignaciones, salidas };
  fs.mkdirSync(path.dirname(SALIDA), { recursive: true });
  fs.writeFileSync(SALIDA, JSON.stringify(resultado, null, 1));

  console.log(`Escrito ${SALIDA}`);
  for (const [k, v] of Object.entries(resultado)) if (Array.isArray(v)) console.log(`  ${k}: ${v.length}`);

  const conCustodioEsperado = new Set(['ASIGNACION', 'TRANSFERENCIA', 'MANTENIMIENTO']);
  const abiertas = new Set(asignaciones.filter((a) => !a.fechaDevolucion).map((a) => a.activoId));
  const sinCustodio = activos.filter((a) => conCustodioEsperado.has(a.estado) && !abiertas.has(a.id));
  console.log('\nAdvertencias:');
  console.log(`  - ${asignacionesDescartadas} asignaciones descartadas (activo o custodio inexistente en el origen).`);
  console.log(`  - ${sinCustodio.length} activos en estado de asignación pero sin custodio vigente en el origen`);
  console.log('    (se migran igual; el resumen del módulo los cuenta para que se regularicen).');
}

main();

/*
 * Mapa de nombres SIACFI → INTEGRA
 *   categories → activos_categorias      zona      → activos_zonas
 *   area       → activos_areas           empleados → activos_custodios
 *   products   → activos_fijos           asignacion→ activos_asignaciones
 *   salidas    → activos_salidas
 */
