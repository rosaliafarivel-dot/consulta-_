const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const env = require('./config/env');
const { errorHandler, notFoundHandler } = require('./middleware/error-handler');
const { auditoria } = require('./middleware/auditoria');
const { contextoSolicitud } = require('./middleware/contexto-solicitud');
const { restringirEnfermeriaExclusiva } = require('./middleware/enfermeria-exclusiva');

const authRoutes = require('./modules/auth/auth.routes');
const modulosRoutes = require('./modules/modulos/modulos.routes');
const permisosRoutes = require('./modules/permisos/permisos.routes');
const establecimientosRoutes = require('./modules/establecimientos/establecimientos.routes');
const especialidadesRoutes = require('./modules/especialidades/especialidades.routes');
const consultoriosRoutes = require('./modules/consultorios/consultorios.routes');
const medicosRoutes = require('./modules/medicos/medicos.routes');
const enfermerasRoutes = require('./modules/enfermeras/enfermeras.routes');
const diagnosticosRoutes = require('./modules/diagnosticos/diagnosticos.routes');
const medicamentosRoutes = require('./modules/medicamentos/medicamentos.routes');
const almacenesRoutes = require('./modules/almacenes/almacenes.routes');
const almacenMedicamentosRoutes = require('./modules/almacen-medicamentos/almacen-medicamentos.routes');
const empresasRoutes = require('./modules/empresas/empresas.routes');
const planillasRoutes = require('./modules/planillas/planillas.routes');
const cotizacionesRoutes = require('./modules/cotizaciones/cotizaciones.routes');
const bajasRoutes = require('./modules/bajas/bajas.routes');
const carnetsRoutes = require('./modules/carnets/carnets.routes');
const personasRoutes = require('./modules/personas/personas.routes');
const afiliacionesRoutes = require('./modules/afiliaciones/afiliaciones.routes');
const relacionesFamiliaresRoutes = require('./modules/relaciones-familiares/relaciones-familiares.routes');
const validacionIdentidadRoutes = require('./modules/validacion-identidad/validacion-identidad.routes');
const padronRoutes = require('./modules/padron/padron.routes');
const padronLegadoRoutes = require('./modules/padron-legado/padron-legado.routes');
const fichasRoutes = require('./modules/fichas-especialidad/fichas.routes');
const reservasRoutes = require('./modules/reservas/reservas.routes');
const planificacionesRoutes = require('./modules/planificaciones/planificaciones.routes');
const ausenciasRoutes = require('./modules/ausencias/ausencias.routes');
const interconsultasRoutes = require('./modules/interconsultas/interconsultas.routes');
const prescripcionesRoutes = require('./modules/prescripciones/prescripciones.routes');
const inventariosRoutes = require('./modules/inventarios/inventarios.routes');
const reaccionesAdversasRoutes = require('./modules/reacciones-adversas/reacciones-adversas.routes');
const ingresosAlmacenRoutes = require('./modules/almacenes/ingresos.routes');
const remisionesAlmacenRoutes = require('./modules/almacenes/remisiones.routes');
const stockAlmacenRoutes = require('./modules/almacenes/stock.routes');
const transferenciasAlmacenRoutes = require('./modules/almacenes/transferencias.routes');
const proveedoresAlmacenRoutes = require('./modules/almacenes/proveedores.routes');
const internacionRoutes = require('./modules/internacion/internacion.routes');
const emergenciasRoutes = require('./modules/emergencias/emergencias.routes');
const quirurgicoRoutes = require('./modules/quirurgico/quirurgico.routes');
const laboratorioRoutes = require('./modules/laboratorio/laboratorio.routes');
const imagenologiaRoutes = require('./modules/imagenologia/imagenologia.routes');
const utiRoutes = require('./modules/uti/uti.routes');
const historiaClinicaRoutes = require('./modules/historia-clinica/historia-clinica.routes');
const notasConsultaRoutes = require('./modules/notas-consulta/notas-consulta.routes');
const asussRoutes = require('./modules/asuss/asuss.routes');
const productividadRoutes = require('./modules/productividad/productividad.routes');
const usuariosRoutes = require('./modules/usuarios/usuarios.routes');
const rolesRoutes = require('./modules/roles/roles.routes');
const iaRoutes = require('./modules/ia/ia.routes');
const archivosRoutes = require('./modules/archivos/archivos.routes');
const fhirRoutes = require('./modules/fhir/fhir.routes');
const dicomRoutes = require('./modules/dicom/dicom.routes');
const ambulanciasRoutes = require('./modules/ambulancias/ambulancias.routes');
const serviciosAmbulanciaRoutes = require('./modules/servicios-ambulancia/servicios-ambulancia.routes');
const trabajoSocialRoutes = require('./modules/trabajo-social/trabajo-social.routes');
const hl7Routes = require('./modules/hl7/hl7.routes');
const farmaciaRoutes = require('./modules/farmacia/farmacia.routes');
const vacunacionRoutes = require('./modules/vacunacion/vacunacion.routes');
const odontologiaRoutes = require('./modules/odontologia/odontologia.routes');
const bancoSangreRoutes = require('./modules/banco-sangre/banco-sangre.routes');
const epidemiologiaRoutes = require('./modules/epidemiologia/epidemiologia.routes');
const consentimientosProcedimientoRoutes = require('./modules/consentimientos-procedimiento/consentimientos-procedimiento.routes');
const enfermeriaRoutes = require('./modules/enfermeria/enfermeria.routes');
const bajasAlmacenRoutes = require('./modules/almacenes/bajas.routes');
const inventarioFisicoRoutes = require('./modules/almacenes/inventario-fisico.routes');
const bitacoraAlmacenRoutes = require('./modules/almacenes/bitacora.routes');
const inventarioInstitucionalRoutes = require('./modules/inventario-institucional/inventario-institucional.routes');
const farmadocRoutes = require('./modules/farmadoc/farmadoc.routes');
const activosRoutes = require('./modules/activos/activos.routes');
const cafeteriaRoutes = require('./modules/cafeteria/cafeteria.routes');
const vehiculosRoutes = require('./modules/vehiculos/vehiculos.routes');
const conductoresRoutes = require('./modules/conductores/conductores.routes');
const asignacionesVehiculoRoutes = require('./modules/asignaciones-vehiculo/asignaciones-vehiculo.routes');
const salidasVehiculoRoutes = require('./modules/salidas-vehiculo/salidas-vehiculo.routes');
const talleresVehiculoRoutes = require('./modules/talleres-vehiculo/talleres-vehiculo.routes');
const repuestosVehiculoRoutes = require('./modules/repuestos-vehiculo/repuestos-vehiculo.routes');
const mantenimientosVehiculoRoutes = require('./modules/mantenimientos-vehiculo/mantenimientos-vehiculo.routes');
const rrhhRoutes = require('./modules/rrhh/rrhh.routes');
const incapacidadesRoutes = require('./modules/incapacidades/incapacidades.routes');
const apiTokensRoutes = require('./modules/api-tokens/api-tokens.routes');
const interopRoutes = require('./modules/interop/interop.routes');
const formulariosRoutes = require('./modules/formularios/formularios.routes');
const lotesRoutes = require('./modules/lotes/lotes.routes');

