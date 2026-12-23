'use strict';

const ENCABEZADOS_EXACTOS = [
  'DOCUMENTO',
  'N° DOCUMENTO',
  'COMPLEMENTO',
  'LUGAR DE EXPEDICIÓN',
  'NOMBRES',
  'PRIMER APELLIDO',
  'SEGUNDO APELLIDO',
  'FECHA DE NACIMIENTO',
  'SEXO',
  'ESTADO CIVIL',
  'NACIONALIDAD',
  'TELÉFONO FIJO',
  'TELÉFONO MÓVIL',
  'ZONA',
  'DIRECCIÓN',
  'TIPO DE SANGRE',
  'CORREO ELECTRÓNICO',
];

const CLAVES_COLUMNA = [
  'documento',
  'numeroDocumento',
  'complemento',
  'lugarExpedicion',
  'nombres',
  'primerApellido',
  'segundoApellido',
  'fechaNacimiento',
  'sexo',
  'estadoCivil',
  'nacionalidad',
  'telefonoFijo',
  'telefonoMovil',
  'zona',
  'direccion',
  'tipoSangre',
  'correoElectronico',
];

const CATALOGOS = {
  documento: ['CI', 'CE', 'PASAPORTE', 'RUN'],
  lugarExpedicion: ['LP', 'CB', 'SC', 'OR', 'PT', 'TJ', 'CH', 'BE', 'PD', 'EXT'],
  sexo: ['MASCULINO', 'FEMENINO'],
  estadoCivil: ['SOLTERO(A)', 'CASADO(A)', 'DIVORCIADO(A)', 'VIUDO(A)', 'UNIÓN LIBRE'],
  nacionalidad: [
    'BOLIVIANA',
    'ARGENTINA',
    'BRASILEÑA',
    'CHILENA',
    'COLOMBIANA',
    'ECUATORIANA',
    'PARAGUAYA',
    'PERUANA',
    'VENEZOLANA',
    'OTRA',
  ],
  tipoSangre: ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'NO CONOCE'],
};

const MAPA_ESTADO_CIVIL_BD = {
  'SOLTERO(A)': 'SOLTERO',
  'CASADO(A)': 'CASADO',
  'DIVORCIADO(A)': 'DIVORCIADO',
  'VIUDO(A)': 'VIUDO',
  'UNIÓN LIBRE': 'UNIÓN LIBRE',
};

const MAPA_SEXO_BD = {
  MASCULINO: 'M',
  FEMENINO: 'F',
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const COMPLEMENTO_RE = /^[A-Z0-9]{1,3}$/;
const DIGITOS_RE = /^\d+$/;
const FECHA_ISO_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const FECHA_DMY_RE = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/;

function limpiarEspacios(valor) {
  return String(valor ?? '').replace(/\s+/g, ' ').trim();
}

function normalizarHeader(valor) {
  return limpiarEspacios(valor)
    .toUpperCase()
    .replace(/Nº|NRO\.?/g, 'N°');
}

/**
 * Parsea una fecha desde serial de Excel, objeto Date o cadena DD/MM/YYYY o YYYY-MM-DD.
 * Devuelve { iso: 'YYYY-MM-DD', dmy: 'DD/MM/YYYY' } o null si es inválida.
 */
function parsearFecha(valor) {
  if (valor === null || valor === undefined || valor === '') return null;

  let y;
  let m;
  let d;

  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    y = valor.getUTCFullYear();
    m = valor.getUTCMonth() + 1;
    d = valor.getUTCDate();
  } else if (typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    // Serial Excel (epoch 1899-12-30 UTC)
    const utcMs = Math.round((valor - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (Number.isNaN(dt.getTime())) return null;
    y = dt.getUTCFullYear();
    m = dt.getUTCMonth() + 1;
    d = dt.getUTCDate();
  } else {
    const texto = limpiarEspacios(valor);
    let match = FECHA_DMY_RE.exec(texto);
    if (match) {
      d = Number(match[1]);
      m = Number(match[2]);
      y = Number(match[3]);
    } else {
      match = FECHA_ISO_RE.exec(texto);
      if (match) {
        y = Number(match[1]);
        m = Number(match[2]);
        d = Number(match[3]);
      } else {
        return null;
      }
    }
  }

  if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) return null;
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() + 1 !== m || check.getUTCDate() !== d) {
    return null;
  }

  const mm = String(m).padStart(2, '0');
  const dd = String(d).padStart(2, '0');
  return { iso: `${y}-${mm}-${dd}`, dmy: `${dd}/${mm}/${y}` };
}

