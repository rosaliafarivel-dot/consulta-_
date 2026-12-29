const c = require('./comun');
const { prisma } = c;

const TIPOS_MEDICO = { TRABAJO: 'Médico del trabajo', GENERAL: 'Médico general', RADIOLOGO: 'Médico radiólogo' };
const nombreDe = (p) => [p.apellidoPaterno, p.apellidoMaterno, p.nombre].filter(Boolean).join(' ');

/** Empresas de alta, para el buscador del formulario. */
const opcionesEmpresa = async () => (await prisma.empresa.findMany({ where: { estado: 'alta' }, orderBy: { razonSocial: 'asc' }, select: { id: true, razonSocial: true, nit: true } }))
  .map((e) => ({ id: e.id, nombre: e.razonSocial, nit: e.nit }));

async function listarEmpresas({ q, estado } = {}) {
  const busqueda = c.texto(q, 100);
  const where = {
    ...(['alta', 'baja', 'baja_temporal'].includes(estado) ? { estado } : {}),
    ...(busqueda ? { OR: ['razonSocial', 'nit', 'numeroPatronal'].map((campo) => ({ [campo]: { contains: busqueda, mode: 'insensitive' } })) } : {}),
  };
  const [total, filas] = await Promise.all([
    prisma.empresa.count({ where }),
    prisma.empresa.findMany({ where, orderBy: { razonSocial: 'asc' }, take: 100, select: { id: true, razonSocial: true, nit: true, numeroPatronal: true, telefono: true, estado: true } }),
  ]);
  return { total, filas: filas.map((e) => ({ id: e.id, nombre: e.razonSocial, nit: e.nit, patronal: e.numeroPatronal, telefono: e.telefono, estado: e.estado })) };
}

/** La cuenta de cada médico es la de Personal de Salud; solo la ven y la cambian los administradores. */
async function listarMedicos(conCuentas = false) {
  const [medicos, propios] = await Promise.all([
    prisma.medico.findMany({ where: { estado: 'activo' }, orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }], include: { especialidad: { select: { nombre: true } } } }),
    prisma.mdtMedico.findMany(),
  ]);
  const cuentas = !conCuentas ? [] : await prisma.usuario.findMany({
    where: { OR: [{ estado: 'activo' }, { id: { in: medicos.map((m) => m.usuarioId).filter(Boolean) } }] }, orderBy: [{ nombre: 'asc' }, { apellido: 'asc' }],
    select: { id: true, nombre: true, apellido: true, usuario: true, rol: { select: { nombre: true } } },
  });
  const porMedico = new Map(propios.map((m) => [m.medicoId, m]));
  return {
    tipos: Object.entries(TIPOS_MEDICO).map(([codigo, nombre]) => ({ codigo, nombre })),
    cuentas: cuentas.map((u) => ({ id: u.id, nombre: `${u.nombre} ${u.apellido}`.trim(), usuario: u.usuario, rol: u.rol.nombre })),
    medicos: medicos.map((m) => {
      const propio = porMedico.get(m.id);
      return { id: m.id, nombre: nombreDe(m), especialidad: m.especialidad.nombre, matricula: m.registroProfesional, tipo: propio?.activo ? propio.tipo : null, consultorio: propio?.consultorio ?? null, cuenta_id: conCuentas ? m.usuarioId : null };
    }),
  };
}

/** Une al médico con su cuenta en Personal de Salud. Es lo único que se escribe en `medicos`. */
async function asignarCuenta(tx, medico, valor, autor) {
  const usuarioId = valor === null || valor === '' ? null : c.leerId(valor, 'Selecciona una cuenta válida.');
  if (usuarioId === (medico.usuarioId || null)) return;
  if (usuarioId === null) {
    await tx.medico.update({ where: { id: medico.id }, data: { usuarioId } });
    await c.auditar(tx, autor, 'medico_cuenta', `${nombreDe(medico)} quedó sin cuenta.`);
    return;
  }
  const cuenta = await tx.usuario.findFirst({ where: { id: usuarioId, estado: 'activo' }, select: { usuario: true } });
  if (!cuenta) throw c.invalido('La cuenta no existe o está inactiva.');
  const otro = await tx.medico.findFirst({ where: { usuarioId, id: { not: medico.id } } });
  if (otro) throw c.conflicto(`Esa cuenta ya es de ${nombreDe(otro)}.`);
  await tx.medico.update({ where: { id: medico.id }, data: { usuarioId } });
  await c.auditar(tx, autor, 'medico_cuenta', `${nombreDe(medico)} entra con la cuenta ${cuenta.usuario}.`);
}

/** Marca qué médico de INTEGRA atiende aquí. Con `cuenta_id` cambia solo la cuenta con la que entra. */
async function guardarMedico(id, { tipo, consultorio, cuenta_id: cuentaId } = {}, autor) {
  const medico = await prisma.medico.findFirst({ where: { id: c.leerId(id) } });
  if (!medico) throw c.noExiste('El médico no existe.');
  if (cuentaId !== undefined) return void await prisma.$transaction((tx) => asignarCuenta(tx, medico, cuentaId, autor), c.OPCIONES_TX);
  if (tipo && !Object.hasOwn(TIPOS_MEDICO, tipo)) throw c.invalido('Selecciona un tipo de atención válido.');
  const numero = consultorio === null || consultorio === undefined || consultorio === '' ? null : Number(consultorio);
  if (numero !== null && (!Number.isInteger(numero) || numero < 1 || numero > 999)) throw c.invalido('El consultorio debe ser un número.');
  await prisma.$transaction(async (tx) => {
    const previo = await tx.mdtMedico.findFirst({ where: { medicoId: medico.id } });
    const data = { ...(tipo ? { tipo } : {}), consultorio: numero, activo: Boolean(tipo) };
    if (previo) await tx.mdtMedico.update({ where: { id: previo.id }, data });
    else if (tipo) await tx.mdtMedico.create({ data: { medicoId: medico.id, ...data } });
    else return;
    await c.auditar(tx, autor, 'medico_actualizado', tipo ? `${nombreDe(medico)} atiende como ${TIPOS_MEDICO[tipo]}${numero ? `, consultorio ${numero}` : ''}.` : `${nombreDe(medico)} ya no atiende en Medicina del Trabajo.`);
  }, c.OPCIONES_TX);
}

const listarEnfermeria = async () => (await prisma.enfermera.findMany({ where: { estado: 'activo' }, orderBy: [{ apellidoPaterno: 'asc' }, { nombre: 'asc' }] }))
  .map((e) => ({ id: e.id, nombre: nombreDe(e), categoria: e.categoria, area: e.area, matricula: e.registroProfesional }));

module.exports = { TIPOS_MEDICO, nombreDe, opcionesEmpresa, listarEmpresas, listarMedicos, guardarMedico, listarEnfermeria };