const app = express();

app.use(helmet());
app.use(cors({ origin: env.corsOrigin, exposedHeaders: ['X-Documento-UUID', 'Content-Disposition', 'X-Documento-Historico'] }));
// Portal del Empleador: declaraciones en línea con adjuntos en base64 (límite ampliado solo en estas rutas).
app.post(/^\/api\/portal-empleador\/(?:empresas\/\d+\/)?(?:declarar-en-linea|liquidacion\/previsualizar)\/?$/, express.json({ limit: '16mb' }));
const jsonGeneral = express.json();
app.use((req, res, next) => {
  if (req.method === 'POST' && /^\/api\/empresas\/[^/]+\/planilla-afiliacion\/?$/i.test(req.path)) return next();
  return jsonGeneral(req, res, next);
});
app.use(morgan('dev'));

app.use(/^\/api\/(?:cotizaciones|portal-empleador|empresas\/\d+\/cotizaciones)(?:\/|$)/,
  require('./modules/trazabilidad-documental/control-emision').controlarEmision);

app.get('/api/health', (req, res) => res.json({ data: { ok: true } }));
const documentos = require('./modules/trazabilidad-documental/documentos.routes');
app.use('/api/verificar/documento', documentos.publica);

app.use(contextoSolicitud);
app.use(auditoria);
app.use(restringirEnfermeriaExclusiva);