function normalizarFila(raw = {}) {
  const doc = limpiarEspacios(raw.documento).toUpperCase();
  const numDocRaw = limpiarEspacios(raw.numeroDocumento);
  const comp = limpiarEspacios(raw.complemento).toUpperCase();
  const exp = limpiarEspacios(raw.lugarExpedicion).toUpperCase();
  const nombres = limpiarEspacios(raw.nombres).toUpperCase();
  const primerApellido = limpiarEspacios(raw.primerApellido).toUpperCase();
  const segundoApellido = limpiarEspacios(raw.segundoApellido).toUpperCase();
  const fechaParsed = parsearFecha(raw.fechaNacimiento);
  const sexo = limpiarEspacios(raw.sexo).toUpperCase();
  const estadoCivil = limpiarEspacios(raw.estadoCivil).toUpperCase();
  const nacionalidad = limpiarEspacios(raw.nacionalidad).toUpperCase();
  const telefonoFijo = limpiarEspacios(raw.telefonoFijo);
  const telefonoMovil = limpiarEspacios(raw.telefonoMovil);
  const zona = limpiarEspacios(raw.zona);
  const direccion = limpiarEspacios(raw.direccion);
  const tipoSangre = limpiarEspacios(raw.tipoSangre).toUpperCase();
  const correoElectronico = limpiarEspacios(raw.correoElectronico).toLowerCase();

  return {
    documento: doc,
    numeroDocumento: numDocRaw,
    complemento: comp,
    lugarExpedicion: exp,
    nombres,
    primerApellido,
    segundoApellido,
    fechaNacimiento: fechaParsed ? fechaParsed.iso : limpiarEspacios(raw.fechaNacimiento),
    fechaNacimientoDmy: fechaParsed ? fechaParsed.dmy : '',
    sexo,
    estadoCivil,
    nacionalidad,
    telefonoFijo,
    telefonoMovil,
    zona,
    direccion,
    tipoSangre,
    correoElectronico,
  };
}

function llaveCompuesta(fila) {
  const doc = limpiarEspacios(fila.documento).toUpperCase();
  const num = limpiarEspacios(fila.numeroDocumento).toUpperCase();
  const comp = limpiarEspacios(fila.complemento).toUpperCase();
  return `${doc}|${num}|${comp}`;
}

function validarFila(raw = {}) {
  const fila = normalizarFila(raw);
  const errores = {};
  const hoyIso = new Date().toISOString().slice(0, 10);

  // A: DOCUMENTO
  if (!fila.documento) {
    errores.documento = 'Campo obligatorio vacío.';
  } else if (!CATALOGOS.documento.includes(fila.documento)) {
    errores.documento = `Valor inválido. Use: ${CATALOGOS.documento.join(', ')}.`;
  }

  // B: N° DOCUMENTO
  if (!fila.numeroDocumento) {
    errores.numeroDocumento = 'Campo obligatorio vacío.';
  } else if (/[:\-\s]/.test(fila.numeroDocumento) || /^[A-Z]+:/i.test(fila.numeroDocumento)) {
    errores.numeroDocumento = 'Ingrese solo el número sin prefijos, espacios ni guiones (separe el complemento en la columna C).';
  } else if (fila.documento === 'PASAPORTE') {
    if (!/^[A-Z0-9]{4,20}$/i.test(fila.numeroDocumento)) {
      errores.numeroDocumento = 'Número de pasaporte inválido (4 a 20 caracteres alfanuméricos).';
    }
  } else if (!/^\d{4,15}$/.test(fila.numeroDocumento)) {
    errores.numeroDocumento = 'Ingrese solo dígitos (4 a 15 números, sin letras ni símbolos).';
  }

  // C: COMPLEMENTO (opcional)
  if (fila.complemento) {
    if (fila.complemento.includes('-') || !COMPLEMENTO_RE.test(fila.complemento)) {
      errores.complemento = 'Complemento inválido. Use 1 a 3 caracteres alfanuméricos sin guiones (ej. 1A, 1B).';
    }
  }

  // D: LUGAR DE EXPEDICIÓN
  if (!fila.lugarExpedicion) {
    errores.lugarExpedicion = 'Campo obligatorio vacío.';
  } else if (!CATALOGOS.lugarExpedicion.includes(fila.lugarExpedicion)) {
    errores.lugarExpedicion = `Expedición inválida. Use: ${CATALOGOS.lugarExpedicion.join(', ')}.`;
  }

  // E: NOMBRES
  if (!fila.nombres) {
    errores.nombres = 'Campo obligatorio vacío.';
  } else if (fila.nombres.length > 100) {
    errores.nombres = 'Máximo 100 caracteres.';
  }

  // F: PRIMER APELLIDO
  if (!fila.primerApellido) {
    errores.primerApellido = 'Campo obligatorio vacío.';
  } else if (fila.primerApellido.length > 100) {
    errores.primerApellido = 'Máximo 100 caracteres.';
  }

  // G: SEGUNDO APELLIDO (opcional)
  if (fila.segundoApellido && fila.segundoApellido.length > 100) {
    errores.segundoApellido = 'Máximo 100 caracteres.';
  }

  // H: FECHA DE NACIMIENTO
  if (!fila.fechaNacimiento) {
    errores.fechaNacimiento = 'Campo obligatorio vacío.';
  } else {
    const parsed = parsearFecha(fila.fechaNacimiento);
    if (!parsed) {
      errores.fechaNacimiento = 'Fecha inválida. Use formato DD/MM/AAAA.';
    } else if (parsed.iso < '1920-01-01' || parsed.iso > hoyIso) {
      errores.fechaNacimiento = `La fecha debe estar entre 01/01/1920 y hoy (${hoyIso.split('-').reverse().join('/')}).`;
    }
  }

  // I: SEXO
  if (!fila.sexo) {
    errores.sexo = 'Campo obligatorio vacío.';
  } else if (!CATALOGOS.sexo.includes(fila.sexo)) {
    errores.sexo = `Valor inválido. Use: ${CATALOGOS.sexo.join(', ')}.`;
  }

  // J: ESTADO CIVIL
  if (!fila.estadoCivil) {
    errores.estadoCivil = 'Campo obligatorio vacío.';
  } else if (!CATALOGOS.estadoCivil.includes(fila.estadoCivil)) {
    errores.estadoCivil = `Valor inválido. Use: ${CATALOGOS.estadoCivil.join(', ')}.`;
  }

  // K: NACIONALIDAD
  if (!fila.nacionalidad) {
    errores.nacionalidad = 'Campo obligatorio vacío.';
  } else if (fila.nacionalidad.length > 60) {
    errores.nacionalidad = 'Máximo 60 caracteres.';
  }

  // L: TELÉFONO FIJO (opcional)
  if (fila.telefonoFijo) {
    if (!DIGITOS_RE.test(fila.telefonoFijo) || fila.telefonoFijo.length < 6 || fila.telefonoFijo.length > 12) {
      errores.telefonoFijo = 'Solo dígitos (entre 6 y 12 números, sin letras ni símbolos).';
    }
  }

  // M: TELÉFONO MÓVIL (obligatorio)
  if (!fila.telefonoMovil) {
    errores.telefonoMovil = 'Campo obligatorio vacío.';
  } else if (!DIGITOS_RE.test(fila.telefonoMovil) || fila.telefonoMovil.length < 7 || fila.telefonoMovil.length > 12) {
    errores.telefonoMovil = 'Solo dígitos (en Bolivia 8 dígitos, ej. 71234567).';
  }

  // N: ZONA (opcional)
  if (fila.zona && fila.zona.length > 120) {
    errores.zona = 'Máximo 120 caracteres.';
  }

  // O: DIRECCIÓN (obligatorio)
  if (!fila.direccion) {
    errores.direccion = 'Campo obligatorio vacío.';
  } else if (fila.direccion.length > 250) {
    errores.direccion = 'Máximo 250 caracteres.';
  }

  // P: TIPO DE SANGRE (opcional)
  if (fila.tipoSangre && !CATALOGOS.tipoSangre.includes(fila.tipoSangre)) {
    errores.tipoSangre = `Valor inválido. Use: ${CATALOGOS.tipoSangre.join(', ')}.`;
  }

  // Q: CORREO ELECTRÓNICO (opcional)
  if (fila.correoElectronico && !EMAIL_RE.test(fila.correoElectronico)) {
    errores.correoElectronico = 'Formato de correo inválido (ej. usuario@dominio.com).';
  }

  return { fila, errores };
}

