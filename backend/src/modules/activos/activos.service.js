const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const reglas = require('../../utils/activos');
const archivos = require('../archivos/archivos.service');
const zonas = require('./alcance-zonas');

const { ESTADOS } = reglas;

// ── Includes y mapeos ────────────────────────────────────────────────

/** Sólo la asignación vigente (sin fecha de devolución), con su custodio y área. */
const INCLUDE_VIGENTE = {
  where: { fechaDevolucion: null },
  orderBy: { id: 'desc' },
  take: 1,
  include: { custodio: { include: { area: true } } },
};

const INCLUDE_LISTADO = {
  categoria: true,
  zona: true,
  asignaciones: INCLUDE_VIGENTE,
};

function nombreCompleto(c) {
  return [c.nombre, c.apellido].filter(Boolean).join(' ').trim();
}

function mapCustodio(c) {
  if (!c) return null;
  return {
    id: c.id,
    nombre: c.nombre,
    apellido: c.apellido,
    nombreCompleto: nombreCompleto(c),
    ci: c.ci ?? null,
    cargo: c.cargo,
    modalidad: c.modalidad ?? null,
    fechaNacimiento: c.fechaNacimiento ?? null,
    fechaRegistro: c.fechaRegistro ?? null,
    observaciones: c.observaciones ?? null,
    activo: c.activo,
    usuarioId: c.usuarioId ?? null,
    areaId: c.areaId ?? null,
    area: c.area?.nombre ?? null,
  };
}

function mapActivo(a) {
  const vigente = a.asignaciones?.[0] ?? null;
  return {
    id: a.id,
    codigo: a.codigo,
    nombre: a.nombre,
    marca: a.marca ?? null,
    modelo: a.modelo ?? null,
    serie: a.serie ?? null,
    calidad: a.calidad,
    descripcion: a.descripcion ?? null,
    categoriaId: a.categoriaId ?? null,
    categoria: a.categoria?.nombre ?? null,
    zonaId: a.zonaId ?? null,
    zona: a.zona?.nombre ?? null,
    estado: a.estado,
    fechaAlta: a.fechaAlta,
    fechaTransferencia: a.fechaTransferencia ?? null,
    fechaBaja: a.fechaBaja ?? null,
    motivoBaja: a.motivoBaja ?? null,
    asignacionVigenteId: a.estado === ESTADOS.BAJA ? null : vigente?.id ?? null,
    fechaAsignacion: vigente?.fechaAsignacion ?? null,
    custodio: vigente ? mapCustodio(vigente.custodio) : null,
  };
}

function mapAsignacion(s) {
  return {
    id: s.id,
    activoId: s.activoId,
    custodioId: s.custodioId,
    custodio: s.custodio ? mapCustodio(s.custodio) : null,
    custodioAnterior: s.custodioAnterior ?? null,
    tipo: s.tipo ?? null,
    observaciones: s.observaciones ?? null,
    fechaAsignacion: s.fechaAsignacion,
    fechaDevolucion: s.fechaDevolucion ?? null,
  };
}

function mapSalida(s, hoy = new Date()) {
  const asignacion = s.activo?.asignaciones?.find(a =>
    a.fechaAsignacion <= s.fechaSalida && (!a.fechaDevolucion || a.fechaDevolucion > s.fechaSalida));
  return {
    id: s.id,
    activoId: s.activoId,
    activo: s.activo
      ? {
          id: s.activo.id,
          codigo: s.activo.codigo,
          nombre: s.activo.nombre,
          serie: s.activo.serie ?? null,
          descripcion: s.activo.descripcion ?? null,
          custodio: mapCustodio(asignacion?.custodio),
        }
      : null,
    motivo: s.motivo,
    destino: s.destino ?? null,
    fechaSalida: s.fechaSalida,
    fechaRetornoEstimada: s.fechaRetornoEstimada ?? null,
    fechaRetornoReal: s.fechaRetornoReal ?? null,
    estadoAnterior: s.estadoAnterior ?? null,
    observaciones: s.observaciones ?? null,
    registradoPor: s.registradoPor ?? null,
    abierta: !s.fechaRetornoReal,
    vencida: reglas.salidaVencida(s, hoy),
  };
}

// ── Utilidades ───────────────────────────────────────────────────────

const limpio = (v) => {
  if (v === undefined) return undefined;
  if (v === null) return null;
  const s = String(v).trim();
  return s === '' ? null : s;
};

/** 'YYYY-MM-DD' → Date UTC a medianoche, para columnas @db.Date. */
function aFechaSola(v) {
  if (!v) return null;
  const s = String(v).slice(0, 10);
  const d = new Date(`${s}T00:00:00.000Z`);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'datos_invalidos', `Fecha inválida: ${v}`);
  return d;
}

function aFechaHora(v) {
  if (!v) return new Date();
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new ApiError(400, 'datos_invalidos', `Fecha inválida: ${v}`);
  return d;
}

/** Traduce el error de unicidad de Prisma en un 409 legible. */
async function conservandoUnicidad(fn, mensaje) {
  try {
    return await fn();
  } catch (err) {
    if (err && err.code === 'P2002') throw new ApiError(409, 'duplicado', mensaje);
    throw err;
  }
}

async function nombreDeUsuario(usuarioId) {
  if (!usuarioId) return null;
  const u = await prisma.usuario.findUnique({ where: { id: usuarioId }, select: { usuario: true } });
  return u?.usuario ?? null;
}

async function cargarActivo(id, tx = prisma) {
  const activo = await tx.activoFijo.findUnique({ where: { id: Number(id) }, include: INCLUDE_LISTADO });
  if (!activo) throw new ApiError(404, 'activo_no_encontrado', 'El activo no existe');
  return activo;
}

// ── Catálogos simples (categorías, zonas, áreas) ─────────────────────

const CATALOGOS = {
  categorias: { modelo: 'activoCategoria', etiqueta: 'categoría', relacionados: (id) => prisma.activoFijo.count({ where: { categoriaId: id } }), uso: 'activos' },
  zonas: { modelo: 'activoZona', etiqueta: 'zona', relacionados: (id) => prisma.activoFijo.count({ where: { zonaId: id } }), uso: 'activos' },
  areas: { modelo: 'activoArea', etiqueta: 'área', relacionados: (id) => prisma.activoCustodio.count({ where: { areaId: id } }), uso: 'custodios' },
};

function catalogo(nombre) {
  const c = CATALOGOS[nombre];
  if (!c) throw new ApiError(404, 'catalogo_no_encontrado', 'Catálogo desconocido');
  return c;
}

