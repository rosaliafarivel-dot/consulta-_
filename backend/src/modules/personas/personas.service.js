const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const auditoria = require('../../utils/auditoria-afiliacion');
const { GRUPOS_SANGUINEOS, normalizarGrupo } = require('../../utils/sangre');
const { mapPaciente, nombreCompleto, INCLUDE_PACIENTE } = require('./paciente.mapper');
const validacionIdentidad = require('../validacion-identidad/validacion-identidad.service');
const { generarMatriculaUnica } = require('../../utils/matricula');
const { matriculaTomada } = require('../../utils/unicidad-matricula');
const { errorPersonaDuplicada, camposUnicos } = require('../../utils/conflicto-unico');
const { solicitudActual } = require('../../middleware/contexto-solicitud');
const { cargarSedesAfiliacion, filtroRegional } = require('../../middleware/regional-afiliacion');
const { normalizarTipoDocumento, filtroTipoDocumento } = require('../../utils/documento-identidad');
const { datosIniciales } = require('../afiliaciones/afiliaciones.service');

const SEXOS = ['M', 'F'];
const LIMITE_MAXIMO = 100;

function validarAlta(d) {
  const faltan = ['nombres', 'primerApellido', 'fechaNacimiento', 'sexo'].filter((c) => !d[c]);
  if (faltan.length) {
    throw new ApiError(400, 'datos_invalidos', `Campos requeridos: ${faltan.join(', ')}`);
  }
  if (!SEXOS.includes(d.sexo)) {
    throw new ApiError(400, 'sexo_invalido', `sexo debe ser uno de: ${SEXOS.join(', ')}`);
  }
  // El documento es opcional (un recién nacido se afilia antes de tener CI),
  // pero si viene, debe traer lugar de expedición.
  if (d.numeroDocumento && normalizarTipoDocumento(d.tipoDocumento) === 'CI' && !d.lugarExpedicion) {
    throw new ApiError(400, 'expedicion_requerida', 'Para la cédula de identidad, el lugar de expedición es obligatorio');
  }
}

/**
 * "Sin dato" es `null`, nunca la cadena vacía. Un formulario que manda `''`
 * dejaba filas con complemento `''`, invisibles para `verificarDerechos` (que
 * consulta `complemento: null`) e indetectables para el control de duplicados,
 * porque en Postgres `''` y NULL son valores distintos.
 */
function texto(valor) {
  if (valor === undefined || valor === null) return null;
  const limpio = String(valor).trim();
  return limpio === '' ? null : limpio;
}

/**
 * En modo `parcial` (PUT) sólo viajan los campos presentes en el cuerpo: lo que
 * el cliente no manda se deja como está. Antes se escribía `null` en cada campo
 * omitido, así que una actualización de un solo dato borraba el resto.
 */
/**
 * Campos que se guardan en mayúsculas, decisión del usuario: son los que se
 * imprimen en carnets y listados oficiales, y así no dependen de cómo tipeó
 * cada operador. Se normaliza acá y no sólo en el formulario, para que valga
 * por cualquier vía de entrada.
 */
const EN_MAYUSCULAS = new Set([
  'complemento', 'nombres', 'primerApellido', 'segundoApellido',
  'nombreContacto', 'nacionalidad', 'direccion',
]);

/**
 * Grupo sanguíneo. Hasta hace poco entraba como texto libre, así que se valida
 * acá y no sólo en el desplegable del formulario: es un dato clínico que se
 * imprime en el carnet y se consulta en laboratorio, y "o positivo" o un
 * dedazo no sirven a la hora de transfundir.
 *
 * Vacío es NULL —sin dato no es cadena vacía— y cualquier otra cosa es error.
 */
function grupoSanguineoNormalizado(valor) {
  if (String(valor ?? '').trim() === '') return null;
  const grupo = normalizarGrupo(valor);
  if (grupo === null) {
    throw new ApiError(400, 'datos_invalidos', `grupoSanguineo debe ser uno de: ${GRUPOS_SANGUINEOS.join(', ')}`);
  }
  return grupo;
}

