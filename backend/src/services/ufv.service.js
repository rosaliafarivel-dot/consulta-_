const cheerio = require('cheerio');
const XLSX = require('xlsx');
const prisma = require('../config/prisma-client');
const ApiError = require('../utils/api-error');
const { fechaIso, hoyBolivia } = require('./liquidacion-portal');
const BASE = 'https://www.bcb.gob.bo/librerias/indicadores/ufv/';
// Excluye registros referenciales y cualquier dato legado sin procedencia verificada.
const PREFIJO = 'BCB_VERIFICADO:';
const FUENTES = { startsWith: PREFIJO + BASE };
const FUENTES_CONSULTA = { OR: [{ fuente: FUENTES }, { fuente: 'BCB' }] };
const MAX_RANGO_MS = 3650 * 86400000;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const sincronizaciones = new Map();
const intentos = new Map();
function valorOficial(texto) {
  const limpio = String(texto ?? '').trim().replace(/^[↑↓]\s*/, '').replace(',', '.');
  return /^\d+\.\d{5,6}$/.test(limpio) && Number(limpio) > 0 ? Number(limpio) : null;
}
function registro(fecha, valor, url) {
  return { fecha: new Date(fechaIso(fecha) + 'T00:00:00Z'), valor, fuente: PREFIJO + url };
}
function parsearMensual(html, url = BASE + 'otros.php') {
  const $ = cheerio.load(html);
  const registros = [];
  $('tr').each((_, fila) => {
    const celdas = $(fila).children('td,th');
    const fecha = celdas.eq(0).text().trim().match(/^(\d{1,2})\s+de\s+([a-z]+)(?:\s+de)?\s+(\d{4})$/i);
    const valor = valorOficial(celdas.eq(1).text());
    if (!fecha || !valor) return;
    const mes = MESES.indexOf(fecha[2].toLowerCase());
    if (mes < 0) return;
    registros.push(registro(fecha[3] + '-' + String(mes + 1).padStart(2, '0') + '-' + fecha[1].padStart(2, '0'), valor, url));
  });
  return registros;
}
function parsearAnual(buffer, gestion, url = BASE + 'anualxls.php?gestion=' + gestion) {
  const libro = XLSX.read(buffer, { type: 'buffer' });
  const registros = [];
  for (const nombre of libro.SheetNames) {
    const filas = XLSX.utils.sheet_to_json(libro.Sheets[nombre], { header: 1, raw: false, defval: '' });
    let columnas = null;
    for (const fila of filas) {
      const cabecera = fila.map(c => String(c).trim().toLowerCase());
      if (MESES.every(m => cabecera.includes(m))) {
        columnas = MESES.map(m => cabecera.indexOf(m));
        continue;
      }
      if (!columnas) continue;
      const dia = Number(fila[columnas[0] - 1]);
      if (!Number.isInteger(dia) || dia < 1 || dia > 31) continue;
      columnas.forEach((columna, mes) => {
        const valor = valorOficial(fila[columna]);
        if (!valor) return;
        const fecha = gestion + '-' + String(mes + 1).padStart(2, '0') + '-' + String(dia).padStart(2, '0');
        registros.push(registro(fecha, valor, url));
      });
    }
  }
  return registros;
}
async function descargar(url) {
  const respuesta = await fetch(url, { signal: AbortSignal.timeout(12000) });
  if (!respuesta.ok || !respuesta.url.startsWith(BASE)) throw new Error('Respuesta BCB no válida');
  return Buffer.from(await respuesta.arrayBuffer());
}
async function guardar(registros) {
  if (!registros.length) throw new ApiError(503, 'ufv_proveedor_no_disponible', 'No se pudo verificar la tabla oficial del BCB. Intente nuevamente.');
  await prisma.$transaction(registros.map(reg => prisma.cotizacionUfv.upsert({
    where: { fecha: reg.fecha }, create: reg, update: { valor: reg.valor, fuente: reg.fuente },
  })));
  return { exito: true, totalProcesados: registros.length, fechaSincronizacion: new Date() };
}
async function sincronizar(clave, descargarRegistros) {
  if (sincronizaciones.has(clave)) return sincronizaciones.get(clave);
  // Limita también reintentos fallidos; nunca convierte un fallo en un dato financiero.
  if (Date.now() - (intentos.get(clave) || 0) < 60000) return;
  intentos.set(clave, Date.now());
  const tarea = (async () => guardar(await descargarRegistros()))();
  sincronizaciones.set(clave, tarea);
  try { return await tarea; } finally { sincronizaciones.delete(clave); }
}
async function sincronizarMesCompletoBCB() {
  return sincronizar('mensual', async () => parsearMensual((await descargar(BASE + 'otros.php')).toString('utf8')));
}
async function sincronizarAnio(gestion) {
  return sincronizar(String(gestion), async () => parsearAnual(await descargar(BASE + 'anualxls.php?gestion=' + gestion), gestion));
}
function mapRegistro(reg) {
  return { fecha: reg.fecha.toISOString().slice(0, 10), valor: Number(reg.valor),
    fuente: 'Banco Central de Bolivia',
    url: reg.fuente.startsWith(PREFIJO) ? reg.fuente.slice(PREFIJO.length) : BASE,
    verificadoEn: reg.actualizadoEn?.toISOString() || null };
}
async function consultarTramo(desde, hasta) {
  const where = { ...FUENTES_CONSULTA, fecha: { gte: new Date(desde), lte: new Date(hasta) } };
  let registros = await prisma.cotizacionUfv.findMany({ where, orderBy: { fecha: 'asc' } });
  const esperados = Math.floor((Date.parse(hasta) - Date.parse(desde)) / 86400000) + 1;
  let falloProveedor = false;
  if (registros.length < esperados) {
    const tareas = [sincronizarMesCompletoBCB()];
    const anioActual = Number(hoyBolivia().slice(0, 4));
    for (let anio = Number(desde.slice(0, 4)); anio <= Math.min(Number(hasta.slice(0, 4)), anioActual); anio++) {
      tareas.push(sincronizarAnio(anio));
    }
    const resultados = await Promise.allSettled(tareas);
    falloProveedor = resultados.some(r => r.status === 'rejected');
    registros = await prisma.cotizacionUfv.findMany({ where, orderBy: { fecha: 'asc' } });
  }
  return { registros, falloProveedor };
}
async function consultarRango(desde, hasta) {
  desde = fechaIso(desde); hasta = fechaIso(hasta);
  if (desde > hasta) {
    throw new ApiError(400, 'rango_invalido', 'La fecha inicial no puede ser posterior a la fecha final.');
  }
  const inicioMs = Date.parse(desde);
  const finMs = Date.parse(hasta);
  let registros = [];
  let falloProveedor = false;
  if (finMs - inicioMs <= MAX_RANGO_MS) {
    const tramo = await consultarTramo(desde, hasta);
    registros = tramo.registros;
    falloProveedor = tramo.falloProveedor;
  } else {
    const porFecha = new Map();
    for (let cursorMs = inicioMs; cursorMs <= finMs; cursorMs += MAX_RANGO_MS + 86400000) {
      const tDesde = new Date(cursorMs).toISOString().slice(0, 10);
      const tHasta = new Date(Math.min(cursorMs + MAX_RANGO_MS, finMs)).toISOString().slice(0, 10);
      const tramo = await consultarTramo(tDesde, tHasta);
      if (tramo.falloProveedor) falloProveedor = true;
      for (const reg of tramo.registros) porFecha.set(reg.fecha.toISOString().slice(0, 10), reg);
    }
    registros = [...porFecha.values()].sort((a, b) => a.fecha - b.fecha);
  }
  const ultimo = await prisma.cotizacionUfv.findFirst({ where: FUENTES_CONSULTA, orderBy: { fecha: 'desc' } });
  return { registros: registros.map(mapRegistro), ultimaFechaDisponible: ultimo?.fecha.toISOString().slice(0, 10) || null, falloProveedor };
}
async function obtenerUfv(fecha = hoyBolivia()) {
  const dia = fechaIso(fecha);
  const datos = await consultarRango(dia, dia);
  const exacto = datos.registros.find(r => r.fecha === dia);
  if (!exacto) throw new ApiError(422, 'ufv_no_disponible', 'UFV oficial no disponible para ' + dia + '. Última fecha verificada: ' + (datos.ultimaFechaDisponible || 'sin registros') + '.');
  return exacto.valor;
}
async function verificarYCompletarMesActual() {
  await consultarRango(hoyBolivia(), hoyBolivia());
}
module.exports = { sincronizarMesCompletoBCB, obtenerUfv, consultarRango, verificarYCompletarMesActual, parsearMensual, parsearAnual };