async function listarCatalogo(nombre, { usuario } = {}) {
  const c = catalogo(nombre);
  const registros = await prisma[c.modelo].findMany({ orderBy: { nombre: 'asc' } });
  if (nombre !== 'zonas') return registros;
  const alcance = await zonas.alcanceDe(usuario);
  return alcance ? registros.filter((z) => zonas.permite(alcance, z.id)) : registros;
}

async function crearCatalogo(nombre, datos) {
  const c = catalogo(nombre);
  const valor = limpio(datos.nombre);
  if (!valor) throw new ApiError(400, 'datos_invalidos', 'nombre es requerido');
  const data = { nombre: valor };
  if (nombre === 'areas') {
    data.ubicacion = limpio(datos.ubicacion) ?? null;
    data.observaciones = limpio(datos.observaciones) ?? null;
  }
  return conservandoUnicidad(() => prisma[c.modelo].create({ data }), `Ya existe ${c.etiqueta === 'área' ? 'un' : 'una'} ${c.etiqueta} con ese nombre`);
}

async function actualizarCatalogo(nombre, id, datos) {
  const c = catalogo(nombre);
  const existente = await prisma[c.modelo].findUnique({ where: { id: Number(id) } });
  if (!existente) throw new ApiError(404, 'catalogo_no_encontrado', `La ${c.etiqueta} no existe`);
  const data = {};
  if (datos.nombre !== undefined) {
    const valor = limpio(datos.nombre);
    if (!valor) throw new ApiError(400, 'datos_invalidos', 'nombre no puede quedar vacío');
    data.nombre = valor;
  }
  if (nombre === 'areas') {
    if (datos.ubicacion !== undefined) data.ubicacion = limpio(datos.ubicacion);
    if (datos.observaciones !== undefined) data.observaciones = limpio(datos.observaciones);
  }
  return conservandoUnicidad(() => prisma[c.modelo].update({ where: { id: Number(id) }, data }), `Ya existe otra ${c.etiqueta} con ese nombre`);
}

async function eliminarCatalogo(nombre, id) {
  const c = catalogo(nombre);
  const n = await c.relacionados(Number(id));
  if (n > 0) {
    throw new ApiError(409, 'en_uso', `No se puede eliminar: ${n} ${c.uso} la usan`);
  }
  const existente = await prisma[c.modelo].findUnique({ where: { id: Number(id) } });
  if (!existente) throw new ApiError(404, 'catalogo_no_encontrado', `La ${c.etiqueta} no existe`);
  await prisma[c.modelo].delete({ where: { id: Number(id) } });
}

// ── Custodios ────────────────────────────────────────────────────────

async function listarCustodios({ q, areaId, incluirInactivos } = {}) {
  const where = {};
  if (!incluirInactivos) where.activo = true;
  if (areaId) where.areaId = Number(areaId);
  if (q) {
    const contiene = { contains: String(q).trim(), mode: 'insensitive' };
    where.OR = [{ nombre: contiene }, { apellido: contiene }, { ci: contiene }, { cargo: contiene }];
  }
  const lista = await prisma.activoCustodio.findMany({
    where,
    include: { area: true },
    orderBy: [{ apellido: 'asc' }, { nombre: 'asc' }],
  });
  return lista.map(mapCustodio);
}

function datosCustodio(d, { parcial = false } = {}) {
  const data = {};
  const texto = (campo, obligatorio) => {
    if (d[campo] === undefined) {
      if (obligatorio && !parcial) throw new ApiError(400, 'datos_invalidos', `${campo} es requerido`);
      return;
    }
    const v = limpio(d[campo]);
    if (obligatorio && !v) throw new ApiError(400, 'datos_invalidos', `${campo} no puede quedar vacío`);
    data[campo] = campo === 'apellido' ? (v ?? '') : v;
  };
  texto('nombre', true);
  texto('cargo', true);
  texto('apellido', false);
  texto('ci', false);
  texto('modalidad', false);
  texto('observaciones', false);
  if (d.areaId !== undefined) data.areaId = d.areaId === null || d.areaId === '' ? null : Number(d.areaId);
  if (d.fechaNacimiento !== undefined) data.fechaNacimiento = aFechaSola(d.fechaNacimiento);
  if (d.fechaRegistro !== undefined) data.fechaRegistro = aFechaSola(d.fechaRegistro);
  if (d.activo !== undefined) data.activo = Boolean(d.activo);
  if (d.usuarioId !== undefined) data.usuarioId = d.usuarioId === null || d.usuarioId === '' ? null : Number(d.usuarioId);
  return data;
}

async function crearCustodio(datos) {
  const data = datosCustodio(datos);
  if (!data.fechaRegistro) data.fechaRegistro = aFechaSola(new Date().toISOString());
  const creado = await conservandoUnicidad(
    () => prisma.activoCustodio.create({ data, include: { area: true } }),
    'Ese usuario ya está enlazado a otro custodio',
  );
  return mapCustodio(creado);
}

async function actualizarCustodio(id, datos) {
  const existente = await prisma.activoCustodio.findUnique({ where: { id: Number(id) } });
  if (!existente) throw new ApiError(404, 'custodio_no_encontrado', 'El custodio no existe');
  const data = datosCustodio(datos, { parcial: true });
  if (existente.activo && data.activo === false) await exigirSinBienes(id);
  const actualizado = await conservandoUnicidad(
    () => prisma.activoCustodio.update({ where: { id: Number(id) }, data, include: { area: true } }),
    'Ese usuario ya está enlazado a otro custodio',
  );
  return mapCustodio(actualizado);
}

async function exigirSinBienes(id) {
  const vigentes = await prisma.activoAsignacion.count({ where: { custodioId: Number(id), fechaDevolucion: null, activo: { estado: { not: ESTADOS.BAJA } } } });
  if (vigentes > 0) {
    throw new ApiError(409, 'en_uso', `No se puede quitar: tiene ${vigentes} activo(s) a su cargo. Transfiéralos primero.`);
  }
}

async function eliminarCustodio(id) {
  const existente = await prisma.activoCustodio.findUnique({ where: { id: Number(id) } });
  if (!existente) throw new ApiError(404, 'custodio_no_encontrado', 'El custodio no existe');
  await exigirSinBienes(id);
  const historial = await prisma.activoAsignacion.count({ where: { custodioId: Number(id) } });
  if (historial > 0) {
    await prisma.activoCustodio.update({ where: { id: Number(id) }, data: { activo: false } });
    return { eliminado: false, desactivado: true };
  }
  await prisma.activoCustodio.delete({ where: { id: Number(id) } });
  return { eliminado: true, desactivado: false };
}

