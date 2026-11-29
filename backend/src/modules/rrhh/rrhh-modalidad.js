const normalizar = valor => String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toUpperCase();
function modalidadRrhh(empleado = {}, contrato = {}) {
  const reconocer = valor => {
    const v = normalizar(valor);
    if (v === '3' || /CONSULT|EN LINEA|PRODUCTO/.test(v)) return 'CONSULTORIA';
    if (v === '1' || /ITEM|INDEFIN|PERMANENTE/.test(v)) return 'ITEM';
    if (v === '2' || /EVENTUAL|PLAZO|LABORAL/.test(v)) return 'EVENTUAL';
    return null;
  };
  return reconocer(contrato.tipo) || reconocer(empleado.modalidad) || reconocer(empleado.modalidadId)
    || reconocer(empleado.tipoContrato?.nombre)
    || (/^CON[-/]/.test(normalizar(contrato.numero || empleado.numeroContrato)) ? 'CONSULTORIA' : null)
    || (/^LAB[-/]/.test(normalizar(contrato.numero || empleado.numeroContrato)) ? 'EVENTUAL' : null)
    || (empleado.numeroItem ? 'ITEM' : 'SIN DEFINIR');
}
module.exports = { modalidadRrhh };
