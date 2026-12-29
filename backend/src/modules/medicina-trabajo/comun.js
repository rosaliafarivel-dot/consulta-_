const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');

const OPCIONES_TX = { maxWait: 10000, timeout: 30000 };

const invalido = (mensaje) => new ApiError(400, 'datos_invalidos', mensaje);
const conflicto = (mensaje) => new ApiError(409, 'operacion_no_permitida', mensaje);
const noExiste = (mensaje) => new ApiError(404, 'registro_no_encontrado', mensaje);

const texto = (valor, maximo = 255) => String(valor ?? '').trim().replace(/\s+/g, ' ').slice(0, maximo);
const mayusculas = (valor, maximo) => texto(valor, maximo).toLocaleUpperCase('es');
const dia = (fecha) => (fecha ? new Date(fecha).toISOString().slice(0, 10) : null);
/** Hoy en Bolivia (UTC-4, sin horario de verano). */
const hoyTexto = () => new Date(Date.now() - 4 * 3600000).toISOString().slice(0, 10);
const aFecha = (valor) => new Date(`${valor}T00:00:00.000Z`);
const fechaCorta = (valor) => String(valor).split('-').reverse().join('/');

const esFecha = (valor) => /^\d{4}-\d{2}-\d{2}$/.test(String(valor ?? '')) && !Number.isNaN(aFecha(valor).getTime()) && dia(aFecha(valor)) === valor;

function leerFecha(valor, etiqueta) {
  if (!esFecha(valor)) throw invalido(`${etiqueta}: indica una fecha válida.`);
  return valor;
}

function leerId(valor, mensaje = 'El identificador no es válido.') {
  const id = Number(valor);
  if (!Number.isSafeInteger(id) || id < 1 || id > 2147483647) throw invalido(mensaje);
  return id;
}

const auditar = (db, usuario, accion, detalle) => db.mdtAuditoria.create({
  data: { usuarioId: usuario.id, usuario: usuario.nombre, accion, detalle: String(detalle).slice(0, 500) },
});

const TIPOS = { PRE: 'Preocupacional', POST: 'Postocupacional', CONTROL: 'Control periódico', INCAP: 'Evaluación de incapacidad' };
const SOLICITUDES = { INVALIDEZ: 'Evaluación de incapacidades', PUESTO: 'Evaluación médica frente al puesto de trabajo' };
const tipoTexto = (e) => (e.tipo === 'INCAP' && SOLICITUDES[e.tipoSolicitud]) || TIPOS[e.tipo];

const nombreDe = (e) => [e.apellidoPaterno, e.apellidoMaterno, e.nombres].filter(Boolean).join(' ');

function edadA(nacimiento, fecha) {
  const [a, m, d] = nacimiento.split('-').map(Number);
  const [ha, hm, hd] = fecha.split('-').map(Number);
  return ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
}

/** Datos de la persona que se repiten en todas las pantallas de atención. */
const mapPaciente = (e) => ({
  id: e.id, tipo: e.tipo, tipo_texto: tipoTexto(e), nombre: nombreDe(e), sexo: e.sexo, fecha_nacimiento: dia(e.fechaNacimiento), edad: edadA(dia(e.fechaNacimiento), hoyTexto()),
  empresa: e.empresa, matricula: e.matricula, telefono: e.telefono, nro_recibo: e.nroRecibo, nro_sigep: e.nroSigep, laboratorio: e.laboratorio, rayos_x: e.rayosX, posible_embarazo: e.posibleEmbarazo,
});

const contiene = (valor) => ({ contains: valor, mode: 'insensitive' });
/** Cada palabra debe estar en los apellidos o en los nombres. */
const buscarNombre = (q) => texto(q, 100).split(' ').filter(Boolean)
  .map((p) => ({ OR: [{ apellidoPaterno: contiene(p) }, { apellidoMaterno: contiene(p) }, { nombres: contiene(p) }] }));

/** Condición de fechas: { gte, lte } con lo que se haya indicado, o null. */
function entre(desde, hasta) {
  const rango = { ...(esFecha(desde) ? { gte: aFecha(desde) } : {}), ...(esFecha(hasta) ? { lte: aFecha(hasta) } : {}) };
  return Object.keys(rango).length ? rango : null;
}

const POR_PAGINA = 50;
const leerPagina = (valor) => Math.min(Math.max(Math.trunc(Number(valor)) || 1, 1), 100000);
async function paginar(delegado, consulta, pagina) {
  const n = leerPagina(pagina);
  const [total, filas] = await Promise.all([delegado.count({ where: consulta.where }), delegado.findMany({ ...consulta, skip: (n - 1) * POR_PAGINA, take: POR_PAGINA })]);
  return { total, pagina: n, paginas: Math.max(1, Math.ceil(total / POR_PAGINA)), filas };
}

function exigirMotivo(valor, mensaje) {
  const motivo = mayusculas(valor, 300);
  if (!motivo) throw invalido(mensaje);
  return motivo;
}

/** Ya lo atendió el médico. */
const REVISADO = { turnos: { some: { completado: true, anulado: false } } };
const SIN_REVISAR = { turnos: { none: { completado: true, anulado: false } } };

module.exports = {
  TIPOS, SOLICITUDES, tipoTexto, nombreDe, edadA, mapPaciente, contiene, buscarNombre, entre, paginar, exigirMotivo, REVISADO, SIN_REVISAR,
  prisma, ApiError, OPCIONES_TX, invalido, conflicto, noExiste, texto, mayusculas, dia, hoyTexto, aFecha, fechaCorta, esFecha, leerFecha, leerId, auditar,
};