// ── Catálogo agregado para los formularios ───────────────────────────

async function obtenerCatalogo({ usuario } = {}) {
  const [categorias, zonas, areas, custodios] = await Promise.all([
    listarCatalogo('categorias'),
    listarCatalogo('zonas', { usuario }),
    listarCatalogo('areas'),
    listarCustodios(),
  ]);
  return {
    categorias,
    zonas,
    areas,
    custodios,
    estados: Object.values(ESTADOS),
    calidades: reglas.CALIDADES,
    tiposAsignacion: reglas.TIPOS_ASIGNACION,
    motivosSalida: reglas.MOTIVOS_SALIDA,
    /** Quién recibe las devoluciones (para mostrarlo antes de confirmar). */
    encargadoDevolucionId: (await buscarEncargado())?.id ?? null,
  };
}

// ── Activos: listado y consulta ──────────────────────────────────────

function inicioDia(valor) {
  const fecha = new Date(`${valor}T00:00:00-04:00`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor) || !Number.isFinite(+fecha) || fecha.toISOString().slice(0, 10) !== valor) {
    throw new ApiError(400, 'fecha_invalida', 'Indique una fecha válida.');
  }
  return fecha;
}

function construirFiltro(q = {}, { custodioId, excluirBaja, alcance } = {}) {
  const where = {};
  const and = [];
  if (q.estado) where.estado = String(q.estado);
  else if (excluirBaja) where.estado = { not: ESTADOS.BAJA };
  if (q.calidad) where.calidad = String(q.calidad);
  if (q.categoriaId) where.categoriaId = Number(q.categoriaId);
  if (q.zonaId) where.zonaId = Number(q.zonaId);
  if (q.asignables === '1') and.push({ estado: { notIn: [ESTADOS.BAJA, ESTADOS.EN_SALIDA] } });
  if (q.desde || q.hasta) {
    const campo = q.tipoFecha === 'baja' ? 'fechaBaja' : q.tipoFecha === 'transferencia' ? 'fechaTransferencia' : 'fechaAlta';
    const rango = {};
    if (q.desde) rango.gte = inicioDia(q.desde);
    if (q.hasta) rango.lt = new Date(+inicioDia(q.hasta) + 86400000);
    if (rango.gte >= rango.lt) throw new ApiError(400, 'rango_invalido', 'La fecha inicial supera la final.');
    where[campo] = rango;
  }
  if (alcance) {
    // Con zonas asignadas sólo se listan las propias; pedir una zona ajena es un error, no una lista vacía.
    if (q.zonaId) zonas.exigir(alcance, Number(q.zonaId));
    else where.zonaId = { in: alcance.zonaIds };
  }

  const cid = custodioId ?? (q.custodioId ? Number(q.custodioId) : null);
  if (cid) and.push({ asignaciones: { some: { fechaDevolucion: null, custodioId: cid } } });
  if (q.areaId) and.push({ asignaciones: { some: { fechaDevolucion: null, custodio: { areaId: Number(q.areaId) } } } });
  if (q.sinCustodio === '1' || q.sinCustodio === true) {
    and.push({ estado: { in: reglas.ESTADOS_CON_CUSTODIO }, asignaciones: { none: { fechaDevolucion: null } } });
  }

  if (q.q && String(q.q).trim()) {
    const contiene = { contains: String(q.q).trim(), mode: 'insensitive' };
    const fechas = [];
    const dia = contiene.contains.replace(/^(\d{2})\/(\d{2})\/(\d{4})$/, '$3-$2-$1');
    if (/^\d{4}-\d{2}-\d{2}$/.test(dia) && Number.isFinite(Date.parse(dia)) && new Date(dia).toISOString().startsWith(dia)) {
      const inicio = inicioDia(dia);
      const rango = { gte: inicio, lt: new Date(+inicio + 86400000) };
      fechas.push({ fechaAlta: rango }, { fechaTransferencia: rango }, { fechaBaja: rango });
    }
    and.push({
      OR: [
        ...fechas,
        { codigo: contiene },
        { nombre: contiene },
        { calidad: contiene },
        { estado: contiene },
        { descripcion: contiene },
        { serie: contiene },
        { marca: contiene },
        { modelo: contiene },
        { motivoBaja: contiene },
        { categoria: { nombre: contiene } },
        { zona: { nombre: contiene } },
        {
          asignaciones: {
            some: {
              fechaDevolucion: null,
              custodio: { OR: [{ nombre: contiene }, { apellido: contiene }, { ci: contiene }, { area: { nombre: contiene } }] },
            },
          },
        },
      ],
    });
  }
  if (and.length) where.AND = and;
  return where;
}

async function listar(query = {}, opciones = {}) {
  const porPagina = Math.min(Math.max(Number(query.porPagina) || 20, 1), 200);
  const pagina = Math.max(Number(query.pagina) || 1, 1);
  const alcance = opciones.alcance !== undefined ? opciones.alcance : await zonas.alcanceDe(opciones.usuario);
  const where = construirFiltro(query, { ...opciones, alcance });
  const portadas = new Map();
  if (query.fotos === 'con' || query.fotos === 'sin') {
    const grupos = await prisma.archivoAdjunto.groupBy({
      by: ['entidadId'], where: { entidadTipo: ENTIDAD_FOTO }, _min: { id: true },
    });
    for (const g of grupos) portadas.set(g.entidadId, g._min.id);
    where.id = { [query.fotos === 'con' ? 'in' : 'notIn']: [...portadas.keys()] };
  }
  const [total, registros] = await Promise.all([
    prisma.activoFijo.count({ where }),
    prisma.activoFijo.findMany({
      where,
      include: INCLUDE_LISTADO,
      orderBy: query.estado === ESTADOS.BAJA ? [{ fechaBaja: 'desc' }, { id: 'desc' }] : [{ codigo: 'asc' }],
      skip: (pagina - 1) * porPagina,
      take: porPagina,
    }),
  ]);
  const items = registros.map(a => ({ ...mapActivo(a), fotoId: portadas.get(a.id) }));
  return { items, total, pagina, porPagina };
}

/** Los activos a cargo del usuario que inició sesión (rol custodio). */
async function listarMisActivos(usuarioId, query = {}, usuario) {
  const custodio = await prisma.activoCustodio.findUnique({ where: { usuarioId: Number(usuarioId) }, include: { area: true } });
  if (!custodio) return { items: [], total: 0, pagina: 1, porPagina: 20, custodio: null };
  const resultado = await listar({ ...query, estado: undefined }, { usuario, custodioId: custodio.id, excluirBaja: true });
  return { ...resultado, custodio: mapCustodio(custodio) };
}

