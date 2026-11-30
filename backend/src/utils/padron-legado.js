/**
 * Normalización del padrón legado (tabla `pacient` del sistema PHP/MySQL).
 *
 * Todo lo de acá es puro —sin base de datos— para poder probarlo con casos
 * reales y reusarlo desde el importador. Regla general: ante la duda se
 * devuelve `null` (sin dato) o se rechaza la fila con un motivo; nunca se
 * inventa un valor. Un dato mal deducido en un padrón de seguridad social es
 * peor que un dato faltante que el saneamiento puede completar.
 */

const { normalizarGrupo } = require('./sangre');

/** Motivos por los que una fila del legado NO entra a `personas`. */
const MOTIVOS_RECHAZO = {
  FECHA_INVALIDA: 'FECHA_INVALIDA',
  SEXO_INVALIDO: 'SEXO_INVALIDO',
  NOMBRE_INCOMPLETO: 'NOMBRE_INCOMPLETO',
  EXPEDICION_FALTANTE: 'EXPEDICION_FALTANTE',
  DOCUMENTO_ILEGIBLE: 'DOCUMENTO_ILEGIBLE',
  DOCUMENTO_DUPLICADO: 'DOCUMENTO_DUPLICADO',
};

const ANIO_MINIMO = 1900;

/** "Sin dato" del sistema viejo: vacío, NULL, N/A y variantes. */
function esSinDato(valor) {
  if (valor === null || valor === undefined) return true;
  const limpio = String(valor).trim().toUpperCase();
  return limpio === '' || limpio === 'NULL' || limpio === '-' || /^(N\/A)+$/.test(limpio.replace(/\s+/g, ''));
}

const texto = (valor) => (esSinDato(valor) ? null : String(valor).replace(/\s+/g, ' ').trim());

/**
 * Cédula del legado → `{ numeroDocumento, complemento, lugarExpedicion }`.
 *
 * Formatos reconocidos (los que aparecen en el padrón real):
 *  - `1234567 LP`      número + lugar de expedición (LP, CB, OR…);
 *  - `1234567-1A LP`   con complemento (un dígito y una letra);
 *  - `1234567 LP LP`   el sufijo repetido se colapsa (error de tipeo frecuente).
 *
 * Lo que sigue al número es el departamento, no un complemento.
 *
 * Casos sin documento (todo null): sin dato, `N/A LP`, o solo letras (`LP`).
 * Casos que no se adivinan:
 *  - número sin sufijo → `{ numeroDocumento, lugarExpedicion: null }`; el
 *    importador lo rechaza porque integra exige expedición si hay documento;
 *  - con dígitos pero en otro formato (`E-12345678 LP` de extranjeros,
 *    `1234-56789A  LP`…) → `ilegible: true`. Integra solo maneja tipo CI.
 */
function parsearCedula(valor) {
  const vacio = { numeroDocumento: null, complemento: null, lugarExpedicion: null };
  if (esSinDato(valor)) return vacio;
  const limpio = String(valor).replace(/\s+/g, ' ').trim().toUpperCase();

  // Un sufijo repetido ("LP LP") se colapsa; uno distinto ("LP CB") no se decide.
  const colapsado = limpio.replace(/\s([A-Z]{2,3})\s\1$/, ' $1');

  const conSufijo = /^(\d{5,9})(?:-(\d[A-Z]))?\s?([A-Z]{2,3})$/.exec(colapsado);
  if (conSufijo) {
    return { numeroDocumento: conSufijo[1], complemento: conSufijo[2] ?? null, lugarExpedicion: conSufijo[3] };
  }

  const soloNumero = /^(\d{5,9})$/.exec(colapsado);
  if (soloNumero) return { ...vacio, numeroDocumento: soloNumero[1] };

  // `N/A LP`, `LP`, `N/AN/A LP`…: ni un solo dígito de documento.
  if (!/\d/.test(limpio)) return vacio;

  return { ...vacio, ilegible: true };
}

