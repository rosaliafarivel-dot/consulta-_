const os = require('os');
const { solicitudActual } = require('../middleware/contexto-solicitud');

// Opción virtual de administración: nunca se guarda como sede propietaria en PostgreSQL.
const ID_PRINCIPAL_LOCAL = -1;
let configuracionDb = null;
let estadoDb = 'no_consultada';

// Sólo se ejecuta al arrancar el servicio o desde el diagnóstico administrativo,
// fuera de HTTP. Esta configuración de servidor no es una sucursal de negocio.
async function cargarDesdeBase(prisma) {
  configuracionDb = null;
  try {
    const registros = await prisma.$queryRawUnsafe(`SELECT perfil, habilitado, base_datos,
      current_database() AS base_actual FROM public.integra_configuracion_servidor WHERE id = 1`);
    configuracionDb = registros[0] ?? null;
    estadoDb = configuracionDb ? 'leida' : 'sin_configuracion';
  } catch (error) {
    // Una instalación anterior no tiene la tabla. La configuración .env sigue
    // funcionando; no se crea ni se modifica ninguna tabla desde la aplicación.
    estadoDb = error?.meta?.code === '42P01' || error?.code === 'P2021' ? 'tabla_no_instalada' : 'no_se_pudo_leer';
  }
  return { estado: estadoDb };
}

function diagnosticar({ variables = process.env, plataforma = process.platform, equipo = os.hostname(), configuracionBase = configuracionDb } = {}) {
  try {
    const url = new URL(variables.DATABASE_URL);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) return { habilitado: false, motivo: 'DATABASE_URL no identifica PostgreSQL' };
    const baseCorrecta = Boolean(variables.SERVIDOR_PRINCIPAL_BASE) &&
      decodeURIComponent(url.pathname.slice(1)) === variables.SERVIDOR_PRINCIPAL_BASE;
    // Un apagado o perfil sucursal explícito siempre prevalece, incluso si una
    // copia de base conserva la configuración del central.
    if (variables.SERVIDOR_PRINCIPAL_HABILITADO !== undefined && variables.SERVIDOR_PRINCIPAL_HABILITADO !== '1') {
      return { habilitado: false, motivo: 'Servidor principal deshabilitado explícitamente' };
    }
    if (variables.INTEGRA_PERFIL_SERVIDOR === 'sucursal') return { habilitado: false, motivo: 'Este servidor está configurado como sucursal' };
    if (configuracionBase) {
      const baseUrl = decodeURIComponent(url.pathname.slice(1));
      if (configuracionBase.perfil !== 'principal' || configuracionBase.habilitado !== true) {
        return { habilitado: false, motivo: 'Modo central deshabilitado en la configuración SQL' };
      }
      if (configuracionBase.base_datos !== baseUrl || configuracionBase.base_actual !== baseUrl) {
        return { habilitado: false, motivo: 'La configuración SQL no corresponde a esta base' };
      }
      return { habilitado: true, perfil: 'principal', origen: 'sql', motivo: 'Servidor principal habilitado desde pgAdmin; configuración cargada al iniciar el servicio' };
    }
    // Configuración explícita del central: funciona en Linux/producción y no
    // depende del nombre efímero del contenedor ni de que PostgreSQL sea local.
    if (variables.SERVIDOR_PRINCIPAL_HABILITADO !== undefined) {
      if (variables.SERVIDOR_PRINCIPAL_HABILITADO !== '1') return { habilitado: false, motivo: 'Servidor principal deshabilitado explícitamente' };
      if (variables.INTEGRA_PERFIL_SERVIDOR !== 'principal') return { habilitado: false, motivo: 'INTEGRA_PERFIL_SERVIDOR debe ser principal; no habilitar en una sucursal' };
      if (!baseCorrecta) return { habilitado: false, motivo: 'SERVIDOR_PRINCIPAL_BASE no coincide con la base de DATABASE_URL' };
      return { habilitado: true, perfil: 'principal', motivo: 'Administración central habilitada explícitamente' };
    }
    if (variables.INTEGRA_PERFIL_SERVIDOR === 'sucursal') return { habilitado: false, motivo: 'Este servidor está configurado como sucursal' };
    const local = variables.SERVIDOR_PRINCIPAL_LOCAL === '1' && plataforma === 'win32' &&
      variables.NODE_ENV !== 'production' && variables.SERVIDOR_PRINCIPAL_EQUIPO === equipo &&
      ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname) &&
      baseCorrecta;
    return { habilitado: local, perfil: local ? 'desarrollo' : undefined,
      motivo: local ? 'Modo local de desarrollo habilitado' : 'Sin configuración de central; el modo local requiere Windows, equipo y base coincidentes, fuera de producción' };
  } catch { return { habilitado: false, motivo: 'DATABASE_URL no está configurada o no es válida' }; }
}
function habilitado(opciones) { return diagnosticar(opciones).habilitado; }

function esSesionPrincipal(req = solicitudActual()) {
  return habilitado() && req?.usuario?.rolCodigo === 'admin' &&
    req.usuario.establecimientoId === ID_PRINCIPAL_LOCAL && req.usuario.alcanceDatos === 'global_local';
}

function opcionPrincipal() {
  return { stb_id: ID_PRINCIPAL_LOCAL, stb_nombre: 'Servidor principal', stb_tipo: 'administracion_global_local',
    stb_departamento: '', stb_ciudad: diagnosticar().perfil === 'principal' ? 'Central · Todas las sucursales' : 'Este entorno · Todas las sucursales', stb_direccion: '', stb_telefono: '',
    stb_nivel: '', stb_ente_gestor: 'Caja de Salud de Caminos y R.A.', stb_estado: 'activo', stb_admin_usuario_id: null };
}
module.exports = { ID_PRINCIPAL_LOCAL, habilitado, diagnosticar, cargarDesdeBase, esSesionPrincipal, opcionPrincipal };