async function obtener(id, { usuario } = {}) {
  const activo = await prisma.activoFijo.findUnique({
    where: { id: Number(id) },
    include: {
      ...INCLUDE_LISTADO,
      asignaciones: {
        orderBy: { id: 'desc' },
        include: { custodio: { include: { area: true } } },
      },
      salidas: { orderBy: { id: 'desc' } },
    },
  });
  if (!activo) throw new ApiError(404, 'activo_no_encontrado', 'El activo no existe');
  zonas.exigir(await zonas.alcanceDe(usuario), activo.zonaId);

  const vigente = activo.asignaciones.find((a) => !a.fechaDevolucion) ?? null;

  if (usuario && usuario.rolCodigo === reglas.ROL_CUSTODIO) {
    const custodio = await prisma.activoCustodio.findUnique({ where: { usuarioId: Number(usuario.id) } });
    if (activo.estado === ESTADOS.BAJA || !custodio || !vigente || vigente.custodioId !== custodio.id) {
      throw new ApiError(403, 'no_autorizado', 'Este activo no está a su cargo');
    }
  }

  const base = mapActivo({ ...activo, asignaciones: vigente ? [vigente] : [] });
  return {
    ...base,
    asignaciones: activo.asignaciones.map(mapAsignacion),
    salidas: activo.salidas.map((s) => mapSalida({ ...s, activo })),
  };
}

// ── Activos: escritura ───────────────────────────────────────────────

async function buscarCustodioDeAlta(custodioId) {
  if (custodioId) {
    const c = await prisma.activoCustodio.findUnique({ where: { id: Number(custodioId) } });
    if (!c || !c.activo) throw new ApiError(400, 'custodio_invalido', 'El custodio indicado no existe o está inactivo');
    return c;
  }
  return prisma.activoCustodio.findFirst({
    where: { activo: true, area: { nombre: { equals: reglas.AREA_ALTA_AUTOMATICA, mode: 'insensitive' } } },
    orderBy: { id: 'asc' },
  });
}

/**
 * Da de alta un activo. Igual que en SIACFI queda NUEVA_ADQUISICION y se asigna al
 * área ACTIVOS FIJOS; aquí además se puede indicar otro custodio con `custodioId`.
 */
async function crear(datos, { usuarioId } = {}) {
  const errores = reglas.validarActivo(datos);
  if (errores.length) throw new ApiError(400, 'datos_invalidos', errores.join('; '));

  const codigo = String(datos.codigo).trim();
  const custodio = await buscarCustodioDeAlta(datos.custodioId);
  const ahora = new Date();

  const creado = await conservandoUnicidad(
    () =>
      prisma.$transaction(async (tx) => {
        const activo = await tx.activoFijo.create({
          data: {
            codigo,
            nombre: String(datos.nombre).trim(),
            marca: limpio(datos.marca) ?? null,
            modelo: limpio(datos.modelo) ?? null,
            serie: limpio(datos.serie) ?? null,
            calidad: datos.calidad ?? 'REGULAR',
            descripcion: limpio(datos.descripcion) ?? null,
            categoriaId: Number(datos.categoriaId),
            zonaId: Number(datos.zonaId),
            estado: ESTADOS.NUEVA_ADQUISICION,
            fechaAlta: ahora,
            fechaTransferencia: ahora,
          },
        });
        if (custodio) {
          await tx.activoAsignacion.create({
            data: {
              activoId: activo.id,
              custodioId: custodio.id,
              tipo: ESTADOS.NUEVA_ADQUISICION,
              observaciones: 'Asignación automática por alta de nuevo activo',
              fechaAsignacion: ahora,
              usuarioId: usuarioId ?? null,
            },
          });
        }
        return activo;
      }),
    `Ya existe un activo con el código ${codigo}`,
  );

  const activo = mapActivo(await cargarActivo(creado.id));
  return {
    activo,
    advertencia: custodio
      ? null
      : `Activo registrado sin custodio: no hay custodios activos en el área ${reglas.AREA_ALTA_AUTOMATICA}. Asígnelo manualmente.`,
  };
}

async function actualizar(id, datos) {
  const existente = await cargarActivo(id);
  if (!reglas.puedeEditarse(existente.estado)) {
    throw new ApiError(409, 'estado_invalido', 'Un activo dado de baja no se puede modificar');
  }
  const errores = reglas.validarActivo(datos, { parcial: true });
  if (errores.length) throw new ApiError(400, 'datos_invalidos', errores.join('; '));

  const data = {};
  if (datos.codigo !== undefined) {
    const codigo = limpio(datos.codigo);
    if (!codigo) throw new ApiError(400, 'datos_invalidos', 'codigo no puede quedar vacío');
    data.codigo = codigo;
  }
  if (datos.nombre !== undefined) {
    const nombre = limpio(datos.nombre);
    if (!nombre) throw new ApiError(400, 'datos_invalidos', 'nombre no puede quedar vacío');
    data.nombre = nombre;
  }
  for (const campo of ['marca', 'modelo', 'serie', 'descripcion']) {
    if (datos[campo] !== undefined) data[campo] = limpio(datos[campo]);
  }
  if (datos.calidad !== undefined) data.calidad = datos.calidad;
  if (datos.categoriaId !== undefined) data.categoriaId = Number(datos.categoriaId);
  if (datos.zonaId !== undefined) data.zonaId = Number(datos.zonaId);

  await conservandoUnicidad(
    () => actualizarSinMovimiento(prisma, existente, data),
    'Ya existe otro activo con ese código',
  );
  return mapActivo(await cargarActivo(existente.id));
}

/** Sólo se borra un activo recién creado: sin salidas y con a lo sumo su asignación de alta. */
async function eliminar(id) {
  const activo = await cargarActivo(id);
  const [asignaciones, salidas] = await Promise.all([
    prisma.activoAsignacion.count({ where: { activoId: activo.id } }),
    prisma.activoSalida.count({ where: { activoId: activo.id } }),
  ]);
  if (salidas > 0 || asignaciones > 1) {
    throw new ApiError(409, 'en_uso', 'El activo tiene historial: en lugar de eliminarlo, désele de baja');
  }
  await prisma.$transaction(async (tx) => {
    await tx.activoAsignacion.deleteMany({ where: { activoId: activo.id } });
    await tx.activoFijo.delete({ where: { id: activo.id } });
  });
}

