const service = require('./rrhh-empleados.service');
const { registrarAuditoria } = require('../rrhh/rrhh-auditoria.service');

const ruta = (accion) => async (req, res, next) => {
  try { await accion(req, res); } catch (error) { next(error); }
};
const responder = (res, data, status = 200) => res.status(status).json({ data });
const auditar = (req, accion, entidadId, detalle, despues) => registrarAuditoria({ usuarioId: req.usuario?.id, ip: req.ip, accion, entidad: 'empleado', entidadId, detalle, despues });

exports.listar = ruta(async (req, res) => responder(res, await service.listar(req.query)));
exports.catalogos = ruta(async (_req, res) => responder(res, await service.catalogos()));
exports.obtener = ruta(async (req, res) => responder(res, await service.obtener(req.params.id)));
exports.crear = ruta(async (req, res) => { const empleado = await service.crear(req.body || {}); await auditar(req, 'crear', empleado.id, 'Registró ficha de empleado', empleado); responder(res, empleado, 201); });
exports.actualizar = ruta(async (req, res) => { const empleado = await service.actualizar(req.params.id, req.body || {}); await auditar(req, 'actualizar', empleado.id, 'Actualizó ficha de empleado', empleado); responder(res, empleado); });
exports.supervisores = ruta(async (req, res) => { const empleado = await service.definirSupervisores(req.params.id, req.body?.supervisorIds); await auditar(req, 'supervisores', empleado.id, 'Actualizó supervisores del empleado', empleado); responder(res, empleado); });
