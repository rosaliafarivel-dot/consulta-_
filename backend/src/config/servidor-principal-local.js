const os = require('os');
const { solicitudActual } = require('../middleware/contexto-solicitud');

// Opción virtual de administración: nunca se guarda como sede propietaria en PostgreSQL.
const ID_PRINCIPAL_LOCAL = -1;
function habilitado({ variables = process.env, plataforma = process.platform, equipo = os.hostname() } = {}) {
  try {
    const url = new URL(variables.DATABASE_URL);
    return variables.SERVIDOR_PRINCIPAL_LOCAL === '1' && plataforma === 'win32' &&
      variables.NODE_ENV !== 'production' && variables.SERVIDOR_PRINCIPAL_EQUIPO === equipo &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      decodeURIComponent(url.pathname.slice(1)) === variables.SERVIDOR_PRINCIPAL_BASE;
  } catch { return false; }
}

function esSesionPrincipal(req = solicitudActual()) {
  return habilitado() && req?.usuario?.rolCodigo === 'admin' &&
    req.usuario.establecimientoId === ID_PRINCIPAL_LOCAL && req.usuario.alcanceDatos === 'global_local';
}

function opcionPrincipal() {
  return { stb_id: ID_PRINCIPAL_LOCAL, stb_nombre: 'Servidor principal', stb_tipo: 'administracion_global_local',
    stb_departamento: '', stb_ciudad: 'Este entorno · Todas las sucursales', stb_direccion: '', stb_telefono: '',
    stb_nivel: '', stb_ente_gestor: 'Caja de Salud de Caminos y R.A.', stb_estado: 'activo', stb_admin_usuario_id: null };
}
module.exports = { ID_PRINCIPAL_LOCAL, habilitado, esSesionPrincipal, opcionPrincipal };