/** «Nombre - ÁREA», como guardaba SIACFI al anotar quién tenía el activo antes. */
// Un cambio concurrente de zona, estado o custodia invalida la operación y su acta.
async function actualizarSinMovimiento(db, activo, data) {
  const { id, estado, zonaId, fechaTransferencia } = activo;
  try {
    return await db.activoFijo.update({ where: { id, estado, zonaId, fechaTransferencia }, data });
  } catch (error) {
    if (error.code === 'P2025') throw new ApiError(409, 'activo_modificado', 'El activo cambió durante la operación. Actualice el listado y vuelva a intentarlo.');
    throw error;
  }
}

function etiquetaCustodio(c) {
  return [nombreCompleto(c), c.area?.nombre].filter(Boolean).join(' - ');
}

/** Quien recibe las devoluciones: el indicado (debe ser de Activos Fijos) o el que elige `reglas.elegirEncargado`. */
async function buscarEncargado(encargadoId) {
  if (encargadoId) {
    const c = await prisma.activoCustodio.findUnique({ where: { id: Number(encargadoId) }, include: { area: true } });
    if (!c || !c.activo || !reglas.esAreaActivosFijos(c.area?.nombre)) {
      throw new ApiError(400, 'encargado_invalido', 'El encargado debe ser un custodio activo del área ACTIVOS FIJOS');
    }
    return c;
  }
  const candidatos = await prisma.activoCustodio.findMany({
    where: { activo: true, area: { nombre: { equals: reglas.AREA_ALTA_AUTOMATICA, mode: 'insensitive' } } },
    include: { area: true },
    orderBy: { id: 'asc' },
  });
  return reglas.elegirEncargado(candidatos ?? []);
}

function mapDevolucion(activo, de, encargado) {
  return { activoId: activo.id, codigo: activo.codigo, de: mapCustodio(de), a: mapCustodio(encargado) };
}

/**
 * Cierra la custodia vigente (si hay) y abre una nueva, todo dentro de `tx`.
 *
 * Si el activo lo tenía alguien que no es de Activos Fijos, antes de pasar al nuevo custodio se registra su
 * DEVOLUCIÓN al encargado de Activos Fijos (fila `tipo = DEVOLUCION`, abierta y cerrada en el mismo instante):
 * así el historial dice «A devolvió → Activos Fijos → B recibió» y se pueden emitir las dos actas.
 * Devuelve la devolución hecha (o null).
 */
async function asignarDentro(tx, activo, custodio, { tipo, observaciones, fecha, usuarioId, encargado }) {
  await actualizarSinMovimiento(tx, activo, { estado: tipo, fechaTransferencia: fecha });
  const vigente = activo.asignaciones?.[0] ?? null;
  let custodioAnterior = null;
  let devolucion = null;
  if (vigente) {
    await tx.activoAsignacion.update({ where: { id: vigente.id }, data: { fechaDevolucion: fecha } });
    const previo = vigente.custodio;
    const etiquetaPrevio = previo ? etiquetaCustodio(previo) : null;
    if (encargado && previo && reglas.requiereDevolucion(previo, custodio)) {
      await tx.activoAsignacion.create({
        data: {
          activoId: activo.id,
          custodioId: encargado.id,
          custodioAnterior: etiquetaPrevio,
          tipo: reglas.TIPO_DEVOLUCION,
          observaciones: null,
          fechaAsignacion: fecha,
          fechaDevolucion: fecha,
          usuarioId: usuarioId ?? null,
        },
      });
      custodioAnterior = etiquetaCustodio(encargado);
      devolucion = mapDevolucion(activo, previo, encargado);
    } else {
      custodioAnterior = etiquetaPrevio;
    }
  }
  await tx.activoAsignacion.create({
    data: {
      activoId: activo.id,
      custodioId: custodio.id,
      custodioAnterior,
      tipo,
      observaciones: limpio(observaciones) ?? null,
      fechaAsignacion: fecha,
      usuarioId: usuarioId ?? null,
    },
  });
  return devolucion;
}

function validarAsignacion({ custodioId, tipo }) {
  if (!custodioId) throw new ApiError(400, 'datos_invalidos', 'custodioId es requerido');
  if (!reglas.TIPOS_ASIGNACION.includes(tipo)) {
    throw new ApiError(400, 'datos_invalidos', `tipo debe ser uno de: ${reglas.TIPOS_ASIGNACION.join(', ')}`);
  }
}

async function cargarCustodioActivo(custodioId) {
  const custodio = await prisma.activoCustodio.findUnique({ where: { id: Number(custodioId) }, include: { area: true } });
  if (!custodio || !custodio.activo) throw new ApiError(400, 'custodio_invalido', 'El custodio indicado no existe o está inactivo');
  return custodio;
}

const AVISO_SIN_ENCARGADO =
  'No hay custodios activos en el área ACTIVOS FIJOS: se transfirió sin la devolución intermedia. Registre un encargado para que las devoluciones queden documentadas.';

async function asignar(id, datos, { usuarioId } = {}) {
  validarAsignacion(datos);
  const activo = await cargarActivo(id);
  if (!reglas.puedeAsignar(activo.estado)) {
    throw new ApiError(409, 'estado_invalido', `No se puede asignar un activo en estado ${activo.estado}`);
  }
  const custodio = await cargarCustodioActivo(datos.custodioId);
  const fecha = aFechaHora(datos.fechaAsignacion);
  const hayQueDevolver = reglas.requiereDevolucion(activo.asignaciones?.[0]?.custodio, custodio);
  const encargado = hayQueDevolver ? await buscarEncargado(datos.encargadoId) : null;
  const devolucion = await prisma.$transaction((tx) =>
    asignarDentro(tx, activo, custodio, { tipo: datos.tipo, observaciones: datos.observaciones, fecha, usuarioId, encargado }),
  );
  return {
    ...mapActivo(await cargarActivo(activo.id)),
    devolucion,
    advertencia: hayQueDevolver && !encargado ? AVISO_SIN_ENCARGADO : null,
  };
}

