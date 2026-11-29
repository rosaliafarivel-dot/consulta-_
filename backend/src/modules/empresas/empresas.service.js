const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { requiereRepresentanteLegal, normalizarEstadoEmpresa, correoValido, TIPOS_EMPRESA } = require('../../utils/empresa');
const actividadesEconomicas = require('../../../config/actividades-economicas.json');

const clavesActividad = new Map(Object.entries({
  AGROPECUARIO: '000', MINERIA: '100', INDUSTRIA: '200', MANUFACTURA: '300',
  CONSTRUCCION: '400', ELECTRICIDAD: '500', COMERCIO: '600', SEGUROS: '700',
  TRANSPORTE: '800', SERVICIOS: '900',
}));
const clavesRegionales = new Set(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '21']);
for (const { codigo } of actividadesEconomicas) {
  clavesActividad.set(codigo, codigo.padStart(3, '0'));
}

async function listar() {
  const registros = await prisma.empresa.findMany({ orderBy: { id: 'asc' } });
  return registros.map(mapEmpresa);
}

function prefijoPatronal(sector, regional) {
  const actividad = clavesActividad.get(sector);
  if (!actividad || !clavesRegionales.has(regional)) {
    throw new ApiError(400, 'datos_invalidos', 'Seleccione una actividad y una regional del catálogo patronal');
  }
  return `${actividad}-${regional}`;
}

async function previsualizarPatronal(sector, regional) {
  const prefijo = prefijoPatronal(sector, regional);
  const contador = await prisma.correlativoPatronal.findUnique({ where: { prefijo } });
  const siguiente = (contador?.ultimo ?? 0) + 1;
  if (siguiente > 9999) {
    throw new ApiError(409, 'correlativo_patronal_agotado', 'Ya no quedan números patronales para esta actividad y regional');
  }
  return `${prefijo}-${String(siguiente).padStart(4, '0')}`;
}

async function crear(datos) {
  const data = datosDesdeEntrada(datos);
  data.regionalPatronal = datos.mpr_regional_patronal;
  data.numeroPatronal = `${prefijoPatronal(data.sector, data.regionalPatronal)}-`;
  const creada = await prisma.empresa.create({ data });
  return mapEmpresa(creada);
}

async function actualizar(id, datos) {
  const existente = await prisma.empresa.findUnique({ where: { id: Number(id) } });
  if (!existente) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  const actualizada = await prisma.empresa.update({
    where: { id: Number(id) },
    data: datosDesdeEntrada(datos, true, existente),
  });
  return mapEmpresa(actualizada);
}

/** Texto de un campo opcional: en blanco significa "sin dato", o sea NULL, no ''. */
function textoOpcional(valor) {
  const t = String(valor ?? '').trim();
  return t === '' ? null : t;
}

const soloDigitos = /^[0-9]+$/;
const codigoRegistro = /^[\p{L}0-9./-]+$/u;

function textoValidado(valor, anterior, patron, mensaje, opcional = false) {
  if (valor === anterior) return undefined;
  if (typeof valor === 'string' || (opcional && valor === null)) {
    const texto = textoOpcional(valor);
    if (texto === null ? opcional : patron.test(texto)) return texto;
  }
  throw new ApiError(400, 'datos_invalidos', mensaje);
}

/** Fecha de un campo opcional; en blanco es NULL. Rechaza lo que no sea una fecha. */
function fechaOpcional(valor, campo) {
  if (valor === null || valor === undefined || String(valor).trim() === '') return null;
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) {
    throw new ApiError(400, 'datos_invalidos', `${campo} no es una fecha válida`);
  }
  return fecha;
}

/**
 * @param d         cuerpo de la petición (nombres con prefijo mpr_)
 * @param parcial   true en una actualización: sólo se tocan los campos enviados
 * @param existente fila actual, para resolver reglas que dependen de campos que
 *                  esta petición quizá no manda (el tipo de empleador)
 */
