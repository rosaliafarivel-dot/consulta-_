const { Prisma } = require('.prisma/integra-app-client');
const ApiError = require('../utils/api-error');
const { solicitudActual } = require('./contexto-solicitud');
const globales = require('../../config/catalogos-globales-sede.json').modelos;
const { sqlAutorizado } = require('./sql-sede');
const { esConsultaMatricula } = require('../utils/unicidad-matricula');
const { esSesionPrincipal } = require('../config/servidor-principal-local');
const { cargarSedesAfiliacion, filtroRegional, modelosRegionales } = require('./regional-afiliacion');

const modelos = new Map(Prisma.dmmf.datamodel.models.map(m => [m.name, m]));

function campoSede(modelo) {
  if (globales[modelo]) return null;
  return ['Persona', 'PadronLegado'].includes(modelo) ? 'establecimientoId' : 'sedeId';
}

function filtroSede(modelo, sedeId, visitados = new Set()) {
  const campo = campoSede(modelo);
  if (!campo) return null;
  // Un mismo custodio/área puede participar en activos de varias sedes. La
  // relación con un activo local da acceso a esa ficha, nunca a los demás bienes.
  if (modelo === 'ActivoCustodio') return { OR: [
    { asignaciones: { some: { activo: { is: { sedeId } } } } },
    { AND: [{ sedeId }, { asignaciones: { none: { activo: { is: { sedeId: { not: null } } } } } }] },
  ] };
  if (modelo === 'ActivoArea') return { OR: [
    { sedeId }, { custodios: { some: filtroSede('ActivoCustodio', sedeId) } },
  ] };
  const valorRegional = filtroRegional(sedeId);
  let propio = { [campo]: modelosRegionales.has(modelo) ? valorRegional : sedeId };
  // El respaldo de una incapacidad clínica sigue perteneciendo a su sede.
  if (modelo === 'DocumentoRespaldo' && typeof valorRegional === 'object') {
    propio = { OR: [{ [campo]: sedeId }, { [campo]: valorRegional, certificadoIncapacidadId: null }] };
  }
  // Adjunto polimórfico: únicamente los tipos de afiliación. El servicio de
  // archivos comprueba además el padre antes de listar, descargar o eliminar.
  if (modelo === 'ArchivoAdjunto' && typeof valorRegional === 'object') {
    propio = { OR: [{ [campo]: sedeId }, { [campo]: valorRegional, entidadTipo: {
      in: ['persona', 'afiliacion', 'relacion_familiar', 'documento_respaldo', 'baja', 'validacion_identidad'],
    } }] };
  }
  if (visitados.has(modelo)) return propio;
  const siguiente = new Set([...visitados, modelo]);
  const padres = (modelos.get(modelo)?.fields || []).filter(f =>
    f.kind === 'object' && f.isRequired && f.relationFromFields?.length && campoSede(f.type));
  return padres.length ? { AND: [propio, ...padres.map(f => ({ [f.name]: { is: filtroSede(f.type, sedeId, siguiente) } }))] } : propio;
}

function sedeDeSolicitud(req = solicitudActual()) {
  if (!req) return null; // Scripts administrativos: el alcance debe ser explícito en ellos.
  const sedeId = esSesionPrincipal(req) ? req.sedeOperacionId : (req.usuario?.establecimientoId ?? req.apiToken?.sedeId);
  if (!Number.isSafeInteger(sedeId) || sedeId < 1) {
    throw new ApiError(401, 'sesion_sin_sede', 'Inicie sesión nuevamente y seleccione un establecimiento');
  }
  return sedeId;
}

// Conservar los campos únicos en la raíz de WhereUniqueInput (Prisma 5).
function conFiltro(where = {}, filtro) {
  return { ...where, AND: [...(where.AND ? [].concat(where.AND) : []), filtro] };
}

// INCLUDE_PACIENTE se comparte entre solicitudes. No acumular filtros de sedes
// diferentes sobre ese objeto, ni alterar los datos enviados por el servicio.
function clonarConsulta(valor) {
  if (Array.isArray(valor)) return valor.map(clonarConsulta);
  if (valor && Object.getPrototypeOf(valor) === Object.prototype) {
    return Object.fromEntries(Object.entries(valor).map(([k, v]) => [k, clonarConsulta(v)]));
  }
  return valor;
}

function filtrarIncluidos(modelo, args, sedeId) {
  for (const seleccion of [args.include, args.select]) {
    if (!seleccion) continue;
    if (seleccion._count) {
      const conteos = seleccion._count === true ? { select: {} } : seleccion._count;
      for (const relacion of modelos.get(modelo)?.fields || []) {
        if (!relacion.isList || relacion.kind !== 'object') continue;
        if (seleccion._count !== true && !conteos.select?.[relacion.name]) continue;
        const filtro = filtroSede(relacion.type, sedeId);
        if (filtro) {
          const opciones = conteos.select?.[relacion.name];
          conteos.select ||= {};
          conteos.select[relacion.name] = { where: conFiltro(opciones?.where, filtro) };
        } else if (seleccion._count === true) conteos.select[relacion.name] = true;
      }
      seleccion._count = conteos;
    }
    for (const campo of modelos.get(modelo)?.fields || []) {
      if (campo.kind !== 'object' || !seleccion[campo.name]) continue;
      const filtro = filtroSede(campo.type, sedeId);
      let opciones = seleccion[campo.name];
      if ((campo.isList || !campo.isRequired) && filtro) {
        opciones = opciones === true ? {} : { ...opciones };
        opciones.where = conFiltro(opciones.where, filtro);
        seleccion[campo.name] = opciones;
      }
      if (opciones !== true) filtrarIncluidos(campo.type, opciones, sedeId);
    }
  }
}

