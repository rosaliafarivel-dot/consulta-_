const asyncHandler = require('../../middleware/async-handler');
const ApiError = require('../../utils/api-error');
const service = require('./usuarios.service');

const actor = (req) => ({ id: req.usuario?.id, rolCodigo: req.usuario?.rolCodigo });

const listar = asyncHandler(async (req, res) => {
  res.json({ data: await service.listar() });
});

const obtener = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtener(req.params.id) });
});

const crear = asyncHandler(async (req, res) => {
  res.status(201).json({ data: await service.crear(req.body || {}) });
});

const actualizar = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizar(req.params.id, req.body || {}, actor(req)) });
});

// ── Perfil propio ────────────────────────────────────────────────────
const miPerfil = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerPerfil(req.usuario.id) });
});

const actualizarMiPerfil = asyncHandler(async (req, res) => {
  res.json({ data: await service.actualizarPerfil(req.usuario.id, req.body || {}) });
});

const cambiarMiContrasena = asyncHandler(async (req, res) => {
  res.json({ data: await service.cambiarContrasena(req.usuario.id, req.body || {}) });
});

// ── Zonas ────────────────────────────────────────────────────────────
const obtenerZonas = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerZonas(req.params.id) });
});

const asignarZonas = asyncHandler(async (req, res) => {
  res.json({ data: await service.asignarZonas(req.params.id, req.body?.zonaIds) });
});

// ── Permisos ─────────────────────────────────────────────────────────
const obtenerPermisos = asyncHandler(async (req, res) => {
  res.json({ data: await service.obtenerPermisos(req.params.id) });
});

const guardarPermisos = asyncHandler(async (req, res) => {
  res.json({ data: await service.guardarPermisos(req.params.id, req.body?.excepciones, actor(req)) });
});

const misAccesos = asyncHandler(async (req, res) => {
  res.json({ data: await service.misAccesos(req.usuario.id) });
});

// ── Foto ─────────────────────────────────────────────────────────────
const enviarFoto = (res, { mime, datos, actualizadoEn }) => {
  res.set({
    'Content-Type': mime,
    'Content-Length': datos.length,
    // Es la cara de una persona: nada de cachés compartidas, y se revalida siempre.
    'Cache-Control': 'private, no-cache',
    ETag: `"${actualizadoEn.getTime()}"`,
    'X-Content-Type-Options': 'nosniff',
  });
  res.send(datos);
};

const obtenerFoto = asyncHandler(async (req, res) => {
  enviarFoto(res, await service.obtenerFoto(req.params.id));
});

const guardarFoto = asyncHandler(async (req, res) => {
  res.json({ data: await service.guardarFoto(req.params.id, req.file?.buffer) });
});

const eliminarFoto = asyncHandler(async (req, res) => {
  res.json({ data: await service.eliminarFoto(req.params.id) });
});

const guardarFotoPropia = asyncHandler(async (req, res) => {
  res.json({ data: await service.guardarFoto(req.usuario.id, req.file?.buffer) });
});

const eliminarFotoPropia = asyncHandler(async (req, res) => {
  res.json({ data: await service.eliminarFoto(req.usuario.id) });
});

module.exports = {
  listar, obtener, crear, actualizar,
  miPerfil, actualizarMiPerfil, cambiarMiContrasena,
  obtenerZonas, asignarZonas,
  obtenerPermisos, guardarPermisos, misAccesos,
  obtenerFoto, guardarFoto, eliminarFoto, guardarFotoPropia, eliminarFotoPropia,
};