function datosDesdeEntrada(d, parcial = false, existente = null) {
  const data = {};
  const set = (campo, valor) => { if (!parcial || valor !== undefined) data[campo] = valor; };
  if (d.mpr_razon_social !== undefined) {
    set('razonSocial', textoValidado(d.mpr_razon_social, existente?.razonSocial, /^[\p{L} ]+$/u,
      'La razón social solo puede contener letras y espacios'));
  }
  if (d.mpr_nit !== undefined) {
    set('nit', textoValidado(d.mpr_nit, existente?.nit, soloDigitos, 'El NIT solo puede contener números'));
  }
  if (d.mpr_tipo_empleador !== undefined) {
    // Las empresas importadas pueden conservar su clasificación histórica
    // al corregir otros datos, pero las altas/cambios usan el catálogo vigente.
    const tipo = d.mpr_tipo_empleador;
    if (!(parcial && tipo === existente?.tipoEmpleador) && !TIPOS_EMPRESA.includes(tipo)) {
      throw new ApiError(400, 'datos_invalidos', 'Seleccione un tipo de empresa válido: privada, pública, microempresa, pasivo o voluntario');
    }
    set('tipoEmpleador', tipo);
  }
  if (d.mpr_celular_oficial !== undefined) {
    const cel = textoValidado(d.mpr_celular_oficial, existente?.celularOficial,
      /^[0-9]{8}$/, 'El celular oficial debe contener ocho dígitos', !existente?.celularOficial);
    set('celularOficial', cel);
    if (d.mpr_celular_notificaciones === undefined && cel !== undefined) set('celularNotificaciones', cel);
  }
  if (d.mpr_correo_oficial !== undefined) {
    const correo = textoOpcional(d.mpr_correo_oficial);
    if ((correo || existente?.correoOficial) && !correoValido(correo)) {
      throw new ApiError(400, 'datos_invalidos', 'Ingrese un correo electrónico oficial válido');
    }
    set('correoOficial', correo);
    if (d.mpr_correo_notificaciones === undefined) set('correoNotificaciones', correo);
  }
  if (d.mpr_celular_notificaciones !== undefined) {
    set('celularNotificaciones', textoOpcional(d.mpr_celular_notificaciones));
  }
  if (d.mpr_correo_notificaciones !== undefined) {
    const correoNotif = textoOpcional(d.mpr_correo_notificaciones);
    if (correoNotif !== null && !correoValido(correoNotif)) {
      throw new ApiError(400, 'datos_invalidos', 'Ingrese un correo de notificaciones válido');
    }
    set('correoNotificaciones', correoNotif);
  }
  if (d.mpr_empleado_contacto !== undefined) {
    set('empleadoContacto', textoOpcional(d.mpr_empleado_contacto)?.toUpperCase() ?? null);
  }
  if (d.mpr_direccion !== undefined) set('direccion', d.mpr_direccion);
  if (d.mpr_telefono !== undefined) {
    set('telefono', textoValidado(d.mpr_telefono, existente?.telefono, soloDigitos, 'El teléfono solo puede contener números'));
  }
  if (d.mpr_sector !== undefined) set('sector', d.mpr_sector);
  if (d.mpr_estado !== undefined) {
    const estado = normalizarEstadoEmpresa(d.mpr_estado);
    if (!estado) {
      throw new ApiError(400, 'estado_invalido', 'El estado debe ser alta, baja o baja temporal');
    }
    set('estado', estado);
  }
  if (d.mpr_fecha_afiliacion !== undefined) set('fechaAfiliacion', new Date(d.mpr_fecha_afiliacion));
  if (d.mpr_nro_resolucion_asuss !== undefined) {
    set('nroResolucionAsuss', textoValidado(d.mpr_nro_resolucion_asuss, existente?.nroResolucionAsuss, codigoRegistro,
      'La resolución ASUSS solo admite letras, números, guion, barra y punto', true));
  }
  if (d.mpr_fecha_constitucion !== undefined) {
    set('fechaConstitucion', fechaOpcional(d.mpr_fecha_constitucion, 'La fecha de constitución'));
  }
  if (d.mpr_seprec !== undefined) {
    set('seprec', textoValidado(d.mpr_seprec, existente?.seprec, codigoRegistro,
      'La matrícula SEPREC solo admite letras, números, guion, barra y punto', true));
  }
  if (d.mpr_fecha_emision_licencia !== undefined) {
    set('fechaEmisionLicencia', fechaOpcional(d.mpr_fecha_emision_licencia, 'La fecha de emisión de la licencia de funcionamiento'));
  }

  // El representante legal depende del tipo de empleador, que puede venir en
  // esta petición o estar sólo en la fila guardada.
  const tipoEfectivo = data.tipoEmpleador ?? existente?.tipoEmpleador;
  if (!requiereRepresentanteLegal(tipoEfectivo)) {
    // Un independiente no tiene representante: si el cliente mandó uno igual,
    // se descarta, y si el tipo cambió a independiente se limpia el anterior.
    data.representanteLegal = null;
    data.telefonoRepresentante = null;
    data.correoRepresentante = null;
  } else {
    if (d.mpr_representante_legal !== undefined) {
      const representante = textoOpcional(d.mpr_representante_legal);
      // No se exige al editar (el padrón viejo no lo tiene), pero sí se impide
      // borrarlo: mandarlo vacío es distinto de no mandarlo.
      const empleado = data.empleadoContacto === undefined ? existente?.empleadoContacto : data.empleadoContacto;
      if (representante === null && parcial && !empleado) {
        throw new ApiError(400, 'datos_invalidos', 'El representante legal no puede quedar vacío para este tipo de empleador');
      }
      set('representanteLegal', representante?.toUpperCase() ?? null);
    }
    // Contacto del representante: opcional, y el correo se valida si viene.
    if (d.mpr_telefono_representante !== undefined) {
      set('telefonoRepresentante', textoValidado(d.mpr_telefono_representante, existente?.telefonoRepresentante,
        soloDigitos, 'El teléfono del representante solo puede contener números', true));
    }
    if (d.mpr_correo_representante !== undefined) {
      const valor = d.mpr_correo_representante;
      const correo = typeof valor === 'string' ? textoOpcional(valor) : valor;
      if (correo !== null && !correoValido(correo)) {
        throw new ApiError(400, 'datos_invalidos', 'Escribe un correo válido para el representante, como nombre@empresa.com');
      }
      set('correoRepresentante', correo);
    }
  }

  if (parcial && existente?.empleadoContacto && data.empleadoContacto === null &&
      !(data.representanteLegal === undefined ? existente.representanteLegal : data.representanteLegal)) {
    throw new ApiError(400, 'datos_invalidos', 'Indique un representante legal o un empleado de contacto');
  }

  if (!parcial) {
    data.estado = data.estado ?? 'alta';
    data.fechaAfiliacion = data.fechaAfiliacion ?? new Date();
  }
  return data;
}

