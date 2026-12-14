const { Router } = require('express');
const { permiso } = require('./fichaje.acceso');
const { authJwt } = require('../../middleware/auth-jwt');
const ApiError = require('../../utils/api-error');
const { notificar } = require('./fichaje.socket');
const { prepararOrden, limitarFicha } = require('./fichaje.clinico');

// Operaciones concretas reutilizadas por cada pantalla de Fichaje.
const catalogos = { especialidades: /^\/$/, establecimientos: /^\/$/ };
const permisos = {
  turnos: {
    GET: { ...catalogos, medicos: /^\/$/, consultorios: /^\/$/, reservas: /^\/$/,
      planificaciones: /^\/disponibilidad$/, personas: /^\/(?:sugerencias-reserva|verificar-derechos|\d+(?:\/beneficiarios)?)?$/ },
    POST: { reservas: /^\/$/ },
    PATCH: { reservas: /^\/\d+\/(?:estado|reprogramar)$/ },
  },
  'signos-vitales': { GET: { personas: /^\/\d+$/, consultorios: /^\/$/, especialidades: /^\/$/ } },
  consultorios: {
    GET: { ...catalogos, medicos: /^\/$/, consultorios: /^\/$/, reservas: /^\/$/, diagnosticos: /^\/$/,
      personas: /^\/\d+$/, 'notas-consulta': /^\/$/, fichas: /^\/\w+$/, medicamentos: /^\/$/,
      prescripciones: /^\/$/, interconsultas: /^\/$/, laboratorio: /^\/(?:solicitudes|catalogo)$/,
      vacunacion: /^\/(?:catalogo|aplicaciones)$/, odontologia: /^\/consultas$/ },
    POST: { fichas: /^\/\w+$/, prescripciones: /^\/$/, interconsultas: /^\/$/, laboratorio: /^\/solicitudes$/,
      odontologia: /^\/consultas$/ },
  },
  'gestion-consultorios': {
    GET: { ...catalogos, consultorios: /^\/$/ }, POST: { consultorios: /^\/$/ }, PUT: { consultorios: /^\/\d+$/ },
  },
  profesionales: {
    GET: { ...catalogos, medicos: /^\/$/, usuarios: /^\/$/ },
    POST: { medicos: /^\/$/ }, PUT: { medicos: /^\/\d+$/ },
  },
  horarios: {
    GET: { ...catalogos, consultorios: /^\/$/, medicos: /^\/$/, planificaciones: /^\/(?:disponibilidad)?$/, ausencias: /^\/$/ },
    POST: { planificaciones: /^\/$/, ausencias: /^\/$/ }, PUT: { planificaciones: /^\/\d+$/, ausencias: /^\/\d+$/ },
    PATCH: { planificaciones: /^\/\d+\/estado$/ }, DELETE: { ausencias: /^\/\d+$/ },
  },
};

function rutasInstitucionales(recursos) {
  const router = Router();
  for (const [seccion, metodos] of Object.entries(permisos)) {
    const seccionRouter = Router();
    const nombres = new Set(Object.values(metodos).flatMap(reglas => Object.keys(reglas)));
    for (const recurso of nombres) {
      seccionRouter.use(`/${recurso}`, (req, res, next) => {
        const metodo = req.method === 'HEAD' ? 'GET' : req.method;
        if (!metodos[metodo]?.[recurso]?.test(req.path)) {
          return next(new ApiError(403, 'no_autorizado', 'Operación no disponible en esta sección de Fichaje.'));
        }
        req.fichajeSeccion = seccion;
        if (metodo !== 'GET') res.on('finish', () => {
          if (res.statusCode < 300) notificar(req.fichajeSedeId, 'turnos', 'signos-vitales', 'consultorios', 'horarios');
        });
        next();
      }, ...(seccion === 'consultorios' || seccion === 'signos-vitales' ? [limitarFicha(recurso)] : []),
      ...(['prescripciones', 'interconsultas', 'laboratorio'].includes(recurso) ? [prepararOrden] : []), recursos[recurso]);
    }
    router.use(`/institucional/${seccion}`, authJwt, permiso(seccion), seccionRouter);
  }
  return router;
}

module.exports = rutasInstitucionales;
