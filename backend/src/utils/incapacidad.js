const TRANSICIONES = {
  emitir: { desde: ['BORRADOR'], hasta: 'EMITIDA', roles: ['admin', 'medico'] },
  presentar: { desde: ['EMITIDA'], hasta: 'PRESENTADA' },
  recibir: { desde: ['PRESENTADA'], hasta: 'RECIBIDA' },
  validar: { desde: ['RECIBIDA', 'SUBSANACION'], hasta: 'EN_VALIDACION' },
  observar: { desde: ['RECIBIDA', 'EN_VALIDACION'], hasta: 'OBSERVADA', motivo: true },
  subsanar: { desde: ['OBSERVADA'], hasta: 'SUBSANACION', motivo: true },
  aprobar: { desde: ['EN_VALIDACION'], hasta: 'VALIDADA' },
  registrar: { desde: ['VALIDADA'], hasta: 'REGISTRADA' },
  comunicar: { desde: ['REGISTRADA'], hasta: 'COMUNICADA_AL_EMPLEADOR' },
  anular: { desde: ['BORRADOR', 'EMITIDA', 'PRESENTADA', 'RECIBIDA', 'EN_VALIDACION', 'OBSERVADA', 'SUBSANACION', 'VALIDADA', 'REGISTRADA'], hasta: 'ANULADA', motivo: true },
};

function soloFecha(valor) {
  const texto = valor instanceof Date ? valor.toISOString() : String(valor ?? '');
  const fecha = new Date(`${texto.slice(0, 10)}T00:00:00.000Z`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

function diasInclusive(inicio, fin) {
  const a = soloFecha(inicio); const b = soloFecha(fin);
  if (!a || !b || b < a) return null;
  return Math.round((b - a) / 86400000) + 1;
}

function accionesPosibles(estado) {
  return Object.entries(TRANSICIONES).filter(([, t]) => t.desde.includes(estado)).map(([accion]) => accion);
}

module.exports = { TRANSICIONES, soloFecha, diasInclusive, accionesPosibles };
