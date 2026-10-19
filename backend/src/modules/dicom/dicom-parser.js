// Parser mínimo de archivos DICOM Part10 — solo extrae un puñado de tags
// (identificadores de estudio/serie/instancia y metadata descriptiva básica),
// no es una librería DICOM de propósito general. Soporta los dos transfer
// syntaxes que cubren la inmensa mayoría de archivos reales (y cualquier cosa
// que construyamos para pruebas): Implicit VR Little Endian y Explicit VR
// Little Endian. El grupo de File Meta Information (0002,xxxx) es SIEMPRE
// Explicit VR LE sin importar el transfer syntax del dataset principal.

const TRANSFER_SYNTAX_IMPLICIT_VR_LE = '1.2.840.10008.1.2';
const TRANSFER_SYNTAX_EXPLICIT_VR_LE = '1.2.840.10008.1.2.1';

// VRs cuya codificación explícita usa un campo de longitud de 4 bytes
// (precedido por 2 bytes reservados) en vez de 2 bytes.
const VR_LONGITUD_4_BYTES = new Set(['OB', 'OW', 'OF', 'SQ', 'UT', 'UN']);

// Diccionario mínimo para Implicit VR (la VR no viaja en el stream ahí).
// Clave: "GGGG,EEEE" en mayúsculas hex.
const DICCIONARIO_IMPLICITO = {
  '0008,0018': 'UI', // SOPInstanceUID
  '0008,0020': 'DA', // StudyDate
  '0008,0050': 'SH', // AccessionNumber
  '0008,0060': 'CS', // Modality
  '0008,1030': 'LO', // StudyDescription
  '0010,0010': 'PN', // PatientName
  '0010,0020': 'LO', // PatientID
  '0020,000D': 'UI', // StudyInstanceUID
  '0020,000E': 'UI', // SeriesInstanceUID
};

function tagKey(grupo, elemento) {
  const g = grupo.toString(16).padStart(4, '0').toUpperCase();
  const e = elemento.toString(16).padStart(4, '0').toUpperCase();
  return `${g},${e}`;
}

function limpiarValorString(buf) {
  // Los valores DICOM se rellenan a longitud par con espacio (o null para UI).
  return buf.toString('latin1').replace(/[\0\s]+$/g, '').trim();
}

class LectorDicomError extends Error {}

/**
 * Lee elementos Explicit VR LE desde `buf` empezando en `offset`, hasta
 * `limite` (exclusivo). Invoca `onElemento(grupo, elemento, vr, valorBuffer)`
 * por cada uno. Devuelve el offset final.
 */
function leerElementosExplicitos(buf, offset, limite, onElemento) {
  let pos = offset;
  while (pos < limite) {
    if (pos + 8 > buf.length) throw new LectorDicomError('Elemento truncado (Explicit VR)');
    const grupo = buf.readUInt16LE(pos);
    const elemento = buf.readUInt16LE(pos + 2);
    const vr = buf.toString('ascii', pos + 4, pos + 6);
    let longitud;
    let valorOffset;
    if (VR_LONGITUD_4_BYTES.has(vr)) {
      if (pos + 12 > buf.length) throw new LectorDicomError('Cabecera de elemento truncada (VR longitud 4 bytes)');
      longitud = buf.readUInt32LE(pos + 8);
      valorOffset = pos + 12;
    } else {
      longitud = buf.readUInt16LE(pos + 6);
      valorOffset = pos + 8;
    }
    if (valorOffset + longitud > buf.length) throw new LectorDicomError('Valor de elemento truncado');
    const valor = buf.subarray(valorOffset, valorOffset + longitud);
    onElemento(grupo, elemento, vr, valor);
    pos = valorOffset + longitud;
  }
  return pos;
}

/** Lee elementos Implicit VR LE (VR resuelta vía diccionario mínimo). */
function leerElementosImplicitos(buf, offset, limite, onElemento) {
  let pos = offset;
  while (pos < limite) {
    if (pos + 8 > buf.length) throw new LectorDicomError('Elemento truncado (Implicit VR)');
    const grupo = buf.readUInt16LE(pos);
    const elemento = buf.readUInt16LE(pos + 2);
    const longitud = buf.readUInt32LE(pos + 4);
    const valorOffset = pos + 8;
    if (longitud === 0xffffffff) {
      // Longitud indefinida (típicamente SQ) — no la necesitamos para los tags
      // mínimos que buscamos; si aparece, no podemos seguir de forma segura.
      throw new LectorDicomError('Longitud indefinida no soportada por este parser mínimo');
    }
    if (valorOffset + longitud > buf.length) throw new LectorDicomError('Valor de elemento truncado');
    const valor = buf.subarray(valorOffset, valorOffset + longitud);
    const vr = DICCIONARIO_IMPLICITO[tagKey(grupo, elemento)];
    if (vr) onElemento(grupo, elemento, vr, valor);
    pos = valorOffset + longitud;
  }
  return pos;
}

