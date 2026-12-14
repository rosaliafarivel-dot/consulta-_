const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { authJwt } = require('../../middleware/auth-jwt');
const { conSolicitud } = require('../../middleware/contexto-solicitud');
const { menusPermitidos, exigirSede } = require('./fichaje.acceso');
const env = require('../../config/env');

const PATH_SOCKET = '/api/fichaje/tiempo-real';
const sala = (sedeId, seccion) => `fichaje:${sedeId}:${seccion}`;
let io;

function instalar(servidor) {
  io = new Server(servidor, {
    path: PATH_SOCKET,
    cors: { origin: env.corsOrigin },
    allowRequest: (req, done) => {
      const origen = req.headers.origin;
      const configurado = env.corsOrigin === '*' || [env.corsOrigin].flat().includes(origen);
      done(null, !origen || configurado || origen === `https://${req.headers.host}` || origen === `http://${req.headers.host}`);
    },
  });

  io.use(async (socket, next) => {
    const { token, sedeId, seccion } = socket.handshake.auth || {};
    const req = {
      headers: { authorization: typeof token === 'string' ? `Bearer ${token}` : '' },
      method: 'GET',
      originalUrl: PATH_SOCKET,
    };
    if (sedeId != null) req.headers['x-integra-sede-operacion'] = String(sedeId);

    try {
      await conSolicitud(req, async () => {
        await new Promise((resolve, reject) => authJwt(req, null, (err) => (err ? reject(err) : resolve())));
        const menus = await menusPermitidos(req.usuario);
        if (!menus.some((menu) => menu.mns_ruta === `/fichaje/${seccion}`)) {
          throw new Error('Permiso insuficiente');
        }
        socket.data.sala = sala(exigirSede(req), seccion);
        const exp = jwt.decode(token)?.exp;
        socket.data.expiraEn = exp ? Math.max(0, exp * 1000 - Date.now()) : 15 * 60 * 1000;
      });
      next();
    } catch {
      next(new Error('Conexión de Fichaje no autorizada'));
    }
  });

  io.on('connection', (socket) => {
    socket.join(socket.data.sala);
    const renovar = setTimeout(() => socket.disconnect(true), Math.min(socket.data.expiraEn, 15 * 60 * 1000));
    renovar.unref();
    socket.on('disconnect', () => clearTimeout(renovar));
  });
}

function notificar(sedeId, ...secciones) {
  if (!io || !sedeId) return;
  for (const seccion of secciones) {
    io.to(sala(sedeId, seccion)).emit('fichaje:actualizar');
  }
}

module.exports = { instalar, notificar };
