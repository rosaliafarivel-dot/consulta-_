const service = require('./rrhh.service');

function asyncRoute(fn) { return (req, res, next) => Promise.resolve(fn(req, res)).catch(next); }
const data = (res, value, status = 200) => res.status(status).json({ data: value });

exports.listarEmpleados = asyncRoute(async (req, res) => data(res, await service.listarEmpleados(req.query)));
exports.crearEmpleado = asyncRoute(async (req, res) => data(res, await service.crearEmpleado(req.body), 201));
exports.actualizarEmpleado = asyncRoute(async (req, res) => data(res, await service.actualizarEmpleado(req.params.id, req.body)));
exports.listarContratos = asyncRoute(async (req, res) => data(res, await service.listarContratos(req.query)));
exports.crearContrato = asyncRoute(async (req, res) => data(res, await service.crearContrato(req.body)));
exports.listarAsistencias = asyncRoute(async (req, res) => data(res, await service.listarAsistencias(req.query)));
exports.registrarAsistencia = asyncRoute(async (req, res) => data(res, await service.registrarAsistencia(req.body, req.usuario.id), 201));
exports.listarVacaciones = asyncRoute(async (req, res) => data(res, await service.listarVacaciones(req.query)));
exports.solicitarVacacion = asyncRoute(async (req, res) => data(res, await service.solicitarVacacion(req.body), 201));
exports.resolverVacacion = asyncRoute(async (req, res) => data(res, await service.resolverVacacion(req.params.id, req.body)));