function validarLote(filasEntrada = []) {
  const resultado = filasEntrada.map((raw, idx) => {
    const filaExcel = Number.isInteger(raw?.filaExcel) ? raw.filaExcel : idx + 9;
    const { fila, errores } = validarFila(raw);
    return {
      indice: idx + 1,
      filaExcel,
      ...fila,
      errores,
    };
  });

  // Detección de duplicados por llave compuesta (DOCUMENTO + N° DOCUMENTO + COMPLEMENTO)
  const ocurrencias = new Map();
  for (const item of resultado) {
    if (!item.documento || !item.numeroDocumento) continue;
    const key = llaveCompuesta(item);
    if (!ocurrencias.has(key)) ocurrencias.set(key, []);
    ocurrencias.get(key).push(item.filaExcel);
  }
  for (const item of resultado) {
    if (!item.documento || !item.numeroDocumento) continue;
    const key = llaveCompuesta(item);
    const filasDup = ocurrencias.get(key);
    if (filasDup && filasDup.length > 1) {
      const otras = filasDup.filter(n => n !== item.filaExcel);
      item.errores.numeroDocumento = `Documento duplicado en fila(s): ${otras.join(', ')}.`;
    }
  }

  let validos = 0;
  let conErrores = 0;
  for (const item of resultado) {
    const tieneError = Object.keys(item.errores).length > 0;
    item.valido = !tieneError;
    if (tieneError) conErrores += 1;
    else validos += 1;
  }

  return {
    filas: resultado,
    resumen: {
      total: resultado.length,
      validos,
      conErrores,
    },
  };
}

module.exports = {
  ENCABEZADOS_EXACTOS,
  CLAVES_COLUMNA,
  CATALOGOS,
  MAPA_ESTADO_CIVIL_BD,
  MAPA_SEXO_BD,
  limpiarEspacios,
  normalizarHeader,
  parsearFecha,
  normalizarFila,
  llaveCompuesta,
  validarFila,
  validarLote,
};