/** Asigna varios activos a un mismo custodio; los que no se pueden asignar se devuelven aparte. */
async function asignarMultiple(datos, { usuarioId, usuario } = {}) {
  validarAsignacion(datos);
  const ids = [...new Set((datos.activoIds || []).map(Number).filter(Boolean))];
  if (ids.length === 0) throw new ApiError(400, 'datos_invalidos', 'activoIds debe tener al menos un activo');
  if (ids.length > 500) throw new ApiError(400, 'datos_invalidos', 'Máximo 500 activos por operación');

  const custodio = await cargarCustodioActivo(datos.custodioId);
  const activos = await prisma.activoFijo.findMany({ where: { id: { in: ids } }, include: INCLUDE_LISTADO });
  const porId = new Map(activos.map((a) => [a.id, a]));
  const fecha = aFechaHora(datos.fechaAsignacion);

  const alcance = await zonas.alcanceDe(usuario);
  const omitidos = [];
  const validos = [];
  for (const id of ids) {
    const a = porId.get(id);
    if (!a) omitidos.push({ id, codigo: null, motivo: 'No existe' });
    else if (!zonas.permite(alcance, a.zonaId)) omitidos.push({ id, codigo: null, motivo: 'Es de una zona a la que no tiene acceso' });
    else if (!reglas.puedeAsignar(a.estado)) omitidos.push({ id, codigo: a.codigo, motivo: `Está en estado ${a.estado}` });
    else validos.push(a);
  }

  const hayQueDevolver = validos.some((a) => reglas.requiereDevolucion(a.asignaciones?.[0]?.custodio, custodio));
  const encargado = hayQueDevolver ? await buscarEncargado(datos.encargadoId) : null;

  const devoluciones = [];
  await prisma.$transaction(async (tx) => {
    for (const a of validos.sort((a, b) => a.id - b.id)) {
      const d = await asignarDentro(tx, a, custodio, { tipo: datos.tipo, observaciones: datos.observaciones, fecha, usuarioId, encargado });
      if (d) devoluciones.push(d);
    }
  }, { timeout: 60000 });

  return {
    asignados: validos.length,
    omitidos,
    devoluciones,
    advertencia: hayQueDevolver && !encargado ? AVISO_SIN_ENCARGADO : null,
  };
}

/**
 * Devolución explícita (el botón «Devolver» de SIACFI): el custodio vigente entrega el activo y pasa al
 * encargado de Activos Fijos con estado DEVUELTO, a la espera de una nueva asignación.
 */
async function devolver(id, datos = {}, { usuarioId } = {}) {
  const activo = await cargarActivo(id);
  if (!reglas.puedeAsignar(activo.estado)) {
    throw new ApiError(409, 'estado_invalido', `No se puede devolver un activo en estado ${activo.estado}`);
  }
  const vigente = activo.asignaciones?.[0] ?? null;
  if (!vigente) throw new ApiError(409, 'sin_custodio', 'El activo no tiene custodio vigente: no hay nada que devolver');
  if (reglas.esAreaActivosFijos(vigente.custodio?.area?.nombre)) {
    throw new ApiError(409, 'ya_devuelto', 'El activo ya está a cargo de Activos Fijos');
  }
  const encargado = await buscarEncargado(datos.encargadoId);
  if (!encargado) {
    throw new ApiError(409, 'sin_encargado', 'No hay custodios activos en el área ACTIVOS FIJOS para recibir la devolución');
  }
  const fecha = aFechaHora(datos.fecha);
  await prisma.$transaction(async (tx) => {
    await actualizarSinMovimiento(tx, activo, { estado: ESTADOS.DEVUELTO, fechaTransferencia: fecha });
    await tx.activoAsignacion.update({ where: { id: vigente.id }, data: { fechaDevolucion: fecha } });
    await tx.activoAsignacion.create({
      data: {
        activoId: activo.id,
        custodioId: encargado.id,
        custodioAnterior: etiquetaCustodio(vigente.custodio),
        tipo: reglas.TIPO_DEVOLUCION,
        observaciones: limpio(datos.observaciones) ?? null,
        fechaAsignacion: fecha,
        usuarioId: usuarioId ?? null,
      },
    });
  });
  return { ...mapActivo(await cargarActivo(activo.id)), devolucion: mapDevolucion(activo, vigente.custodio, encargado) };
}

async function registrarSalida(id, datos, { usuarioId } = {}) {
  if (!reglas.MOTIVOS_SALIDA.includes(datos.motivo)) {
    throw new ApiError(400, 'datos_invalidos', `motivo debe ser uno de: ${reglas.MOTIVOS_SALIDA.join(', ')}`);
  }
  const destino = limpio(datos.destino);
  if (!destino) throw new ApiError(400, 'datos_invalidos', 'destino es requerido');

  const activo = await cargarActivo(id);
  if (!reglas.puedeSalir(activo.estado)) {
    throw new ApiError(409, 'estado_invalido', `No se puede registrar la salida de un activo en estado ${activo.estado}`);
  }
  const registradoPor = await nombreDeUsuario(usuarioId);
  const ahora = new Date();

  // El custodio no cambia: el activo sale, pero sigue a cargo de quien lo tenía.
  const salida = await prisma.$transaction(async (tx) => {
    await actualizarSinMovimiento(tx, activo, { estado: ESTADOS.EN_SALIDA });
    const creada = await tx.activoSalida.create({
      data: {
        activoId: activo.id,
        motivo: datos.motivo,
        destino,
        fechaSalida: ahora,
        fechaRetornoEstimada: aFechaSola(datos.fechaRetornoEstimada),
        estadoAnterior: activo.estado,
        observaciones: limpio(datos.observaciones) ?? null,
        registradoPor,
        usuarioId: usuarioId ?? null,
      },
    });
    return creada;
  });
  return mapSalida({ ...salida, activo });
}

async function registrarRetorno(salidaId) {
  const salida = await prisma.activoSalida.findUnique({ where: { id: Number(salidaId) }, include: { activo: { include: INCLUDE_LISTADO } } });
  if (!salida) throw new ApiError(404, 'salida_no_encontrada', 'La salida no existe');
  if (salida.fechaRetornoReal) throw new ApiError(409, 'estado_invalido', 'El retorno de esta salida ya fue registrado');

  const ahora = new Date();
  const restaurar = reglas.estadoTrasRetorno(salida.estadoAnterior);
  const actualizada = await prisma.$transaction(async (tx) => {
    const s = await tx.activoSalida.update({ where: { id: salida.id, fechaRetornoReal: null }, data: { fechaRetornoReal: ahora } });
    await tx.activoFijo.update({ where: { id: salida.activoId }, data: { estado: restaurar } });
    return s;
  });
  return mapSalida({ ...actualizada, activo: salida.activo });
}

