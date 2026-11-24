const prisma = require('../config/prisma-client');
const { conSolicitud } = require('./contexto-solicitud');

// Cache en memoria simple para no consultar Usuario en cada request auditado.
const cacheNombres = new Map();

async function nombreUsuario(id) {
  if (!id) return 'anónimo';
  if (cacheNombres.has(id)) return cacheNombres.get(id);
  const u = await prisma.usuario.findUnique({ where: { id: Number(id) } });
  const nombre = u ? `${u.nombre} ${u.apellido}` : `usuario#${id}`;
  cacheNombres.set(id, nombre);
  return nombre;
}

// Rutas GET que cuentan como "acceso a datos clínicos" (además de toda mutación,
// que siempre se audita sin importar la ruta).
const RUTAS_ACCESO_CLINICO = [/^\/api\/asegurados\/\d+/, /^\/api\/historia-clinica\//, /^\/fhir\/Patient\//];

/**
 * Bitácora de auditoría real y transversal: registra en `EventoTrazabilidad`
 * toda mutación (POST/PUT/PATCH/DELETE) de la API y todo acceso de lectura a
 * datos clínicos de un paciente puntual. Se engancha una sola vez a nivel de
 * aplicación (antes de montar los routers) en lugar de repetir la llamada en
 * cada servicio de dominio.
 */
function auditoria(req, res, next) {
  res.on('finish', () => conSolicitud(req, () => {
    if (res.statusCode < 200 || res.statusCode >= 300) return;

    const rutaSinQuery = req.originalUrl.split('?')[0];
    const esMutacion = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method);
    const esAccesoClinico = req.method === 'GET' && RUTAS_ACCESO_CLINICO.some((r) => r.test(rutaSinQuery));
    if (!esMutacion && !esAccesoClinico) return;

    const tipo = esMutacion ? 'modificacion' : 'acceso';
    const modulo = rutaSinQuery.replace(/^\/(api|fhir|dicomweb)\//, '').split('/')[0] || 'sistema';

    (async () => {
      try {
        const usuario = await nombreUsuario(req.usuario?.id);
        const ahora = new Date();
        await prisma.eventoTrazabilidad.create({
          data: {
            fecha: ahora,
            hora: ahora.toTimeString().slice(0, 5),
            usuario,
            tipo,
            accion: `${req.method} ${rutaSinQuery}`,
            modulo,
            detalle: esMutacion ? 'Modificación de datos' : 'Consulta de datos clínicos',
            ip: req.ip ?? '',
          },
        });
      } catch (err) {
        console.error('[Auditoría] No se pudo registrar el evento:', err.message);
      }
    })();
  }));
  next();
}

module.exports = { auditoria };
