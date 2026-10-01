// Encoder mínimo de mensajes HL7 v2.x (pipe/hat), suficiente para el set acotado
// de mensajes que este proyecto genera (ADT, ORM, RDE). No pretende ser una
// implementación completa del estándar — es una bitácora reproducible lista
// para conectar a un envío MLLP real cuando exista un receptor externo.

let contador = 0;

function siguienteControlId() {
  contador += 1;
  return `MSG${Date.now()}${contador}`;
}

function formatearFechaHL7(fecha) {
  const f = fecha ?? new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${f.getFullYear()}${pad(f.getMonth() + 1)}${pad(f.getDate())}${pad(f.getHours())}${pad(f.getMinutes())}${pad(f.getSeconds())}`;
}

function msh(tipoMensaje, controlId) {
  return ['MSH', '^~\\&', 'INTEGRA', 'ESTABLECIMIENTO', 'RECEPTOR', 'RECEPTOR', formatearFechaHL7(), '', tipoMensaje, controlId, 'P', '2.5.1'].join('|');
}

function pid(ci, nombreCompleto, fechaNacimiento, genero) {
  return ['PID', '1', '', ci ?? '', '', nombreCompleto ?? '', '', fechaNacimiento ?? '', genero ?? ''].join('|');
}

function pv1(clasePaciente, ubicacion, medico) {
  return ['PV1', '1', clasePaciente ?? '', ubicacion ?? '', '', '', '', medico ?? ''].join('|');
}

function dg1(codigoCie10, descripcion) {
  return ['DG1', '1', 'I10', codigoCie10 ?? '', descripcion ?? ''].join('|');
}

function orc(estadoOrden) {
  return ['ORC', estadoOrden ?? 'NW'].join('|');
}

function obr(estudiosSolicitados) {
  return ['OBR', '1', '', '', estudiosSolicitados ?? ''].join('|');
}

function rxe(medicamento, dosis, via, frecuencia) {
  return ['RXE', '', medicamento ?? '', dosis ?? '', '', via ?? '', frecuencia ?? ''].join('|');
}

function obx(secuencia, tipoValor, identificador, valor, unidades, rangoReferencia) {
  return ['OBX', String(secuencia ?? 1), tipoValor ?? 'ST', identificador ?? '', '', valor ?? '', unidades ?? '', rangoReferencia ?? '', '', '', 'F'].join('|');
}

/** Une segmentos con \r (separador de segmento HL7) y cierra el mensaje. */
function construirMensaje(segmentos) {
  return segmentos.filter(Boolean).join('\r') + '\r';
}

module.exports = { msh, pid, pv1, dg1, orc, obr, rxe, obx, construirMensaje, siguienteControlId, formatearFechaHL7 };