/** El correo se valida también en el servidor: no basta con type="email". */
function correoContactoNormalizado(valor) {
  const correo = texto(valor);
  if (correo === null) return null;
  // Sólo un @ y punto como separador de dominio. La existencia real del buzón
  // se comprueba al enviar una notificación, no por la forma del texto.
  if (!/^[a-z0-9]+(?:\.[a-z0-9]+)*@[a-z0-9]+(?:\.[a-z0-9]+)+$/i.test(correo)) {
    throw new ApiError(400, 'correo_invalido', 'Ingrese un correo electrónico válido para el contacto');
  }
  return correo.toLowerCase();
}

/** Teléfonos y números de contacto no admiten letras ni separadores. */
function numeroContactoNormalizado(valor, etiqueta) {
  const numero = texto(valor);
  if (numero === null) return null;
  if (!/^\d+$/.test(numero)) {
    throw new ApiError(400, 'numero_invalido', `${etiqueta} debe contener únicamente números`);
  }
  return numero;
}

function textoSinSimbolos(valor, etiqueta, admiteNumeros = false) {
  const limpio = texto(valor);
  if (limpio === null) return null;
  const patron = admiteNumeros ? /^[\p{L}\d\s]+$/u : /^[\p{L}\s]+$/u;
  if (!patron.test(limpio)) {
    throw new ApiError(400, 'texto_invalido', `${etiqueta} no admite símbolos`);
  }
  return limpio.toUpperCase();
}

function datosDesde(d, parcial = false) {
  const data = {};
  const set = (campo, valor, porDefecto = null) => {
    const limpio = texto(valor);
    const normalizado = (limpio !== null && EN_MAYUSCULAS.has(campo) ? limpio.toUpperCase() : limpio) ?? porDefecto;
    if (parcial) {
      if (d[campo] !== undefined) data[campo] = normalizado;
    } else {
      data[campo] = normalizado;
    }
  };
  const setSinSimbolos = (campo, etiqueta, admiteNumeros = false, porDefecto = null) => {
    if (parcial && d[campo] === undefined) return;
    data[campo] = textoSinSimbolos(d[campo], etiqueta, admiteNumeros) ?? porDefecto;
  };
  set('tipoDocumento', d.tipoDocumento, 'CI');
  if (data.tipoDocumento !== undefined && data.tipoDocumento !== null) data.tipoDocumento = normalizarTipoDocumento(data.tipoDocumento);
  setSinSimbolos('numeroDocumento', 'Número de documento', true);
  setSinSimbolos('complemento', 'Complemento', true);
  set('lugarExpedicion', d.lugarExpedicion);
  setSinSimbolos('nombres', 'Nombres');
  setSinSimbolos('primerApellido', 'Primer apellido');
  setSinSimbolos('segundoApellido', 'Segundo apellido');
  if (!parcial || d.fechaNacimiento !== undefined) {
    const fecha = d.fechaNacimiento instanceof Date ? d.fechaNacimiento : new Date(String(d.fechaNacimiento ?? ''));
    const original = d.fechaNacimiento instanceof Date && Number.isFinite(fecha.getTime()) ? fecha.toISOString().slice(0, 10) : String(d.fechaNacimiento ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(original) || !Number.isFinite(fecha.getTime()) || fecha.toISOString().slice(0, 10) !== original) {
      throw new ApiError(400, 'fecha_nacimiento_invalida', 'Ingrese una fecha de nacimiento válida');
    }
    data.fechaNacimiento = fecha;
  }
  set('sexo', d.sexo);
  setSinSimbolos('nacionalidad', 'Nacionalidad');
  set('estadoCivil', d.estadoCivil);
  if (!parcial || d.telefono !== undefined) data.telefono = numeroContactoNormalizado(d.telefono, 'Teléfono');
  if (!parcial || d.telefonoMovil !== undefined) data.telefonoMovil = numeroContactoNormalizado(d.telefonoMovil, 'Teléfono móvil');
  setSinSimbolos('direccion', 'Dirección', true);
  if (!parcial || d.correoContacto !== undefined) data.correoContacto = correoContactoNormalizado(d.correoContacto);
  setSinSimbolos('nombreContacto', 'Nombre de la persona de contacto');
  if (!parcial || d.numeroContacto !== undefined) data.numeroContacto = numeroContactoNormalizado(d.numeroContacto, 'Número de la persona de contacto');
  if (!parcial || d.grupoSanguineo !== undefined) {
    data.grupoSanguineo = grupoSanguineoNormalizado(d.grupoSanguineo);
  }

  // Los campos obligatorios no pueden quedar en null: sin esto una edición con
  // el nombre en blanco reventaría en Prisma con un error ilegible en vez de
  // devolver un 400 que explique qué falta.
  const vaciados = ['nombres', 'primerApellido', 'sexo'].filter((c) => data[c] === null);
  if (vaciados.length) {
    throw new ApiError(400, 'datos_invalidos', `Campos requeridos: ${vaciados.join(', ')}`);
  }
  return data;
}