function mapEmpresa(e) {
  return {
    mpr_id: e.id,
    mpr_razon_social: e.razonSocial,
    mpr_nit: e.nit,
    mpr_numero_patronal: e.numeroPatronal ?? null,
    mpr_celular_oficial: e.celularOficial ?? null,
    mpr_correo_oficial: e.correoOficial ?? null,
    mpr_empleado_contacto: e.empleadoContacto ?? null,
    mpr_regional_patronal: e.regionalPatronal ?? null,
    mpr_tipo_empleador: e.tipoEmpleador,
    mpr_direccion: e.direccion,
    mpr_telefono: e.telefono,
    mpr_sector: e.sector,
    mpr_estado: e.estado,
    mpr_fecha_afiliacion: e.fechaAfiliacion.toISOString().slice(0, 10),
    mpr_nro_resolucion_asuss: e.nroResolucionAsuss ?? null,
    mpr_fecha_emision_licencia: e.fechaEmisionLicencia
      ? e.fechaEmisionLicencia.toISOString().slice(0, 10)
      : null,
    mpr_representante_legal: e.representanteLegal ?? null,
    mpr_telefono_representante: e.telefonoRepresentante ?? null,
    mpr_correo_representante: e.correoRepresentante ?? null,
    mpr_fecha_constitucion: e.fechaConstitucion
      ? e.fechaConstitucion.toISOString().slice(0, 10)
      : null,
    mpr_seprec: e.seprec ?? null,
    mpr_correo_notificaciones: e.correoNotificaciones ?? e.correoOficial ?? null,
    mpr_celular_notificaciones: e.celularNotificaciones ?? e.celularOficial ?? null,
  };
}

module.exports = { listar, crear, actualizar, mapEmpresa, actividadesEconomicas, previsualizarPatronal };