/** `d/m/aaaa` (o `aaaa-mm-dd`) → `YYYY-MM-DD`, o null si no es una fecha real. */
function parsearFecha(valor, hoy = new Date()) {
  const s = String(valor ?? '').trim();
  let d;
  let m;
  let a;
  let coincide = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s);
  if (coincide) {
    [, d, m, a] = coincide;
  } else {
    coincide = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
    if (!coincide) return null;
    [, a, m, d] = coincide;
  }
  const dia = Number(d);
  const mes = Number(m);
  const anio = Number(a);
  if (anio < ANIO_MINIMO || anio > hoy.getUTCFullYear()) return null;
  const f = new Date(Date.UTC(anio, mes - 1, dia));
  if (f.getUTCFullYear() !== anio || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== dia) return null;
  if (f > hoy) return null;
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Solo M o F: es lo que integra admite y lo que decide el mes de la matrícula. */
function parsearSexo(valor) {
  const s = String(valor ?? '').trim().toUpperCase();
  return s === 'M' || s === 'F' ? s : null;
}

/**
 * `O RH +`, `A RH+`, `AB RH-`, `O+` → forma canónica de integra. Todo lo demás
 * (`N/A`, `1`, `2`, `-`) es null: no hay forma de saber qué grupo era.
 */
function parsearGrupoSanguineo(valor) {
  if (esSinDato(valor)) return null;
  return normalizarGrupo(String(valor).toUpperCase().replace(/RH/g, ''));
}

const ESTADOS_CIVILES = {
  'SOLTER@': 'SOLTERO', 'SOTER@': 'SOLTERO', SOLTERO: 'SOLTERO', SOLTERA: 'SOLTERO',
  'CASAD@': 'CASADO', CASADO: 'CASADO', CASADA: 'CASADO',
  'VIUD@': 'VIUDO', VIUDO: 'VIUDO', VIUDA: 'VIUDO',
  'DIVORCIAD@': 'DIVORCIADO', DIVORCIADO: 'DIVORCIADO', DIVORCIADA: 'DIVORCIADO',
};

/**
 * Lleva el estado civil a los cuatro valores del formulario de integra.
 * `CONVIVIENTE`, los códigos numéricos (`3`, `4`) y `N/A` no tienen destino:
 * quedan en null y el original se conserva en `padron_legado.datos`.
 */
function parsearEstadoCivil(valor) {
  if (esSinDato(valor)) return null;
  return ESTADOS_CIVILES[String(valor).trim().toUpperCase()] ?? null;
}

/**
 * Teléfono del legado. Formato boliviano: móvil = 8 dígitos que empiezan con 6
 * o 7; fijo = 7 u 8 dígitos que empiezan con 2, 3 o 4. Cualquier otra cosa
 * (`1`, dígitos sueltos, `N/A`) es basura y queda en null.
 */
function parsearTelefono(valor) {
  if (esSinDato(valor)) return { telefono: null, telefonoMovil: null };
  const digitos = String(valor).replace(/\D/g, '');
  if (/^[67]\d{7}$/.test(digitos)) return { telefono: null, telefonoMovil: digitos };
  if (/^[234]\d{6,7}$/.test(digitos)) return { telefono: digitos, telefonoMovil: null };
  return { telefono: null, telefonoMovil: null };
}

// Partículas que forman parte del apellido: "DE LA CRUZ" es un solo apellido.
const PARTICULAS = new Set(['DE', 'DEL', 'LA', 'LAS', 'LOS', 'SAN', 'SANTA', 'VDA', 'VDA.', 'DA', 'DI', 'VAN', 'VON']);

/**
 * El legado guarda ambos apellidos en un solo campo. Se agrupan en unidades
 * (una partícula se pega a la palabra que la sigue) y la primera unidad es el
 * apellido paterno; el resto, el materno. Es una heurística: "MAMANI DE LA
 * CRUZ" sale bien, pero un solo apellido compuesto sin partícula se parte en
 * dos. Por eso el original se conserva en `padron_legado.datos`.
 */
function separarApellidos(valor) {
  const palabras = String(valor ?? '').replace(/\s+/g, ' ').trim().toUpperCase().split(' ').filter(Boolean);
  const unidades = [];
  let pendiente = [];
  palabras.forEach((p) => {
    if (PARTICULAS.has(p)) {
      pendiente.push(p);
      return;
    }
    unidades.push([...pendiente, p].join(' '));
    pendiente = [];
  });
  // Partícula colgada al final: se une a la última unidad.
  if (pendiente.length && unidades.length) unidades[unidades.length - 1] += ` ${pendiente.join(' ')}`;
  if (!unidades.length) return { primerApellido: null, segundoApellido: null };
  return {
    primerApellido: unidades[0],
    segundoApellido: unidades.length > 1 ? unidades.slice(1).join(' ') : null,
  };
}