async function listarSalidas(query = {}, { usuario } = {}) {
  const { estado = 'abiertas', pagina = 1, porPagina = 50 } = query;
  const alcance = await zonas.alcanceDe(usuario);
  const hoy = new Date();
  const where = {
    ...(estado === 'abiertas' ? { fechaRetornoReal: null } : estado === 'cerradas' ? { fechaRetornoReal: { not: null } } : {}),
    ...(estado === 'vencidas' ? { fechaRetornoReal: null, fechaRetornoEstimada: { lt: reglas.diaBolivia(hoy) } } : {}),
    ...(alcance ? { activo: { zonaId: { in: alcance.zonaIds } } } : {}),
  };
  if (limpio(query.q)) {
    const contiene = { contains: limpio(query.q), mode: 'insensitive' };
    // Acotar la búsqueda por custodio al período en que tenía el bien.
    const periodos = await prisma.activoAsignacion.findMany({
      where: {
        activo: { ...where.activo, salidas: { some: {} } },
        custodio: { OR: [{ nombre: contiene }, { apellido: contiene }, { ci: contiene }] },
      },
      select: { activoId: true, fechaAsignacion: true, fechaDevolucion: true },
    });
    where.OR = [
      { destino: contiene }, { registradoPor: contiene }, { motivo: contiene },
      { activo: { OR: [{ codigo: contiene }, { nombre: contiene }, { serie: contiene }] } },
      ...periodos.map(a => ({ activoId: a.activoId, fechaSalida: { gte: a.fechaAsignacion, lt: a.fechaDevolucion ?? undefined } })),
    ];
  }
  const take = Math.min(Math.max(Number(porPagina) || 50, 1), 200);
  const skip = (Math.max(Number(pagina) || 1, 1) - 1) * take;
  const [total, registros] = await Promise.all([
    prisma.activoSalida.count({ where }),
    prisma.activoSalida.findMany({
      where,
      include: { activo: { include: { asignaciones: { orderBy: { id: 'desc' }, include: INCLUDE_VIGENTE.include } } } },
      orderBy: [{ fechaSalida: 'desc' }, { id: 'desc' }],
      skip,
      take,
    }),
  ]);
  return { items: registros.map((s) => mapSalida(s, hoy)), total };
}

async function darDeBaja(id, datos = {}) {
  const activo = await cargarActivo(id);
  if (!reglas.puedeDarseDeBaja(activo.estado)) {
    const motivo = activo.estado === ESTADOS.BAJA ? 'ya está dado de baja' : 'está fuera de la institución: registre primero su retorno';
    throw new ApiError(409, 'estado_invalido', `No se puede dar de baja: el activo ${motivo}`);
  }
  await actualizarSinMovimiento(prisma, activo, {
    estado: ESTADOS.BAJA, fechaBaja: new Date(), motivoBaja: limpio(datos.motivo) ?? null,
  });
  return mapActivo(await cargarActivo(activo.id));
}

// ── Fotos ────────────────────────────────────────────────────────────
//
// Se guardan como archivos adjuntos (entidadTipo = 'activo_fijo'), así que usan el
// mismo almacén de INTEGRA. Aquí sólo se añade el control de acceso por rol.

const ENTIDAD_FOTO = 'activo_fijo';
const MIME_FOTOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_FOTOS_POR_ACTIVO = 10;

/** Un custodio sólo accede a las fotos de los activos que tiene a su cargo. */
async function verificarAccesoActivo(activoId, usuario) {
  const activo = await prisma.activoFijo.findUnique({
    where: { id: Number(activoId) },
    include: { asignaciones: INCLUDE_VIGENTE },
  });
  if (!activo) throw new ApiError(404, 'activo_no_encontrado', 'El activo no existe');
  zonas.exigir(await zonas.alcanceDe(usuario), activo.zonaId);
  if (usuario && usuario.rolCodigo === reglas.ROL_CUSTODIO) {
    const custodio = await prisma.activoCustodio.findUnique({ where: { usuarioId: Number(usuario.id) } });
    const vigente = activo.asignaciones[0];
    if (activo.estado === ESTADOS.BAJA || !custodio || !vigente || vigente.custodioId !== custodio.id) {
      throw new ApiError(403, 'no_autorizado', 'Este activo no está a su cargo');
    }
  }
  return activo;
}

async function listarFotos(activoId, { usuario } = {}) {
  await verificarAccesoActivo(activoId, usuario);
  return archivos.listar({ entidadTipo: ENTIDAD_FOTO, entidadId: activoId }, true);
}

/** `archivo` es el que deja multer; si se rechaza, se borra del disco para no dejar huérfanos. */
async function subirFoto(activoId, archivo, { usuarioId } = {}) {
  const descartar = () => archivo?.path && require('fs').promises.unlink(archivo.path).catch(() => {});
  try {
    if (!archivo) throw new ApiError(400, 'datos_invalidos', 'Falta la imagen (campo "file")');
    if (!MIME_FOTOS.includes(archivo.mimetype)) {
      throw new ApiError(400, 'datos_invalidos', 'La foto debe ser JPG, PNG, GIF o WEBP');
    }
    const activo = await prisma.activoFijo.findUnique({ where: { id: Number(activoId) } });
    if (!activo) throw new ApiError(404, 'activo_no_encontrado', 'El activo no existe');
    const existentes = await prisma.archivoAdjunto.count({ where: { entidadTipo: ENTIDAD_FOTO, entidadId: activo.id } });
    if (existentes >= MAX_FOTOS_POR_ACTIVO) {
      throw new ApiError(409, 'limite', `Un activo admite hasta ${MAX_FOTOS_POR_ACTIVO} fotos`);
    }
    return await archivos.subir({ entidadTipo: ENTIDAD_FOTO, entidadId: activo.id, subidoPor: usuarioId, archivo }, true);
  } catch (err) {
    await descartar();
    throw err;
  }
}

async function cargarFoto(fotoId) {
  const foto = await prisma.archivoAdjunto.findUnique({ where: { id: Number(fotoId) } });
  if (!foto || foto.entidadTipo !== ENTIDAD_FOTO) throw new ApiError(404, 'foto_no_encontrada', 'La foto no existe');
  return foto;
}

async function obtenerFoto(fotoId, { usuario } = {}) {
  const foto = await cargarFoto(fotoId);
  await verificarAccesoActivo(foto.entidadId, usuario);
  return archivos.obtenerRuta(foto.id, true);
}

async function eliminarFoto(fotoId) {
  const foto = await cargarFoto(fotoId);
  await archivos.eliminar(foto.id, true);
}

// ── Resumen y reportes ───────────────────────────────────────────────