app.use('/api/auth', authRoutes);
app.use('/api/fichaje', require('./modules/fichaje/fichaje.routes'));
app.use('/api/fichaje', require('./modules/fichaje/fichaje.institucional')({
  personas: personasRoutes, medicos: medicosRoutes, usuarios: usuariosRoutes,
  especialidades: especialidadesRoutes, establecimientos: establecimientosRoutes, consultorios: consultoriosRoutes,
  reservas: reservasRoutes, planificaciones: planificacionesRoutes, ausencias: ausenciasRoutes,
  diagnosticos: diagnosticosRoutes, medicamentos: medicamentosRoutes, 'notas-consulta': notasConsultaRoutes,
  fichas: fichasRoutes, prescripciones: prescripcionesRoutes, laboratorio: laboratorioRoutes,
  interconsultas: interconsultasRoutes, vacunacion: vacunacionRoutes, odontologia: odontologiaRoutes,
}));
app.use('/api/modulos', modulosRoutes);
app.use('/api/permisos', permisosRoutes);
app.use('/api/establecimientos', establecimientosRoutes);
app.use('/api/especialidades', especialidadesRoutes);
app.use('/api/consultorios', consultoriosRoutes);
app.use('/api/medicos', medicosRoutes);
app.use('/api/enfermeras', enfermerasRoutes);
app.use('/api/diagnosticos', diagnosticosRoutes);
app.use('/api/medicamentos', medicamentosRoutes);
app.use('/api/almacenes', almacenesRoutes);
app.use('/api/almacen-medicamentos', almacenMedicamentosRoutes);
// Las planillas de una empresa cuelgan de ella; el router anidado va primero
// para que /api/empresas/:empresaId/planillas no lo capture el de empresas.
app.use('/api/empresas/:empresaId/cotizaciones', cotizacionesRoutes.porEmpresa);
app.use('/api/empresas/:empresaId/planillas', planillasRoutes.porEmpresa);
app.use('/api/empresas', empresasRoutes);
app.use('/api/cotizaciones', cotizacionesRoutes.general);
app.use('/api/cotizaciones/trazabilidad-documental', documentos.interna);
app.use('/api/portal-empleador/trazabilidad-documental', documentos.portal);
app.use('/api/portal-empleador', cotizacionesRoutes.portalEmpleador);
app.use('/api/planillas', planillasRoutes.porId);
app.use('/api/personas', personasRoutes);
app.use('/api/afiliaciones', afiliacionesRoutes);
app.use('/api/bajas', bajasRoutes);
app.use('/api/carnets', carnetsRoutes);
app.use('/api/relaciones-familiares', relacionesFamiliaresRoutes);
app.use('/api/validacion-identidad', validacionIdentidadRoutes);
app.use('/api/padron', padronRoutes);
app.use('/api/padron-legado', padronLegadoRoutes);
app.use('/api/fichas', fichasRoutes);
app.use('/api/reservas', reservasRoutes);
app.use('/api/planificaciones', planificacionesRoutes);
app.use('/api/ausencias', ausenciasRoutes);
app.use('/api/interconsultas', interconsultasRoutes);
app.use('/api/prescripciones', prescripcionesRoutes);
app.use('/api/inventarios', inventariosRoutes);
app.use('/api/reacciones-adversas', reaccionesAdversasRoutes);
app.use('/api/almacenes/ingresos', ingresosAlmacenRoutes);
app.use('/api/almacenes/remisiones', remisionesAlmacenRoutes);
app.use('/api/almacenes/stock', stockAlmacenRoutes);
app.use('/api/almacenes/transferencias', transferenciasAlmacenRoutes);
app.use('/api/almacenes/proveedores', proveedoresAlmacenRoutes);
app.use('/api/internacion', internacionRoutes);
app.use('/api/emergencias', emergenciasRoutes);
app.use('/api/quirurgico', quirurgicoRoutes);
app.use('/api/laboratorio', laboratorioRoutes);
app.use('/api/imagenologia', imagenologiaRoutes);
app.use('/api/uti', utiRoutes);
app.use('/api/historia-clinica', historiaClinicaRoutes);
app.use('/api/notas-consulta', notasConsultaRoutes);
app.use('/api/asuss', asussRoutes);
app.use('/api/productividad', productividadRoutes);
app.use('/api/usuarios', usuariosRoutes);
app.use('/api/roles', rolesRoutes);
app.use('/api/ia', iaRoutes);
app.use('/api/archivos', archivosRoutes);
app.use('/api/ambulancias', ambulanciasRoutes);
app.use('/api/servicios-ambulancia', serviciosAmbulanciaRoutes);
app.use('/api/trabajo-social', trabajoSocialRoutes);
app.use('/api/hl7', hl7Routes);
app.use('/api/farmacia', farmaciaRoutes);
app.use('/api/vacunacion', vacunacionRoutes);
app.use('/api/odontologia', odontologiaRoutes);
app.use('/api/banco-sangre', bancoSangreRoutes);
app.use('/api/epidemiologia', epidemiologiaRoutes);
app.use('/api/consentimientos-procedimiento', consentimientosProcedimientoRoutes);
app.use('/api/enfermeria', enfermeriaRoutes);
app.use('/api/almacenes/bajas', bajasAlmacenRoutes);
app.use('/api/almacenes/inventarios', inventarioFisicoRoutes);
app.use('/api/almacenes/bitacora', bitacoraAlmacenRoutes);
app.use('/api/inventario-institucional', inventarioInstitucionalRoutes);
app.use('/api/farmadoc', farmadocRoutes);
app.use('/api/activos', activosRoutes);
app.use('/api/cafeteria', cafeteriaRoutes);
app.use('/api/vehiculos/mantenimientos', mantenimientosVehiculoRoutes);
app.use('/api/vehiculos/repuestos', repuestosVehiculoRoutes);
app.use('/api/vehiculos/talleres', talleresVehiculoRoutes);
app.use('/api/vehiculos', vehiculosRoutes);
app.use('/api/conductores', conductoresRoutes);
app.use('/api/asignaciones-vehiculo', asignacionesVehiculoRoutes);
app.use('/api/salidas-vehiculo', salidasVehiculoRoutes);
app.use('/api/talleres-vehiculo', talleresVehiculoRoutes);
app.use('/api/repuestos-vehiculo', repuestosVehiculoRoutes);
app.use('/api/mantenimientos-vehiculo', mantenimientosVehiculoRoutes);
app.use('/api/rrhh', rrhhRoutes);
app.use('/api/incapacidades', incapacidadesRoutes);
app.use('/api/api-tokens', apiTokensRoutes);
app.use('/api/interop/v1', interopRoutes);
app.use('/interop/v1', interopRoutes);
app.use('/api/formularios', formulariosRoutes);
app.use('/api/lotes-desvinculacion', lotesRoutes);
app.use('/fhir', (req, res, next) => {
  res.type('application/fhir+json');
  next();
}, fhirRoutes);
app.use('/dicomweb', dicomRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