/**
 * Parsea un buffer con un archivo DICOM Part10 completo y devuelve los tags
 * mínimos necesarios para STOW-RS/WADO-RS. Lanza LectorDicomError (mensaje
 * claro) si el preámbulo/magic o el File Meta group faltan o están mal
 * formados — nunca debe reventar con una excepción genérica no controlada.
 */
function parseArchivoDicom(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 132) {
    throw new LectorDicomError('Archivo demasiado pequeño para ser DICOM Part10 válido');
  }
  const magic = buffer.toString('ascii', 128, 132);
  if (magic !== 'DICM') {
    throw new LectorDicomError('Falta la firma "DICM" en el offset 128 (no es DICOM Part10)');
  }

  let pos = 132;

  // File Meta Information: siempre Explicit VR LE. El primer elemento debe
  // ser (0002,0000) FileMetaInformationGroupLength (VR UL, longitud 2 bytes = 4).
  if (pos + 12 > buffer.length) throw new LectorDicomError('Archivo truncado en el grupo File Meta Information');
  const grupo0 = buffer.readUInt16LE(pos);
  const elemento0 = buffer.readUInt16LE(pos + 2);
  const vr0 = buffer.toString('ascii', pos + 4, pos + 6);
  if (grupo0 !== 0x0002 || elemento0 !== 0x0000 || vr0 !== 'UL') {
    throw new LectorDicomError('Falta (0002,0000) FileMetaInformationGroupLength al inicio del File Meta group');
  }
  const longitudGrupo = buffer.readUInt16LE(pos + 6) === 4
    ? buffer.readUInt32LE(pos + 8)
    : (() => { throw new LectorDicomError('Longitud inesperada para FileMetaInformationGroupLength'); })();
  const finMetaDatos = pos + 12 + longitudGrupo;
  if (finMetaDatos > buffer.length) throw new LectorDicomError('El File Meta group declara más bytes de los que el archivo contiene');

  let transferSyntaxUid = null;
  leerElementosExplicitos(buffer, pos + 12, finMetaDatos, (grupo, elemento, vr, valor) => {
    if (grupo === 0x0002 && elemento === 0x0010) {
      transferSyntaxUid = limpiarValorString(valor);
    }
  });

  if (!transferSyntaxUid) {
    throw new LectorDicomError('Falta (0002,0010) TransferSyntaxUID en el File Meta group');
  }

  const tags = {
    studyInstanceUid: null,
    seriesInstanceUid: null,
    sopInstanceUid: null,
    modality: null,
    patientId: null,
    patientName: null,
    studyDate: null,
    studyDescription: null,
    accessionNumber: null,
  };

  const asignar = (grupo, elemento, valor) => {
    const clave = tagKey(grupo, elemento);
    const texto = limpiarValorString(valor) || null;
    switch (clave) {
      case '0008,0018': tags.sopInstanceUid = texto; break;
      case '0008,0020': tags.studyDate = texto; break;
      case '0008,0050': tags.accessionNumber = texto; break;
      case '0008,0060': tags.modality = texto; break;
      case '0008,1030': tags.studyDescription = texto; break;
      case '0010,0010': tags.patientName = texto; break;
      case '0010,0020': tags.patientId = texto; break;
      case '0020,000D': tags.studyInstanceUid = texto; break;
      case '0020,000E': tags.seriesInstanceUid = texto; break;
      default: break;
    }
  };

  const finDataset = buffer.length;
  if (transferSyntaxUid === TRANSFER_SYNTAX_EXPLICIT_VR_LE) {
    leerElementosExplicitos(buffer, finMetaDatos, finDataset, (grupo, elemento, vr, valor) => asignar(grupo, elemento, valor));
  } else if (transferSyntaxUid === TRANSFER_SYNTAX_IMPLICIT_VR_LE) {
    leerElementosImplicitos(buffer, finMetaDatos, finDataset, (grupo, elemento, vr, valor) => asignar(grupo, elemento, valor));
  } else {
    throw new LectorDicomError(`Transfer syntax no soportado por este parser mínimo: ${transferSyntaxUid}`);
  }

  return tags;
}

module.exports = { parseArchivoDicom, LectorDicomError };