/**
 * Campos que el SEGIP contrasta. Si alguno cambia, la validación anterior dejó
 * de referirse a estos datos y la persona vuelve a PENDIENTE.
 */
const CAMPOS_DE_IDENTIDAD = [
  'tipoDocumento', 'numeroDocumento', 'complemento',
  'nombres', 'primerApellido', 'segundoApellido', 'fechaNacimiento',
];

/**
 * Compara ignorando mayúsculas: pasar "Rada" a "RADA" es una normalización de
 * formato, no un dato distinto, y no debe mandar a la persona de vuelta a la
 * cola de saneamiento. Sí distingue tildes: "PEREZ" y "PÉREZ" son distintos.
 */
const paraComparar = (valor) => {
  if (valor === null || valor === undefined) return null;
  if (valor instanceof Date) return valor.toISOString().slice(0, 10);
  return String(valor).toUpperCase();
};

function camposDeIdentidadCambiados(antes, data) {
  return CAMPOS_DE_IDENTIDAD.filter((campo) => {
    if (data[campo] === undefined) return false;
    return paraComparar(antes[campo]) !== paraComparar(data[campo]);
  });
}

/** Regla 1 de duplicidad: una persona por (tipoDocumento, numeroDocumento, complemento). */
async function buscarDuplicado({ tipoDocumento = 'CI', numeroDocumento, complemento = null }, excluirId = null) {
  const documento = texto(numeroDocumento)?.toUpperCase();
  if (!documento) return null; // sin documento no hay clave que comparar
  const existente = await prisma.persona.findFirst({
    // El complemento es parte de la identidad del documento: permite
    // distinguir, por ejemplo, CI 2059273 de CI 2059273-1B. Lo que nunca se
    // permite es repetir la misma combinación completa.
    where: {
      tipoDocumento: filtroTipoDocumento(tipoDocumento),
      numeroDocumento: documento,
      complemento: texto(complemento)?.toUpperCase() ?? null,
    },
  });
  return existente && existente.id !== excluirId ? existente : null;
}

async function obtenerPorId(id) {
  return prisma.persona.findUnique({ where: { id: Number(id) } });
}

async function obtenerPaciente(id) {
  const persona = await prisma.persona.findUnique({
    where: { id: Number(id) },
    include: INCLUDE_PACIENTE,
  });
  if (!persona) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');
  return mapPaciente(persona);
}

function separarCi(entrada) {
  const valor = entrada.replace(/^CI\s+/i, '').trim();
  const partes = /^(\d+)\s*(?:-\s*|\s+)([A-Z0-9]+)$/i.exec(valor);
  return partes ? { numero: partes[1], complemento: partes[2] } : { numero: valor };
}

/**
 * Búsqueda en el servidor. Reemplaza el patrón anterior de descargar todo el
 * padrón y filtrar en el navegador.
 */