async function resumen({ usuario } = {}) {
  // Con zonas asignadas, todo el resumen (conteos, salidas, pendientes) se calcula sólo sobre ellas.
  const alcance = await zonas.alcanceDe(usuario);
  const deZonas = alcance ? { zonaId: { in: alcance.zonaIds } } : {};
  const [porEstado, porCalidad, porCategoria, porZona, categorias, catalogoZonas, salidasAbiertas, sinCustodio, recientes, custodiosActivos, usuarios] = await Promise.all([
    prisma.activoFijo.groupBy({ by: ['estado'], where: deZonas, _count: { _all: true } }),
    prisma.activoFijo.groupBy({ by: ['calidad'], where: { ...deZonas, estado: { not: ESTADOS.BAJA } }, _count: { _all: true } }),
    prisma.activoFijo.groupBy({ by: ['categoriaId'], where: { ...deZonas, estado: { not: ESTADOS.BAJA } }, _count: { _all: true } }),
    prisma.activoFijo.groupBy({ by: ['zonaId'], where: { ...deZonas, estado: { not: ESTADOS.BAJA } }, _count: { _all: true } }),
    prisma.activoCategoria.findMany(),
    prisma.activoZona.findMany(),
    prisma.activoSalida.findMany({ where: { fechaRetornoReal: null, ...(alcance ? { activo: deZonas } : {}) } }),
    prisma.activoFijo.count({
      where: { ...deZonas, estado: { in: reglas.ESTADOS_CON_CUSTODIO }, asignaciones: { none: { fechaDevolucion: null } } },
    }),
    prisma.activoFijo.findMany({
      where: deZonas, take: 5, orderBy: [{ fechaAlta: 'desc' }, { id: 'desc' }],
      select: { id: true, codigo: true, nombre: true, fechaAlta: true },
    }),
    prisma.activoCustodio.count({ where: { activo: true } }),
    usuario?.rolCodigo === 'admin' ? prisma.usuario.count({ where: { estado: 'activo' } }) : undefined,
  ]);

  const conteo = (grupos, clave) => Object.fromEntries(grupos.map((g) => [g[clave], g._count._all]));
  const estados = conteo(porEstado, 'estado');
  const total = Object.values(estados).reduce((s, n) => s + n, 0);
  const nombre = (lista, id) => lista.find((x) => x.id === id)?.nombre ?? 'SIN DEFINIR';
  const hoy = new Date();

  return {
    total,
    vigentes: total - (estados[ESTADOS.BAJA] ?? 0),
    porEstado: estados,
    porCalidad: conteo(porCalidad, 'calidad'),
    porCategoria: porCategoria
      .map((g) => ({ categoriaId: g.categoriaId, nombre: nombre(categorias, g.categoriaId), cantidad: g._count._all }))
      .sort((a, b) => b.cantidad - a.cantidad),
    porZona: porZona
      .map((g) => ({ zonaId: g.zonaId, nombre: nombre(catalogoZonas, g.zonaId), cantidad: g._count._all }))
      .sort((a, b) => b.cantidad - a.cantidad),
    salidasAbiertas: salidasAbiertas.length,
    salidasVencidas: salidasAbiertas.filter((s) => reglas.salidaVencida(s, hoy)).length,
    sinCustodio,
    recientes, custodiosActivos, usuarios, categorias: categorias.length,
  };
}

/** Activos vigentes agrupados por área del custodio (el «reporte de grupos» de SIACFI). */
async function reportePorArea({ usuario } = {}) {
  const alcance = await zonas.alcanceDe(usuario);
  const vigentes = await prisma.activoAsignacion.findMany({
    where: { fechaDevolucion: null, activo: { estado: { not: ESTADOS.BAJA }, ...(alcance ? { zonaId: { in: alcance.zonaIds } } : {}) } },
    select: { custodio: { select: { area: { select: { id: true, nombre: true } } } } },
  });
  const mapa = new Map();
  for (const v of vigentes) {
    const area = v.custodio?.area;
    const clave = area?.id ?? 0;
    const previo = mapa.get(clave) ?? { areaId: area?.id ?? null, nombre: area?.nombre ?? 'SIN ÁREA', cantidad: 0 };
    previo.cantidad += 1;
    mapa.set(clave, previo);
  }
  return [...mapa.values()].sort((a, b) => b.cantidad - a.cantidad);
}

// ── Zonas: comprobaciones previas de las rutas de escritura ──────────

/** 403 si el usuario tiene zonas asignadas y el activo es de otra. 404 si el activo no existe. */
async function exigirZonaDeActivo(activoId, usuario) {
  const alcance = await zonas.alcanceDe(usuario);
  const activo = await prisma.activoFijo.findUnique({ where: { id: Number(activoId) }, select: { zonaId: true } });
  if (!activo) throw new ApiError(404, 'activo_no_encontrado', 'El activo no existe');
  zonas.exigir(alcance, activo.zonaId);
}

async function exigirZonaDeSalida(salidaId, usuario) {
  const alcance = await zonas.alcanceDe(usuario);
  const salida = await prisma.activoSalida.findUnique({ where: { id: Number(salidaId) }, select: { activo: { select: { zonaId: true } } } });
  if (!salida) throw new ApiError(404, 'salida_no_encontrada', 'La salida no existe');
  zonas.exigir(alcance, salida.activo?.zonaId);
}

async function exigirZonaDeFoto(fotoId, usuario) {
  const alcance = await zonas.alcanceDe(usuario);
  const foto = await cargarFoto(fotoId);
  await exigirZonaDeActivo(foto.entidadId, usuario);
}

/** La zona que se le pone a un activo (alta o cambio) debe ser una de las del usuario. */
async function exigirZonaPermitida(zonaId, usuario) {
  if (zonaId === undefined || zonaId === null || zonaId === '') return;
  zonas.exigir(await zonas.alcanceDe(usuario), Number(zonaId));
}

module.exports = {
  exigirZonaDeActivo,
  exigirZonaDeSalida,
  exigirZonaDeFoto,
  exigirZonaPermitida,
  // catálogos
  obtenerCatalogo,
  listarCatalogo,
  crearCatalogo,
  actualizarCatalogo,
  eliminarCatalogo,
  // custodios
  listarCustodios,
  crearCustodio,
  actualizarCustodio,
  eliminarCustodio,
  // activos
  listar,
  listarMisActivos,
  obtener,
  crear,
  actualizar,
  eliminar,
  asignar,
  asignarMultiple,
  devolver,
  registrarSalida,
  registrarRetorno,
  listarSalidas,
  darDeBaja,
  // fotos
  listarFotos,
  subirFoto,
  obtenerFoto,
  eliminarFoto,
  // reportes
  resumen,
  reportePorArea,
};
