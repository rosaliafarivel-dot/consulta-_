/** Canal Ciudadanía Digital (AGETIC): interfaz lista, integración oficial pendiente. */
const CANAL = 'CIUDADANIA_DIGITAL';

const obtenerDestinatario = (empresa) => (empresa.nit ? `NIT ${empresa.nit}` : null);

async function enviar() {
  return {
    estado: 'PENDIENTE_INTEGRACION',
    proveedor: 'AGETIC_PENDIENTE',
    respuestaExterna: null,
    errorDetalle: 'Canal preparado: falta conectar la API de notificaciones de Ciudadanía Digital (AGETIC) en una fase posterior.',
  };
}

module.exports = { canal: CANAL, obtenerDestinatario, enviar, habilitado: false };
