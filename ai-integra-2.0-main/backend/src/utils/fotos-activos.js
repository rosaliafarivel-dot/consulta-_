/**
 * Apoyo para importar las fotos de SIACFI (uploads/products).
 *
 * En SIACFI las fotos se llaman por tipo de equipo («Coagulometro.jpg»), no por
 * activo, y la tabla `media` del volcado está vacía: no hay forma segura de saber a
 * qué activo pertenece cada una. Por eso aquí sólo se PROPONEN coincidencias por
 * nombre, y una persona revisa el CSV antes de importar.
 */

/** Minúsculas, sin tildes ni signos; entiende los «#U00b0» con que PHP guardó algunos símbolos. */
function normalizar(texto) {
  return String(texto || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/#u[0-9a-f]{4}/g, ' ')
    .replace(/\.(jpe?g|png|webp|gif)$/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

const PALABRAS_VACIAS = new Set(['de', 'del', 'la', 'el', 'y', 'con', 'para', 'en', 'por', 'tienda', 'editado', 'foto', 'img']);

function palabras(texto) {
  return normalizar(texto).split(' ').filter((p) => p.length >= 3 && !PALABRAS_VACIAS.has(p) && !/^\d+$/.test(p));
}

/**
 * Para cada archivo, los activos cuyo nombre es igual al del archivo ('exacta') o
 * contiene todas sus palabras significativas ('parcial'). Nunca asigna: sólo propone.
 */
function proponerCoincidencias(archivos, activos, { maxPorFoto = 50 } = {}) {
  const indexados = activos.map((a) => ({ a, norm: normalizar(a.nombre) }));
  return archivos.map((archivo) => {
    const clave = normalizar(archivo);
    const ps = palabras(archivo);
    const exactos = indexados.filter((x) => x.norm === clave);
    const parciales = exactos.length || ps.length === 0
      ? []
      : indexados.filter((x) => ps.every((p) => x.norm.split(' ').some((w) => w === p || w.startsWith(p))));
    const elegidos = exactos.length ? exactos : parciales;
    return {
      archivo,
      tipo: exactos.length ? 'exacta' : parciales.length ? 'parcial' : null,
      total: elegidos.length,
      activos: elegidos.slice(0, maxPorFoto).map((x) => ({ codigo: x.a.codigo, nombre: x.a.nombre })),
    };
  });
}

/** Celdas CSV entre comillas, con las comillas internas duplicadas. */
function celdaCsv(v) {
  return `"${String(v ?? '').replace(/"/g, '""')}"`;
}

/** Parte una línea CSV en celdas, respetando comillas y comas dentro de comillas. */
function partirLinea(linea) {
  const celdas = [];
  let actual = '';
  let entreComillas = false;
  for (let i = 0; i < linea.length; i++) {
    const c = linea[i];
    if (entreComillas) {
      if (c === '"' && linea[i + 1] === '"') { actual += '"'; i++; }
      else if (c === '"') entreComillas = false;
      else actual += c;
    } else if (c === '"') entreComillas = true;
    else if (c === ',') { celdas.push(actual); actual = ''; }
    else actual += c;
  }
  celdas.push(actual);
  return celdas;
}

/** Lee un CSV «archivo,codigo[,...]». Ignora cabecera, filas vacías y filas sin código. */
function leerCsvAsignaciones(texto) {
  const filas = [];
  for (const linea of String(texto).split(/\r?\n/)) {
    if (!linea.trim()) continue;
    const [archivo, codigo] = partirLinea(linea).map((c) => c.trim());
    if (!archivo || !codigo) continue;
    if (archivo.toLowerCase() === 'archivo' && codigo.toLowerCase() === 'codigo') continue;
    filas.push({ archivo, codigo });
  }
  return filas;
}

module.exports = { normalizar, palabras, proponerCoincidencias, celdaCsv, leerCsvAsignaciones };
