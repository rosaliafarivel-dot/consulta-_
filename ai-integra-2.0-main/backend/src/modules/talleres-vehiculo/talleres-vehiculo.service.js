const prisma = require('../../config/prisma-client');
const { invalido, noEncontrado, texto, textoOpcional, textoRequerido, aISO } = require('../../utils/vehiculos');

const TIPOS_TALLER = ['interno', 'externo'];
const ESTADOS_TALLER = ['activo', 'inactivo'];

function normalizarTaller(entrada = {}, { parcial = false } = {}) {
  const d = {};
  const tiene = (campo) => entrada[campo] !== undefined;
  if (!parcial && !tiene('tlv_nombre')) throw invalido('tlv_nombre es requerido');

  if (tiene('tlv_nombre')) d.nombre = textoRequerido(entrada.tlv_nombre, 'El nombre del taller');
  if (tiene('tlv_tipo') || !parcial) {
    const tipo = texto(entrada.tlv_tipo) || 'interno';
    if (!TIPOS_TALLER.includes(tipo)) throw invalido('Selecciona un tipo de taller válido (interno o externo)');
    d.tipo = tipo;
  }
  if (tiene('tlv_empresa_externa')) d.empresaExterna = textoOpcional(entrada.tlv_empresa_externa);
  if (tiene('tlv_especialidad')) d.especialidad = textoOpcional(entrada.tlv_especialidad);
  if (tiene('tlv_telefono')) d.telefono = textoOpcional(entrada.tlv_telefono);
  if (tiene('tlv_estado')) {
    const estado = texto(entrada.tlv_estado);
    if (!ESTADOS_TALLER.includes(estado)) throw invalido('El estado debe ser activo o inactivo', 'estado_invalido');
    d.estado = estado;
  }
  return d;
}

/** Un taller externo exige empresa; uno interno no guarda empresa (como en el sistema original). */
function aplicarReglaEmpresa(d, actual = null) {
  const tipo = d.tipo ?? actual?.tipo ?? 'interno';
  const empresa = d.empresaExterna !== undefined ? d.empresaExterna : actual?.empresaExterna ?? null;
  if (tipo === 'externo' && !empresa) throw invalido('Indica el nombre de la empresa externa');
  if (tipo === 'interno') d.empresaExterna = null;
  return d;
}

function mapTaller(t) {
  return {
    tlv_id: t.id,
    tlv_nombre: t.nombre,
    tlv_tipo: t.tipo,
    tlv_empresa_externa: t.empresaExterna,
    tlv_especialidad: t.especialidad,
    tlv_telefono: t.telefono,
    tlv_estado: t.estado,
    tlv_creado_en: aISO(t.creadoEn),
  };
}

async function existenteOFalla(id) {
  const t = await prisma.taller.findUnique({ where: { id: Number(id) } });
  if (!t) throw noEncontrado('taller_no_encontrado', 'El taller no existe');
  return t;
}

async function listar({ estado, activos } = {}) {
  const where = {};
  if (activos) where.estado = 'activo';
  else if (estado) where.estado = String(estado);
  const filas = await prisma.taller.findMany({ where, orderBy: { nombre: 'asc' } });
  return filas.map(mapTaller);
}

async function obtener(id) {
  return mapTaller(await existenteOFalla(id));
}

async function crear(entrada) {
  const d = aplicarReglaEmpresa(normalizarTaller(entrada));
  delete d.estado;
  return mapTaller(await prisma.taller.create({ data: { ...d, estado: 'activo' } }));
}

async function actualizar(id, entrada) {
  const actual = await existenteOFalla(id);
  const d = aplicarReglaEmpresa(normalizarTaller(entrada, { parcial: true }), actual);
  return mapTaller(await prisma.taller.update({ where: { id: actual.id }, data: d }));
}

module.exports = { listar, obtener, crear, actualizar, normalizarTaller, aplicarReglaEmpresa, mapTaller };
