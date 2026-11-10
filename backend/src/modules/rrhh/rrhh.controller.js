const service = require('./rrhh.service');
const { registrarAuditoria } = require('./rrhh-auditoria.service');

function asyncRoute(fn) { return (req, res, next) => Promise.resolve(fn(req, res)).catch(next); }
const data = (res, value, status = 200) => res.status(status).json({ data: value });

exports.listarEmpleados = asyncRoute(async (req, res) => data(res, await service.listarEmpleados(req.query)));
exports.crearEmpleado = asyncRoute(async (req, res) => {
  const creado = await service.crearEmpleado(req.body);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'crear', entidad: 'empleado', entidadId: creado.id, detalle: `Registró empleado: ${creado.nombres} ${creado.apellidos}`, despues: creado, ip: req.ip || null });
  data(res, creado, 201);
});
exports.actualizarEmpleado = asyncRoute(async (req, res) => {
  const actualizado = await service.actualizarEmpleado(req.params.id, req.body);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'actualizar', entidad: 'empleado', entidadId: actualizado.id, detalle: `Actualizó empleado: ${actualizado.nombres} ${actualizado.apellidos}`, despues: actualizado, ip: req.ip || null });
  data(res, actualizado);
});
exports.listarContratos = asyncRoute(async (req, res) => data(res, await service.listarContratos(req.query)));
exports.crearContrato = asyncRoute(async (req, res) => {
  const creado = await service.crearContrato(req.body);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'crear', entidad: 'contrato', entidadId: creado.id, detalle: `Registró contrato ${creado.numero || 'sin número'}`, despues: creado, ip: req.ip || null });
  data(res, creado, 201);
});
exports.listarAsistencias = asyncRoute(async (req, res) => data(res, await service.listarAsistencias(req.query)));
exports.registrarAsistencia = asyncRoute(async (req, res) => {
  const registro = await service.registrarAsistencia(req.body, req.usuario.id);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'registrar', entidad: 'asistencia', entidadId: registro.id, detalle: 'Registró o actualizó asistencia', despues: registro, ip: req.ip || null });
  data(res, registro, 201);
});
exports.listarVacaciones = asyncRoute(async (req, res) => data(res, await service.listarVacaciones(req.query)));
exports.solicitarVacacion = asyncRoute(async (req, res) => {
  const creada = await service.solicitarVacacion(req.body);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'crear', entidad: 'solicitud_vacacion', entidadId: creada.id, detalle: 'Registró solicitud de vacaciones', despues: creada, ip: req.ip || null });
  data(res, creada, 201);
});
exports.resolverVacacion = asyncRoute(async (req, res) => {
  const resuelta = await service.resolverVacacion(req.params.id, req.body);
  await registrarAuditoria({ usuarioId: req.usuario.id, accion: 'resolver', entidad: 'solicitud_vacacion', entidadId: resuelta.id, detalle: `Solicitud ${resuelta.estado}`, despues: resuelta, ip: req.ip || null });
  data(res, resuelta);
});