function tieneIncluidosConSede(modelo, args) {
  for (const seleccion of [args?.include, args?.select]) {
    if (!seleccion) continue;
    for (const campo of modelos.get(modelo)?.fields || []) {
      if (campo.kind !== 'object') continue;
      const opciones = seleccion[campo.name];
      if ((opciones || seleccion._count) && filtroSede(campo.type, 1)) return true;
      if (opciones && opciones !== true && tieneIncluidosConSede(campo.type, opciones)) return true;
    }
  }
  return false;
}

function crearMiddlewareSede(prisma) {
  const verificar = async (modelo, where) => {
    const delegado = modelo[0].toLowerCase() + modelo.slice(1);
    if (!await prisma[delegado].findUnique({ where, select: { [campoSede(modelo)]: true } })) {
      throw new ApiError(404, 'registro_no_encontrado', 'El registro no existe en la sede de la sesión');
    }
  };

  async function validarDatos(modelo, data, sedeId) {
    if (!data) return;
    for (const relacion of modelos.get(modelo)?.fields || []) {
      if (relacion.kind !== 'object' || relacion.relationFromFields?.length !== 1 || !filtroSede(relacion.type, sedeId)) continue;
      const valor = data[relacion.relationFromFields[0]];
      if (valor !== undefined && valor !== null) {
        if (!Number.isSafeInteger(valor)) throw new ApiError(400, 'registro_invalido', 'Identificador de registro inválido');
        const creadas = solicitudActual()?.registrosCreadosEnSede?.get(relacion.type);
        if (!creadas?.has(valor)) await verificar(relacion.type, { [relacion.relationToFields[0]]: valor });
      }
    }
    for (const relacion of modelos.get(modelo)?.fields || []) {
      if (relacion.kind !== 'object' || !data[relacion.name]) continue;
      const cambios = data[relacion.name];
      if (!filtroSede(relacion.type, sedeId)) continue;
      if (cambios.connect) {
        for (const where of [].concat(cambios.connect)) await verificar(relacion.type, where);
      }
      // Las escrituras anidadas no pasan por el middleware de Prisma. Permitir
      // altas revisadas; las modificaciones deben usar el servicio del registro.
      if (Object.keys(cambios).some(k => !['connect', 'create', 'createMany'].includes(k))) {
        throw new ApiError(400, 'escritura_anidada_no_permitida', 'Modifique el registro vinculado desde su propio formulario');
      }
      for (const nueva of [].concat(cambios.create || cambios.createMany?.data || [])) {
        const campo = campoSede(relacion.type);
        if (campo) nueva[campo] = sedeId;
        await validarDatos(relacion.type, nueva, sedeId);
      }
    }
  }

  return async (params, next) => {
    if (!solicitudActual() || esConsultaMatricula(params)) return next(params);
    const urlSolicitud = String(solicitudActual().originalUrl || solicitudActual().url || solicitudActual().path || '').split('?')[0];
    if (/^\/api\/(?:portal-empleador|cotizaciones|empresas\/\d+\/cotizaciones)(?:\/|$)/.test(urlSolicitud)) {
      if (['EventoTrazabilidad', 'EventoAuditoria', 'AccesoApi'].includes(params.model) && params.action === 'create') {
        const reqActual = solicitudActual();
        const sedeEvento = Number.isSafeInteger(reqActual.sedeOperacionId) && reqActual.sedeOperacionId > 0
          ? reqActual.sedeOperacionId
          : (Number.isSafeInteger(reqActual.usuario?.establecimientoId) && reqActual.usuario.establecimientoId > 0
            ? reqActual.usuario.establecimientoId
            : null);
        params.args = clonarConsulta(params.args || {});
        params.args.data = { ...params.args.data, sedeId: sedeEvento };
      }
      return next(params);
    }
    // Login/logout del principal sin sucursal operativa son auditoría global.
    // No inventar una sede ni convertir esta excepción en permiso de escritura
    // para ningún modelo de negocio.
    if (esSesionPrincipal() && !solicitudActual().sedeOperacionId && params.action === 'create' &&
      ['EventoTrazabilidad', 'EventoAuditoria', 'AccesoApi'].includes(params.model)) {
      params.args = clonarConsulta(params.args || {});
      params.args.data = { ...params.args.data, sedeId: null };
      return next(params);
    }
    if (esSesionPrincipal() && !solicitudActual().sedeOperacionId && ['GET', 'HEAD', 'OPTIONS'].includes(solicitudActual().method)) {
      if (params.model && ['findUnique','findUniqueOrThrow','findFirst','findFirstOrThrow','findMany','count','aggregate','groupBy'].includes(params.action)) {
        return next(params);
      }
      if (params.model && ['EventoTrazabilidad','EventoAuditoria','AuditoriaAfiliacion','AccesoApi'].includes(params.model) && params.action === 'create') {
        params.args = clonarConsulta(params.args || {});
        params.args.data = { ...params.args.data, sedeId: null };
        return next(params);
      }
      if (params.model || params.action === 'executeRaw') {
        throw new ApiError(403, 'principal_solo_lectura', 'Servidor principal es una vista global de consulta. Ingrese en la sucursal correspondiente para modificar datos.');
      }
    }
    if (!params.model) {
      if (['queryRaw', 'executeRaw', 'runCommandRaw'].includes(params.action) && !sqlAutorizado()) {
        throw new ApiError(403, 'sql_sin_alcance', 'Esta operación requiere validar la sede antes de consultar datos');
      }
      return next(params);
    }
    const req = solicitudActual();
    // El token de API aún no se ha autenticado al buscar su prefijo. Este
    // indicador sólo lo establece el middleware servidor, nunca una cabecera.
    if (params.model === 'ApiToken' && req.autenticandoApiToken) return next(params);
    // El portal no opera en una sede. Solo consulta afiliaciones de su propio empleador.
    if (params.model === 'Afiliacion' && req.portal && ['findMany', 'findFirst'].includes(params.action)) {
      const id = req.portal.empresaId;
      if (!Number.isSafeInteger(id) || id < 1 || params.args?.where?.empleadorId !== id) {
        throw new ApiError(403, 'empresa_no_autorizada', 'Empleador no autorizado.');
      }
      return next(params);
    }
    if (['EventoTrazabilidad', 'EventoAuditoria', 'AccesoApi'].includes(params.model) &&
      params.action === 'create' && !req.usuario?.establecimientoId && !req.apiToken?.sedeId) {
      params.args = clonarConsulta(params.args || {});
      params.args.data = { ...params.args.data, sedeId: null };
      return next(params);
    }
    const filtro = filtroSede(params.model, 1);
    if (!filtro) {
      if (tieneIncluidosConSede(params.model, params.args)) {
        params.args = clonarConsulta(params.args || {});
        const sedeId = sedeDeSolicitud();
        await cargarSedesAfiliacion(prisma, sedeId);
        filtrarIncluidos(params.model, params.args, sedeId);
      }
      return next(params);
    }
    const sedeId = sedeDeSolicitud();
    await cargarSedesAfiliacion(prisma, sedeId);
    params.args = clonarConsulta(params.args || {});
    const accion = params.action;
    if (['findUnique', 'findUniqueOrThrow', 'findFirst', 'findFirstOrThrow', 'findMany', 'count', 'aggregate', 'groupBy',
      'update', 'updateMany', 'delete', 'deleteMany'].includes(accion)) {
      params.args.where = conFiltro(params.args.where, filtroSede(params.model, sedeId));
    }
    if (accion === 'upsert') {
      if (['Persona', 'PadronLegado'].includes(params.model)) {
        throw new ApiError(400, 'upsert_no_permitido', 'Use el alta o la edición del registro en la sede de la sesión');
      }
      params.args.where = conFiltro(params.args.where, filtroSede(params.model, sedeId));
      params.args.create[campoSede(params.model)] = sedeId;
      if (params.args.update?.[campoSede(params.model)] !== undefined) {
        throw new ApiError(403, 'sede_inmutable', 'La sede propietaria no se cambia desde este formulario');
      }
      await validarDatos(params.model, params.args.create, sedeId);
      await validarDatos(params.model, params.args.update, sedeId);
    }
    if (['create', 'createMany', 'update', 'updateMany'].includes(accion)) {
      for (const data of [].concat(params.args.data || [])) {
        const campo = campoSede(params.model);
        if (accion.startsWith('create')) {
          data[campo] = sedeId;
          if (modelos.get(params.model).fields.some(f => f.name === 'establecimientoId')) data.establecimientoId = sedeId;
        } else if (data[campo] !== undefined || data.establecimiento !== undefined ||
          (data.establecimientoId !== undefined && data.establecimientoId !== sedeId)) {
          throw new ApiError(403, 'sede_inmutable', 'La sede propietaria no se cambia desde este formulario');
        }
        await validarDatos(params.model, data, sedeId);
      }
    }
    filtrarIncluidos(params.model, params.args, sedeId);
    const resultado = await next(params);
    if (accion === 'create' && resultado?.id) {
      const req = solicitudActual();
      req.registrosCreadosEnSede ||= new Map();
      if (!req.registrosCreadosEnSede.has(params.model)) req.registrosCreadosEnSede.set(params.model, new Set());
      req.registrosCreadosEnSede.get(params.model).add(resultado.id);
    }
    return resultado;
  };
}

module.exports = { crearMiddlewareSede, filtroSede, conFiltro, sedeDeSolicitud, campoSede };
