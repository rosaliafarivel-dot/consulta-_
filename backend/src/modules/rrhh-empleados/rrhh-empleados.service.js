const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const CAMPOS = [
  'codigo', 'nombres', 'apellidos', 'ci', 'cargo', 'servicio', 'telefono', 'correo',
  'direccion', 'localizacion', 'modalidad', 'modalidadId', 'numeroContrato', 'numeroItem', 'monto',
];

const limpio = (valor) => {
  const texto = String(valor ?? '').trim();
  return texto || null;
};
const fecha = (valor, nombre) => {
  const resultado = new Date(`${String(valor ?? '').slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(resultado.getTime())) throw new ApiError(400, 'fecha_invalida', `La fecha de ${nombre} no es válida`);
  return resultado;
};
const entero = (valor, nombre, opcional = false) => {
  if (opcional && (valor === null || valor === undefined || valor === '')) return null;
  const numero = Number(valor);
  if (!Number.isInteger(numero) || numero < 1) throw new ApiError(400, 'dato_invalido', `${nombre} no es válido`);
  return numero;
};

const incluirFicha = {
  regional: true,
  tipoContrato: true,
  supervisores: { include: { supervisor: true } },
  documentos: { include: { tipoDocumento: true }, orderBy: { subidoEn: 'desc' } },
  contratos: { orderBy: { fechaInicio: 'desc' }, take: 5 },
};

function dataEmpleado(datos, parcial = false) {
  const data = {};
  for (const campo of CAMPOS) {
    if (parcial && datos[campo] === undefined) continue;
    if (['monto', 'modalidadId'].includes(campo)) {
      data[campo] = campo === 'monto'
        ? (datos[campo] === '' || datos[campo] == null ? null : Number(datos[campo]))
        : entero(datos[campo], 'modalidad', true);
    } else data[campo] = limpio(datos[campo]);
  }
  for (const campo of ['regionalId', 'tipoContratoId', 'usuarioId']) {
    if (!parcial || datos[campo] !== undefined) data[campo] = entero(datos[campo], campo, true);
  }
  if (!parcial || datos.fechaNacimiento !== undefined) data.fechaNacimiento = datos.fechaNacimiento ? fecha(datos.fechaNacimiento, 'nacimiento') : null;
  if (!parcial || datos.fechaIngreso !== undefined) data.fechaIngreso = fecha(datos.fechaIngreso, 'ingreso');
  if (!parcial || datos.estado !== undefined) data.estado = datos.estado === 'inactivo' ? 'inactivo' : 'activo';
  for (const campo of ['codigo', 'nombres', 'apellidos', 'ci', 'cargo', 'servicio', 'fechaIngreso']) {
    if (!parcial && !data[campo]) throw new ApiError(400, 'dato_requerido', `El campo ${campo} es obligatorio`);
  }
  if (data.monto !== undefined && data.monto !== null && (!Number.isFinite(data.monto) || data.monto < 0)) {
    throw new ApiError(400, 'monto_invalido', 'El monto debe ser un número positivo');
  }
  if (data.modalidad && !['ITEM', 'EVENTUAL', 'CONSULTORIA'].includes(data.modalidad)) throw new ApiError(400, 'modalidad_invalida', 'Seleccione Ítem, Eventual o Consultoría en línea');
  return data;
}

async function listar({ q = '', estado, regionalId, page = 1, limit = 50 } = {}) {
  const take = Math.min(Math.max(Number(limit) || 50, 1), 100);
  const skip = (Math.max(Number(page) || 1, 1) - 1) * take;
  const texto = String(q).trim();
  const where = {
    ...(estado ? { estado } : {}),
    ...(regionalId ? { regionalId: entero(regionalId, 'regional') } : {}),
    ...(texto ? { OR: ['nombres', 'apellidos', 'ci', 'codigo', 'cargo', 'servicio'].map((campo) => ({ [campo]: { contains: texto, mode: 'insensitive' } })) } : {}),
  };
  try {
    const [total, items] = await Promise.all([
      prisma.personalEmpleado.count({ where }),
      prisma.personalEmpleado.findMany({ where, include: { regional: true, tipoContrato: true, saldosVacacion: { where: { anio: new Date().getUTCFullYear() } } }, orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }], take, skip }),
    ]);
    return { total, page: Number(page) || 1, limit: take, items };
  } catch (error) {
    // Permite que el módulo visible siga mostrando el padrón anterior mientras
    // se aplica la migración de ficha, en vez de dejar una pantalla en blanco.
    if (error.code === 'P2022') {
      const legado = require('../rrhh/rrhh.service');
      return legado.listarEmpleados({ q, estado });
    }
    throw error;
  }
}

async function obtener(id) {
  const empleado = await prisma.personalEmpleado.findUnique({ where: { id: entero(id, 'empleado') }, include: incluirFicha });
  if (!empleado) throw new ApiError(404, 'empleado_no_encontrado', 'No se encontró el empleado');
  return empleado;
}

async function crear(datos) {
  const data = dataEmpleado(datos);
  try { return await prisma.personalEmpleado.create({ data, include: incluirFicha }); }
  catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, 'empleado_duplicado', 'Ya existe un empleado con ese código, CI o usuario');
    throw error;
  }
}

async function actualizar(id, datos) {
  const empleadoId = entero(id, 'empleado');
  await obtener(empleadoId);
  try { return await prisma.personalEmpleado.update({ where: { id: empleadoId }, data: dataEmpleado(datos, true), include: incluirFicha }); }
  catch (error) {
    if (error.code === 'P2002') throw new ApiError(409, 'empleado_duplicado', 'Ya existe un empleado con ese código, CI o usuario');
    throw error;
  }
}

async function definirSupervisores(id, supervisorIds) {
  const empleadoId = entero(id, 'empleado');
  await obtener(empleadoId);
  const ids = [...new Set((Array.isArray(supervisorIds) ? supervisorIds : []).map((valor) => entero(valor, 'supervisor')))];
  if (ids.includes(empleadoId)) throw new ApiError(400, 'supervisor_invalido', 'Un empleado no puede ser su propio supervisor');
  if (ids.length) {
    const existentes = await prisma.personalEmpleado.count({ where: { id: { in: ids }, estado: 'activo' } });
    if (existentes !== ids.length) throw new ApiError(404, 'supervisor_no_encontrado', 'Uno de los supervisores no existe o está inactivo');
  }
  await prisma.$transaction([
    prisma.rrhhEmpleadoSupervisor.deleteMany({ where: { empleadoId } }),
    ...ids.map((supervisorId) => prisma.rrhhEmpleadoSupervisor.create({ data: { empleadoId, supervisorId } })),
  ]);
  return obtener(empleadoId);
}

async function catalogos() {
  const [regionales, tiposContrato, tiposDocumento, empleados] = await Promise.all([
    prisma.rrhhRegional.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.rrhhTipoContrato.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.rrhhTipoDocumento.findMany({ where: { activo: true }, orderBy: { nombre: 'asc' } }),
    prisma.personalEmpleado.findMany({ where: { estado: 'activo' }, select: { id: true, nombres: true, apellidos: true, cargo: true }, orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }] }),
  ]);
  return { regionales, tiposContrato, tiposDocumento, empleados };
}

module.exports = { listar, obtener, crear, actualizar, definirSupervisores, catalogos };
