const asyncHandler = require('../../middleware/async-handler');
const service = require('./enfermeria.service');

const wrap = (fn) => asyncHandler(async (req, res) => {
  const data = await fn(req);
  res.status(req.method === 'POST' ? 201 : 200).json({ data });
});
const quien = (req) => Number(req.usuario.id);
const pacientes = wrap((req) => service.pacientes(req.query.q));
const signosVitales = wrap((req) => service.signosVitales(req.query.personaId));
const alertasClinicas = wrap((req) => service.alertasClinicas(req.query.personaId));
const crearSignosVitales = wrap((req) => service.crearSignosVitales(req.body, quien(req)));
const prescripciones = wrap((req) => service.prescripciones(req.query.personaId));
const listarNotas = wrap((req) => service.listarNotas(req.query.personaId));
const crearNota = wrap((req) => service.crearNota(req.body, quien(req)));
const listarPlanes = wrap((req) => service.listarPlanes(req.query.personaId));
const crearPlan = wrap((req) => service.crearPlan(req.body));
const actualizarPlan = wrap((req) => service.actualizarPlan(req.params.id, req.body));
const listarBalances = wrap((req) => service.listarBalances(req.query.personaId));
const crearBalance = wrap((req) => service.crearBalance(req.body, quien(req)));
const listarValoraciones = wrap((req) => service.listarValoraciones(req.query.personaId));
const crearValoracion = wrap((req) => service.crearValoracion(req.body, quien(req)));
const listarAdministraciones = wrap((req) => service.listarAdministraciones(req.query.personaId));
const crearAdministracion = wrap((req) => service.crearAdministracion(req.body, quien(req)));
const actualizarAdministracion = wrap((req) => service.actualizarAdministracion(req.params.id, req.body, quien(req)));
const listarTurnos = wrap((req) => service.listarTurnos(req.query.desde, req.query.hasta));
const crearTurno = wrap((req) => service.crearTurno(req.body));
const actualizarTurno = wrap((req) => service.actualizarTurno(req.params.id, req.body));
module.exports = { pacientes, signosVitales, alertasClinicas, crearSignosVitales, prescripciones, listarNotas, crearNota, listarPlanes, crearPlan, actualizarPlan, listarBalances, crearBalance, listarValoraciones, crearValoracion, listarAdministraciones, crearAdministracion, actualizarAdministracion, listarTurnos, crearTurno, actualizarTurno };