/**
 * Convierte una fila cruda de `pacient` en lo que necesita el importador:
 * `datos` (para `personas`) o un `rechazo`, más `legado` (para `padron_legado`).
 */
function normalizarFila(fila, hoy = new Date()) {
  const legado = {
    legadoId: Number(fila.id),
    matriculaLegada: texto(fila.matricula),
    tipoAfiliado: texto(fila.tafiliado)?.toUpperCase() ?? null,
    estadoLegado: texto(fila.estado)?.toUpperCase() ?? null,
    datos: { ...fila },
  };

  const nombres = texto(fila.name)?.toUpperCase() ?? null;
  const { primerApellido, segundoApellido } = separarApellidos(fila.lastname);
  if (!nombres || !primerApellido) return { legado, rechazo: MOTIVOS_RECHAZO.NOMBRE_INCOMPLETO };

  const fechaNacimiento = parsearFecha(fila.day_of_birth, hoy);
  if (!fechaNacimiento) return { legado, rechazo: MOTIVOS_RECHAZO.FECHA_INVALIDA };

  const sexo = parsearSexo(fila.gender);
  if (!sexo) return { legado, rechazo: MOTIVOS_RECHAZO.SEXO_INVALIDO };

  const cedula = parsearCedula(fila.cedula);
  if (cedula.ilegible) return { legado, rechazo: MOTIVOS_RECHAZO.DOCUMENTO_ILEGIBLE };
  if (cedula.numeroDocumento && !cedula.lugarExpedicion) {
    return { legado, rechazo: MOTIVOS_RECHAZO.EXPEDICION_FALTANTE };
  }

  const { telefono, telefonoMovil } = parsearTelefono(fila.phone);

  return {
    legado,
    datos: {
      tipoDocumento: 'CI',
      numeroDocumento: cedula.numeroDocumento,
      complemento: cedula.complemento,
      lugarExpedicion: cedula.numeroDocumento ? cedula.lugarExpedicion : null,
      nombres,
      primerApellido,
      segundoApellido,
      fechaNacimiento,
      sexo,
      estadoCivil: parsearEstadoCivil(fila.ecivil),
      telefono,
      telefonoMovil,
      direccion: texto(fila.address),
      grupoSanguineo: parsearGrupoSanguineo(fila.tdesangre),
    },
  };
}

// ── Lectura del dump SQL ─────────────────────────────────────────────

/** Divide una tupla `(1, 'a', NULL, …)` respetando comillas y escapes de MySQL. */
function parsearTupla(linea) {
  const cuerpo = linea.trim().replace(/[,;]$/, '');
  const interior = cuerpo.startsWith('(') && cuerpo.endsWith(')') ? cuerpo.slice(1, -1) : cuerpo;
  const valores = [];
  let actual = '';
  let enComillas = false;
  let habiaComillas = false;
  const cerrar = () => {
    valores.push(habiaComillas || actual.trim() !== 'NULL' ? actual.trim() : null);
    actual = '';
    habiaComillas = false;
  };
  for (let i = 0; i < interior.length; i += 1) {
    const c = interior[i];
    if (enComillas) {
      if (c === '\\' && i + 1 < interior.length) {
        const sig = interior[i + 1];
        actual += { n: '\n', r: '\r', t: '\t', 0: '\0' }[sig] ?? sig;
        i += 1;
      } else if (c === "'" && interior[i + 1] === "'") {
        actual += "'";
        i += 1;
      } else if (c === "'") {
        enComillas = false;
      } else {
        actual += c;
      }
    } else if (c === "'") {
      enComillas = true;
      habiaComillas = true;
    } else if (c === ',') {
      cerrar();
    } else {
      actual += c;
    }
  }
  cerrar();
  return valores;
}

/** Columnas de ``INSERT INTO `pacient` (`id`, `cedula`, …) VALUES``. */
function columnasDeInsert(linea) {
  const m = /^INSERT INTO `pacient`\s*\(([^)]*)\)\s*VALUES/i.exec(linea.trim());
  return m ? m[1].split(',').map((c) => c.trim().replace(/`/g, '')) : null;
}

module.exports = {
  MOTIVOS_RECHAZO,
  esSinDato,
  parsearCedula,
  parsearFecha,
  parsearSexo,
  parsearGrupoSanguineo,
  parsearEstadoCivil,
  parsearTelefono,
  separarApellidos,
  normalizarFila,
  parsearTupla,
  columnasDeInsert,
};
