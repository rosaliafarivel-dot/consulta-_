const crypto = require('crypto');

// Raíz de UID propia para este proyecto (no registrada oficialmente ante una
// autoridad DICOM real — un despliegue en producción usaría una raíz OID
// propia asignada). Alcanza para generar UIDs sintácticamente válidos y únicos
// que un PACS/modalidad real podría usar para correlacionar la orden con el estudio.
const UID_ROOT = '2.25';

function generarStudyInstanceUid() {
  const numero = BigInt('0x' + crypto.randomBytes(16).toString('hex'));
  return `${UID_ROOT}.${numero.toString()}`;
}

function generarAccessionNumber(secuencial) {
  const anio = new Date().getFullYear();
  return `ACC-${anio}-${String(secuencial).padStart(6, '0')}`;
}

module.exports = { generarStudyInstanceUid, generarAccessionNumber };
