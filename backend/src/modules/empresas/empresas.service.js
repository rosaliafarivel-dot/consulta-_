const { randomUUID } = require('node:crypto');
const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { cargarSedesAfiliacion, filtroRegional } = require('../../middleware/regional-afiliacion');
const { requiereRepresentanteLegal, normalizarEstadoEmpresa, correoValido, TIPOS_EMPRESA } = require('../../utils/empresa');
const actividadesEconomicas = require('../../../config/actividades-economicas.json');
const actividadesCaeb = require('../../../config/actividades-caeb-2022.json');
const codigosCaeb = new Set(actividadesCaeb.map(actividad => actividad.codigo));
const includeCaeb = { clasificacionCaeb: { select: { codigo: true } } };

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
  const registros = await prisma.empresa.findMany({ orderBy: { id: 'asc' }, include: includeCaeb });
  // Los registros antiguos sin ninguna identificación patronal quedan fuera
  // del padrón operativo. Se conservan para proteger sus afiliaciones y su
  // historial documental.
  return registros
    .filter(empresa => [empresa.numeroPatronal, empresa.nit, empresa.seprec]
      .some(valor => String(valor ?? '').trim().length > 0))
    .map(mapEmpresa);
}

async function afiliadosParaPlanilla(id, req) {
  const empresaId = Number(id);
  if (!Number.isInteger(empresaId) || empresaId < 1 || empresaId > 2147483647) {
    throw new ApiError(400, 'empresa_invalida', 'Identificador de empresa inválido');
  }
  if (!await prisma.empresa.findUnique({ where: { id: empresaId }, select: { id: true } })) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  const sedeId = req?.sedeOperacionId ?? (req?.usuario?.establecimientoId > 0 ? req.usuario.establecimientoId : null);
  if (sedeId) await cargarSedesAfiliacion(prisma, sedeId, req);
  const alcance = sedeId ? { sedeId: filtroRegional(sedeId, req) } : {};
  const afiliados = await prisma.persona.findMany({
    where: { afiliaciones: { some: { empleadorId: empresaId, fechaFin: null, estado: 'ACTIVA', ...alcance } } },
    select: { id: true, tipoDocumento: true, nombres: true, primerApellido: true, segundoApellido: true,
      numeroDocumento: true, complemento: true, lugarExpedicion: true, fechaNacimiento: true,
      sexo: true, estadoCivil: true, nacionalidad: true, telefono: true, telefonoMovil: true,
      domicilioZona: { select: { zona: true } }, direccion: true, grupoSanguineo: true, correoContacto: true,
      afiliaciones: { where: { empleadorId: empresaId, fechaFin: null, estado: 'ACTIVA', ...alcance },
        orderBy: { fechaInicio: 'desc' }, take: 1,
        select: { cargo: true, modalidadContrato: true, totalGanado: true, fechaIngresoTrabajo: true, fechaInicio: true } } },
    orderBy: [{ primerApellido: 'asc' }, { segundoApellido: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
  });
  return afiliados.map(persona => {
    const afiliacion = persona.afiliaciones?.[0];
    return {
      id: String(persona.id),
      campos: [persona.tipoDocumento, persona.numeroDocumento, persona.complemento, persona.lugarExpedicion,
        persona.nombres, persona.primerApellido, persona.segundoApellido, persona.fechaNacimiento?.toISOString().slice(0,10),
        persona.sexo, persona.estadoCivil, persona.nacionalidad, persona.telefono, persona.telefonoMovil,
        persona.domicilioZona?.zona, persona.direccion, persona.grupoSanguineo, persona.correoContacto,
        afiliacion?.cargo, afiliacion?.modalidadContrato,
        afiliacion?.totalGanado === null || afiliacion?.totalGanado === undefined ? '' : String(afiliacion.totalGanado),
        (afiliacion?.fechaIngresoTrabajo ?? afiliacion?.fechaInicio)?.toISOString().slice(0, 10),
        afiliacion?.fechaInicio?.toISOString().slice(0, 10)].map(v => v ?? ''),
      nombre: [persona.nombres, persona.primerApellido, persona.segundoApellido].filter(Boolean).join(' '),
      documento: persona.numeroDocumento
        ? [persona.numeroDocumento, persona.complemento].filter(Boolean).join('-')
        : '',
    };
  });
}

function prefijoPatronal(sector, regional) {
  const actividad = clavesActividad.get(sector);
  if (!actividad || !clavesRegionales.has(regional)) {
    throw new ApiError(400, 'datos_invalidos', 'Seleccione una actividad y una regional del catálogo patronal');
  }
  return `${actividad}-${regional}`;
}

const LIMITE_CORRELATIVO_PATRONAL = 999;

function patronalAgotado() {
  return new ApiError(409, 'correlativo_patronal_agotado', 'Ya no quedan números patronales para esta actividad y regional');
}

async function previsualizarPatronal(sector, regional) {
  const prefijo = prefijoPatronal(sector, regional);
  const [contador, empresas] = await Promise.all([
    prisma.correlativoPatronal.findUnique({ where: { prefijo } }),
    prisma.empresa.findMany({
      where: { numeroPatronal: { startsWith: prefijo } },
      select: { numeroPatronal: true },
    }),
  ]);
  const ocupados = new Set(empresas.map(empresa => empresa.numeroPatronal));
  const cursor = Math.min(contador?.ultimo ?? 0, LIMITE_CORRELATIVO_PATRONAL);
  // Buscar en el mismo orden que el disparador para que la previsión coincida con el alta.
  for (let paso = 0; paso < LIMITE_CORRELATIVO_PATRONAL; paso++) {
    const correlativo = (cursor + paso) % LIMITE_CORRELATIVO_PATRONAL + 1;
    const registro = String(correlativo).padStart(3, '0');
    const patronal = `${prefijo}-${registro}`;
    if (!ocupados.has(patronal) && !ocupados.has(prefijo + registro) && !ocupados.has(`${prefijo}-0${registro}`)) {
      return patronal;
    }
  }
  throw patronalAgotado();
}

async function crear(datos) {
  const data = datosDesdeEntrada(datos);
  data.regionalPatronal = datos.mpr_regional_patronal;
  data.numeroPatronal = `${prefijoPatronal(data.sector, data.regionalPatronal)}-`;
  try {
    const creada = await prisma.empresa.create({ data, include: includeCaeb });
    return mapEmpresa(creada);
  } catch (error) {
    const mensajeBd = error.meta?.database_error ?? error.message;
    if (typeof mensajeBd === 'string' && mensajeBd.includes('correlativo_patronal_agotado')) {
      throw patronalAgotado();
    }
    throw error;
  }
}

async function actualizar(id, datos) {
  const existente = await prisma.empresa.findUnique({ where: { id: Number(id) }, include: includeCaeb });
  if (!existente) {
    throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
  }
  const actualizada = await prisma.empresa.update({
    where: { id: Number(id) },
    data: datosDesdeEntrada(datos, true, existente),
    include: includeCaeb,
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
    set('celularOficial', textoValidado(d.mpr_celular_oficial, existente?.celularOficial,
      /^[0-9]{8}$/, 'El celular oficial debe contener ocho dígitos', !existente?.celularOficial));
  }
  if (d.mpr_correo_oficial !== undefined) {
    const correo = textoOpcional(d.mpr_correo_oficial);
    if ((correo || existente?.correoOficial) && !correoValido(correo)) {
      throw new ApiError(400, 'datos_invalidos', 'Ingrese un correo electrónico oficial válido');
    }
    set('correoOficial', correo);
  }
  if (d.mpr_empleado_contacto !== undefined) {
    set('empleadoContacto', textoOpcional(d.mpr_empleado_contacto)?.toUpperCase() ?? null);
  }
  if (d.mpr_numero_direccion !== undefined) set('numeroDireccion', textoOpcional(d.mpr_numero_direccion));
  if (d.mpr_zona !== undefined) set('zona', textoOpcional(d.mpr_zona));
  if (d.mpr_direccion !== undefined) set('direccion', d.mpr_direccion);
  if (d.mpr_telefono !== undefined) {
    set('telefono', textoValidado(d.mpr_telefono, existente?.telefono, soloDigitos, 'El teléfono solo puede contener números'));
  }
  if (d.mpr_sector !== undefined) set('sector', d.mpr_sector);
  if (d.mpr_codigo_caeb !== undefined) {
    const codigo = d.mpr_codigo_caeb;
    if (codigo !== null && !codigosCaeb.has(codigo)) {
      throw new ApiError(400, 'caeb_invalido', 'Seleccione un código del catálogo CAEB-2022');
    }
    if (codigo !== (existente?.clasificacionCaeb?.codigo ?? null)) {
      const datosCaeb = { codigo };
      data.clasificacionCaeb = parcial
        ? { upsert: { create: datosCaeb, update: datosCaeb } }
        : { create: datosCaeb };
    }
  }
  if (d.mpr_estado !== undefined) {
    const estado = normalizarEstadoEmpresa(d.mpr_estado);
    if (!estado) {
      throw new ApiError(400, 'estado_invalido', 'El estado debe ser alta, baja o baja temporal');
    }
    const anterior = normalizarEstadoEmpresa(existente?.estado);
    if (estado === 'baja' && anterior !== 'baja') {
      throw new ApiError(400, 'desafiliacion_requerida', 'Use Desafiliación de empresa y seleccione el motivo');
    }
    if (estado !== anterior) set('estado', estado);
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
    set('seprec', textoValidado(d.mpr_seprec, existente?.seprec, /^[0-9]+\/[0-9]{4}$/,
      'La matrícula SEPREC debe tener formato 57653/2026', true));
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

async function desafiliar(id, datos, usuarioId) {
  const empresaId = Number(id);
  if (!Number.isInteger(empresaId) || empresaId < 1 || empresaId > 2147483647) {
    throw new ApiError(400, 'empresa_invalida', 'Identificador de empresa inválido');
  }
  const { causal, resolucionAsuss } = datos ?? {};
  if (causal !== 'CAMBIO_ENTE_GESTOR' && causal !== 'CIERRE_EMPRESA') {
    throw new ApiError(400, 'causal_invalida', 'Elija Cambio de ente gestor o Cierre de la empresa');
  }
  const resolucion = typeof resolucionAsuss === 'string' ? resolucionAsuss.trim() : '';
  if ((resolucionAsuss != null && typeof resolucionAsuss !== 'string') || resolucion.length > 120) {
    throw new ApiError(400, 'resolucion_asuss_invalida', 'Ingrese un número de resolución ASUSS de hasta 120 caracteres');
  }
  if (causal === 'CAMBIO_ENTE_GESTOR' && !resolucion) {
    throw new ApiError(400, 'resolucion_asuss_requerida', 'Ingrese el número de resolución ASUSS para el cambio de ente gestor');
  }

  return prisma.$transaction(async tx => {
    const empresa = await tx.empresa.findUnique({ where: { id: empresaId }, include: includeCaeb });
    if (!empresa) throw new ApiError(404, 'empresa_no_encontrada', 'La empresa no existe');
    const { count } = await tx.empresa.updateMany({
      where: { id: empresaId, estado: { not: 'baja' } }, data: { estado: 'baja' },
    });
    if (!count) throw new ApiError(409, 'empresa_desafiliada', 'La empresa ya se encuentra de baja');

    const fecha = new Date();
    await tx.loteDesvinculacion.create({ data: {
      numero: `LDV-${fecha.getFullYear()}-${randomUUID().slice(0, 8).toUpperCase()}`,
      empresaId, causalPorDefecto: causal, fechaPorDefecto: fecha, estado: 'EMPRESA_DESAFILIADA',
      usuarioId, procesadoEn: fecha,
      ...(resolucion ? { documentos: { create: {
        tipoDocumento: 'RESOLUCION_ASUSS', numeroDocumento: resolucion,
        entidadEmisora: 'ASUSS', usuarioRegistro: usuarioId,
      } } } : {}),
    } });
    return mapEmpresa({ ...empresa, estado: 'baja' });
  });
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
    mpr_numero_direccion: e.numeroDireccion ?? null,
    mpr_zona: e.zona ?? null,
    mpr_telefono: e.telefono,
    mpr_sector: e.sector,
    mpr_codigo_caeb: e.clasificacionCaeb?.codigo ?? null,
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
  };
}

module.exports = { listar, afiliadosParaPlanilla, crear, actualizar, desafiliar, mapEmpresa, actividadesEconomicas, actividadesCaeb, previsualizarPatronal };
