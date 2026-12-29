const c = require('./comun');
const { FUNCIONES, RUTA_MODULO } = require('./acceso');
const { prisma } = c;

// ── Funciones de las personas ────────────────────────────────────

async function listarFunciones() {
  const [usuarios, asignadas] = await Promise.all([
    prisma.usuario.findMany({
      where: { estado: 'activo' }, orderBy: [{ nombre: 'asc' }, { apellido: 'asc' }],
      select: { id: true, nombre: true, apellido: true, usuario: true, cargo: true, rol: { select: { nombre: true } } },
    }),
    prisma.mdtFuncion.findMany(),
  ]);
  const porUsuario = new Map(asignadas.map((f) => [f.usuarioId, f.funcion]));
  return {
    funciones: Object.entries(FUNCIONES).map(([codigo, nombre]) => ({ codigo, nombre })),
    personas: usuarios.map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim(), usuario: u.usuario, cargo: u.cargo, rol: u.rol.nombre, funcion: porUsuario.get(u.id) ?? null })),
  };
}

/**
 * Dar una función también da acceso al módulo; quitarla retira ese acceso (salvo el que tenga por su rol).
 * El acceso al módulo es por persona, no por sucursal: quitarla aquí también lo retira si tenía función en otra sucursal.
 */
async function asignarFuncion(usuarioId, { funcion } = {}, autor) {
  const id = c.leerId(usuarioId);
  const elegida = funcion || null;
  if (elegida && !Object.hasOwn(FUNCIONES, elegida)) throw c.invalido('Selecciona una función válida.');
  await prisma.$transaction(async (tx) => {
    const persona = await tx.usuario.findUnique({ where: { id }, select: { nombre: true, apellido: true, rol: { select: { codigo: true } } } });
    if (!persona) throw c.noExiste('La cuenta no existe.');
    const previa = await tx.mdtFuncion.findFirst({ where: { usuarioId: id } });
    if (!elegida) await tx.mdtFuncion.deleteMany({ where: { usuarioId: id } });
    else if (previa) await tx.mdtFuncion.update({ where: { id: previa.id }, data: { funcion: elegida } });
    else await tx.mdtFuncion.create({ data: { usuarioId: id, funcion: elegida } });
    // Los administradores ya ven el módulo por su rol.
    if (persona.rol.codigo !== 'admin') {
      const { id: moduloId } = await tx.modulo.findFirst({ where: { ruta: RUTA_MODULO }, select: { id: true } });
      if (elegida) await tx.usuarioModulo.upsert({ where: { usuarioId_moduloId: { usuarioId: id, moduloId } }, create: { usuarioId: id, moduloId, permitido: true }, update: { permitido: true } });
      else await tx.usuarioModulo.deleteMany({ where: { usuarioId: id, moduloId, permitido: true } });
    }
    await c.auditar(tx, autor, 'funcion_actualizada', `Asignó a ${persona.nombre} ${persona.apellido} la función ${elegida ? FUNCIONES[elegida] : 'ninguna'}.`);
  }, c.OPCIONES_TX);
}

// ── Configuración de los documentos ──────────────────────────────

/** Campo del formulario → columna, y el texto con que empieza. */
const CAMPOS = {
  dir_medicina: ['dirMedicina', ''], horario_revision: ['horarioRevision', ''],
  dir_laboratorio: ['dirLaboratorio', ''], tel_laboratorio: ['telLaboratorio', ''], horario_laboratorio: ['horarioLaboratorio', 'De horas 07:00 a 07:50'],
  dir_rayos_x: ['dirRayosX', ''], tel_rayos_x: ['telRayosX', ''], horario_rayos_x: ['horarioRayosX', 'De horas 08:00 a 10:00'],
  nombre_encargado: ['nombreEncargado', ''], cargo_encargado: ['cargoEncargado', ''],
};

async function leerConfiguracion() {
  const fila = await prisma.mdtConfiguracion.findFirst();
  return Object.fromEntries(Object.entries(CAMPOS).map(([clave, [columna, inicial]]) => [clave, fila ? fila[columna] : inicial]));
}

async function guardarConfiguracion(cuerpo, autor) {
  const data = Object.fromEntries(Object.entries(CAMPOS).map(([clave, [columna]]) => [columna, c.texto(cuerpo?.[clave], 200)]));
  await prisma.$transaction(async (tx) => {
    const previa = await tx.mdtConfiguracion.findFirst();
    if (previa) await tx.mdtConfiguracion.update({ where: { id: previa.id }, data });
    else await tx.mdtConfiguracion.create({ data });
    await c.auditar(tx, autor, 'configuracion_guardada', 'Actualizó los datos que salen en las boletas.');
  }, c.OPCIONES_TX);
  return leerConfiguracion();
}

// ── Auditoría ────────────────────────────────────────────────────

async function listarAuditoria({ usuario } = {}) {
  const nombre = c.texto(usuario);
  const [filas, personas] = await Promise.all([
    prisma.mdtAuditoria.findMany({ where: nombre ? { usuario: nombre } : {}, orderBy: { id: 'desc' }, take: 500 }),
    prisma.mdtAuditoria.findMany({ distinct: ['usuario'], select: { usuario: true }, orderBy: { usuario: 'asc' } }),
  ]);
  return { registros: filas.map((f) => ({ id: f.id, fecha: f.creadoEn, usuario: f.usuario, detalle: f.detalle })), usuarios: personas.map((p) => p.usuario) };
}

const contexto = ({ usuario, ...permisos }) => ({ usuario: usuario.nombre, permisos, hoy: c.hoyTexto() });

module.exports = { listarFunciones, asignarFuncion, leerConfiguracion, guardarConfiguracion, listarAuditoria, contexto };
