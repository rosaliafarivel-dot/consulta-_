const service = require('./rrhh-fundaciones.service');

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
const responder = (res, valor, estado = 200) => res.status(estado).json({ data: valor });
const actor = (req) => ({ usuarioId: req.usuario?.id, ip: req.ip || null });

exports.listarCatalogos = asyncRoute(async (req, res) => responder(res, await service.listarCatalogos(req.query)));
exports.crearCatalogo = asyncRoute(async (req, res) => responder(res, await service.crearCatalogo(req.params.tipo, req.body, actor(req)), 201));
exports.actualizarCatalogo = asyncRoute(async (req, res) => responder(res, await service.actualizarCatalogo(req.params.tipo, req.params.id, req.body, actor(req))));
exports.listarFeriados = asyncRoute(async (req, res) => responder(res, await service.listarFeriados(req.query)));
exports.crearFeriado = asyncRoute(async (req, res) => responder(res, await service.crearFeriado(req.body, actor(req)), 201));
exports.actualizarFeriado = asyncRoute(async (req, res) => responder(res, await service.actualizarFeriado(req.params.id, req.body, actor(req))));
exports.actualizarConfiguracionAsistencia = asyncRoute(async (req, res) => responder(res, await service.actualizarConfiguracionAsistencia(req.body, actor(req))));
exports.listarAuditoria = asyncRoute(async (req, res) => responder(res, await service.listarAuditoria(req.query)));