async function listar({ q, rol, estadoIdentidad, conObservaciones, paraBaja, paraVinculo, derechosVigentes, conAtencionConsulta, page = 1, limit = 25 } = {}) {
  const tomar = Math.min(Number(limit) || 25, LIMITE_MAXIMO);
  const saltar = (Math.max(Number(page) || 1, 1) - 1) * tomar;

  // Los criterios se acumulan en AND para que la búsqueda por texto (que ya usa
  // un OR interno) no pise a los demás filtros.
  const condiciones = [];
  const req = solicitudActual();
  const sede = req?.sedeOperacionId ?? (req?.usuario?.establecimientoId > 0 ? req.usuario.establecimientoId : null);
  if (sede) await cargarSedesAfiliacion(prisma, sede, req);
  const alcance = sede ? filtroRegional(sede, req) : null;
  if (estadoIdentidad) condiciones.push({ estadoIdentidad });

  const termino = (q || '').trim();
  if (termino) {
    const ci = separarCi(termino);
    const prefijoMatricula = /^(?:\d{2}|\d{4})-\d{4}$/.test(termino);
    const documentoPrefijado = /^(C\.?I\.?|C\.?E\.?|CIE|CN|CERT_NAC|CERTIFICADO(?:_DE)?_?NACIMIENTO|CERTIFICADO\s+DE\s+NACIMIENTO|PAS|PASAPORTE|OTRO)\s+(.+)$/i.exec(termino);
    if (documentoPrefijado) {
      const tipoEntrada = documentoPrefijado[1].replace(/\./g, '').replace(/\s+/g, '_');
      const tipo = tipoEntrada.startsWith('CERTIFICADO') ? 'CERT_NAC' : normalizarTipoDocumento(tipoEntrada);
      const documento = tipo === 'CI' ? separarCi(documentoPrefijado[2]) : { numero: documentoPrefijado[2].trim() };
      condiciones.push({
        tipoDocumento: filtroTipoDocumento(tipo),
        numeroDocumento: { contains: documento.numero, mode: 'insensitive' },
        ...(documento.complemento ? { complemento: { startsWith: documento.complemento, mode: 'insensitive' } } : {}),
      });
    }
    const filtroCi = ci.complemento && !prefijoMatricula
      ? { tipoDocumento: 'CI', numeroDocumento: ci.numero, complemento: { equals: ci.complemento, mode: 'insensitive' } }
      : /^CI\s+\d+$/i.test(termino) ? { tipoDocumento: 'CI', numeroDocumento: ci.numero } : null;
    if (documentoPrefijado) {
      // Ya se agregó el filtro documental con tipo y número.
    } else if (filtroCi) {
      condiciones.push(filtroCi);
    } else {
      const palabras = termino.split(/\s+/).filter(Boolean).slice(0, 6);
      const filtroNombrePorPalabras = palabras.length > 1
        ? [{
            AND: palabras.map((palabra) => ({
              OR: [
                { nombres: { contains: palabra, mode: 'insensitive' } },
                { primerApellido: { contains: palabra, mode: 'insensitive' } },
                { segundoApellido: { contains: palabra, mode: 'insensitive' } },
              ],
            })),
          }]
        : [];
      condiciones.push({
        OR: [
          { numeroDocumento: { contains: termino, mode: 'insensitive' } },
          { tipoDocumento: { contains: termino, mode: 'insensitive' } },
          { nombres: { contains: termino, mode: 'insensitive' } },
          { primerApellido: { contains: termino, mode: 'insensitive' } },
          { segundoApellido: { contains: termino, mode: 'insensitive' } },
          { matricula: { startsWith: termino.toUpperCase() } },
          { padronLegado: { is: { matriculaLegada: { startsWith: termino.toUpperCase() } } } },
          ...filtroNombrePorPalabras,
        ],
      });
    }
  }
  if (rol === 'TITULAR') {
    const paraRelacion = paraVinculo === 'true' || paraVinculo === true;
    condiciones.push({ afiliaciones: { some: { fechaFin: null,
      ...(sede ? { sedeId: alcance } : {}),
      ...(paraRelacion ? { estado: 'ACTIVA' } : {})
    } } });
  }
  if (rol === 'BENEFICIARIO') {
    const enSede = sede ? { sedeId: alcance } : {};
    condiciones.push({
      // Una persona con cobertura titular vigente no debe duplicarse en los
      // resultados de beneficiarios, aunque la afiliación pertenezca a otra sede.
      afiliaciones: { none: { fechaFin: null } },
      relacionComoBeneficiario: { some: { ...enSede, fechaFin: null, estado: { not: 'TERMINADA' } } },
    });
  }
  const buscarParaBaja = paraBaja === 'true' || paraBaja === true;
  const abierto = { fechaFin: null };
  if (buscarParaBaja) {
    condiciones.push({ OR: [
      { afiliaciones: { some: abierto } },
      { relacionComoBeneficiario: { some: abierto } },
    ] });
  }

  // "Con observaciones" = todo lo que impide contar a la persona como población
  // validada: identidad no validada, o ninguna cobertura vigente.
  if (conObservaciones === 'true' || conObservaciones === true) {
    condiciones.push({
      OR: [
        { estadoIdentidad: { not: 'VALIDADO' } },
        {
          AND: [
            { afiliaciones: { none: { fechaFin: null, estado: 'ACTIVA' } } },
            { relacionComoBeneficiario: { none: { fechaFin: null, estado: 'VALIDADA' } } },
          ],
        },
      ],
    });
  }

  if (conAtencionConsulta === 'true' || conAtencionConsulta === true) {
    condiciones.push({
      OR: [
        { notasConsulta: { some: {} } },
        { carpetasGarantiaCarnet: { some: {} } },
        { reservas: { some: { estado: 'atendida' } } },
        { interconsultas: { some: {} } },
      ],
    });
  }

  const where = condiciones.length ? { AND: condiciones } : {};

  const exigirVigentesSolo = derechosVigentes === true || derechosVigentes === 'true' || derechosVigentes === false || derechosVigentes === 'false';
  const filtrarAtencion = conAtencionConsulta === 'true' || conAtencionConsulta === true;
  const includeConsulta = (buscarParaBaja || filtrarAtencion) ? {
    ...INCLUDE_PACIENTE,
    _count: {
      select: {
        ...(buscarParaBaja ? {
          afiliaciones: { where: abierto },
          relacionComoBeneficiario: { where: abierto },
        } : {}),
        ...(filtrarAtencion ? {
          notasConsulta: true,
          carpetasGarantiaCarnet: true,
          reservas: { where: { estado: 'atendida' } },
          interconsultas: true,
        } : {}),
      },
    },
  } : INCLUDE_PACIENTE;

  const mapConExtras = (fila) => {
    const paciente = mapPaciente(fila);
    const extraAtencion = filtrarAtencion && fila._count
      ? {
          atencionesConsultaCount: {
            notas: fila._count.notasConsulta || 0,
            carpetas: fila._count.carpetasGarantiaCarnet || 0,
            citasAtendidas: fila._count.reservas || 0,
            derivaciones: fila._count.interconsultas || 0,
          },
        }
      : {};
    const tiposBaja = [];
    if (buscarParaBaja && fila._count) {
      if (fila._count.afiliaciones) tiposBaja.push('TITULAR');
      if (fila._count.relacionComoBeneficiario) tiposBaja.push('BENEFICIARIO');
    }
    return {
      ...paciente,
      ...(buscarParaBaja ? { tiposBaja } : {}),
      ...extraAtencion,
    };
  };

  if (exigirVigentesSolo) {
    const exigirVigentes = derechosVigentes === true || derechosVigentes === 'true';
    // Evaluar el mismo cálculo de derechos que utiliza el padrón antes de paginar.
    // Incluye beneficiarios y cobertura durante cesantía, con el alcance de sede vigente.
    const items = [];
    let total = 0;
    const lote = 100;
    for (let skip = 0; ; skip += lote) {
      const filas = await prisma.persona.findMany({ where, include: includeConsulta,
        orderBy: [{ primerApellido: 'asc' }, { nombres: 'asc' }, { id: 'asc' }], skip, take: lote });
      for (const fila of filas) {
        const paciente = mapConExtras(fila);
        if (Boolean(paciente.derechos.vigente) !== exigirVigentes) continue;
        if (total >= saltar && items.length < tomar) items.push(paciente);
        total++;
      }
      if (filas.length < lote) break;
    }
    return { total, page: Number(page) || 1, limit: tomar, items };
  }

  const [total, filas] = await Promise.all([
    prisma.persona.count({ where }),
    prisma.persona.findMany({
      where,
      include: includeConsulta,
      orderBy: [{ primerApellido: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
      skip: saltar,
      take: tomar,
    }),
  ]);

  const items = filas.map(mapConExtras);
  return { total, page: Number(page) || 1, limit: tomar, items };
}

const sinDerechos = (motivo) => ({
  encontrado: false,
  paciente: null,
  derechos: { vigente: false, motivo, estadoIdentidad: null, estadoAfiliacion: null },
});

/**
 * Verificación de derechos por documento — el reemplazo real de `validarDerechos`.
 *
 * Quien no informa complemento está preguntando "¿quién tiene este CI?", no
 * "¿quién tiene este CI y ningún complemento?". Antes se filtraba por
 * `complemento: null`, así que toda persona con complemento era invisible para
 * las pantallas que buscan sólo por CI, que son casi todas.
 *
 * Si el CI da varias personas se pide el complemento en vez de devolver una:
 * son personas distintas y elegir por orden de id es elegir mal.
 */
async function verificarDerechos({ tipoDocumento = 'CI', numeroDocumento, complemento = null }) {
  const documento = texto(numeroDocumento);
  if (!documento) {
    throw new ApiError(400, 'documento_requerido', 'Debe informar el número de documento');
  }

  let tipo = (texto(tipoDocumento) ?? 'CI').toUpperCase();
  const ci = ['CI', 'AUTO'].includes(tipo) ? separarCi(documento) : { numero: documento };
  const complementoBuscado = texto(complemento)?.replace(/^-\s*/, '') || ci.complemento;
  if (tipo === 'AUTO' && (complementoBuscado || /^CI\s+/i.test(documento))) tipo = 'CI';
  const where = { numeroDocumento: ci.numero.toUpperCase() };
  if (tipo !== 'AUTO') where.tipoDocumento = filtroTipoDocumento(tipo);
  if (complementoBuscado) where.complemento = { equals: complementoBuscado, mode: 'insensitive' };

  const coincidencias = await prisma.persona.findMany({ where, include: INCLUDE_PACIENTE, take: 5 });

  if (!coincidencias.length) return sinDerechos('No existe en el padrón');

  if (coincidencias.length > 1) {
    return {
      ...sinDerechos(`Hay ${coincidencias.length} personas con ese número; indique el tipo de documento y el complemento para identificar al paciente`),
      requiereComplemento: true,
      coincidencias: coincidencias.map(persona => ({
        id: persona.id, tipoDocumento: normalizarTipoDocumento(persona.tipoDocumento),
        numeroDocumento: persona.numeroDocumento, complemento: persona.complemento,
        nombreCompleto: nombreCompleto(persona),
      })),
    };
  }

  const paciente = mapPaciente(coincidencias[0]);
  return { encontrado: true, paciente, derechos: paciente.derechos };
}

async function beneficiariosDe(titularPersonaId) {
  const relaciones = await prisma.relacionFamiliar.findMany({
    where: { titularPersonaId: Number(titularPersonaId), fechaFin: null },
    include: { beneficiario: { include: INCLUDE_PACIENTE } },
    orderBy: { fechaInicio: 'asc' },
  });
  return relaciones.map((r) => ({
    ...mapPaciente(r.beneficiario),
    relacionId: r.id,
    parentesco: r.parentesco,
    estadoRelacion: r.estado,
  }));
}

async function crear(datos, req) {
  validarAlta(datos);
  const data = datosDesde(datos);
  if (datos.afiliacionInicial) data.afiliaciones = { create: datosIniciales(datos.afiliacionInicial) };
  const duplicado = await buscarDuplicado(data);
  if (duplicado) {
    throw new ApiError(409, 'persona_duplicada', `Ya existe una persona con ese documento (id ${duplicado.id})`);
  }

  // La matrícula se calcula del dato ya normalizado (mayúsculas, sin espacios)
  // y sólo acá: es un identificador que se asigna una vez y no se recalcula.
  // Nunca se toma del cuerpo de la petición.
  data.matricula = await generarMatriculaUnica(data, matriculaTomada);

  let creada;
  try {
    for (let intento = 0; intento < 3; intento++) {
      try {
        creada = await prisma.$transaction(async tx => {
          const persona = await tx.persona.create({ data });
          await auditoria.registrar(req, { operacion: 'ALTA', entidad: 'persona', entidadId: persona.id, motivo: datos.motivo }, tx);
          return persona;
        });
        break;
      }
      catch (error) {
        if (error?.code !== 'P2002' || !camposUnicos(error).some(c => /matricula/i.test(c)) || intento === 2) throw error;
        data.matricula = await generarMatriculaUnica(data, matriculaTomada);
      }
    }
  } catch (error) {
    // La consulta previa mejora el mensaje; esta barrera cubre dos clics o dos
    // operadores que intenten registrar el mismo documento al mismo tiempo.
    if (error?.code === 'P2002') {
      throw errorPersonaDuplicada(error);
    }
    throw error;
  }
  return obtenerPaciente(creada.id);
}

async function actualizar(id, datos, req) {
  const antes = await obtenerPorId(id);
  if (!antes) throw new ApiError(404, 'persona_no_encontrada', 'La persona no existe');

  if (datos.numeroDocumento !== undefined || datos.tipoDocumento !== undefined || datos.complemento !== undefined) {
    const duplicado = await buscarDuplicado(
      {
        tipoDocumento: datos.tipoDocumento ?? antes.tipoDocumento,
        numeroDocumento: datos.numeroDocumento ?? antes.numeroDocumento,
        complemento: datos.complemento ?? antes.complemento,
      },
      antes.id,
    );
    if (duplicado) {
      throw new ApiError(409, 'persona_duplicada', `Ya existe otra persona con ese documento (id ${duplicado.id})`);
    }
  }

  const data = datosDesde(datos, true);
  // La matrícula es de por vida: corregir un apellido no la reasigna, porque
  // ya está impresa en carnets y referida en otros registros.
  delete data.matricula;
  const cambiosDeIdentidad = camposDeIdentidadCambiados(antes, data);
  let despues;
  try {
    despues = await prisma.persona.update({ where: { id: antes.id }, data });
  } catch (error) {
    if (error?.code === 'P2002') {
      throw errorPersonaDuplicada(error);
    }
    throw error;
  }
  await auditoria.registrarCambios(req, {
    entidad: 'persona',
    entidadId: antes.id,
    antes,
    despues: data,
    motivo: datos.motivo,
  });

  // La contrastación anterior se hizo sobre los datos viejos: si cambiaron, ya
  // no dice nada de los nuevos. Se invalida para que vuelva a la cola de
  // saneamiento en lugar de quedar VALIDADO por un contraste que nunca existió.
  if (cambiosDeIdentidad.length) {
    await validacionIdentidad.invalidarPorCambioDeDatos(antes, cambiosDeIdentidad, req);
  }

  return obtenerPaciente(despues.id);
}

module.exports = {
  GRUPOS_SANGUINEOS,
  listar,
  obtenerPorId,
  obtenerPaciente,
  verificarDerechos,
  beneficiariosDe,
  crear,
  actualizar,
  buscarDuplicado,
};
