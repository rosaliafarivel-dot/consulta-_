const prisma = require('../../config/prisma-client');
const ApiError = require('../../utils/api-error');
const { detectarMimeImagen } = require('../../utils/imagen');
const { normalizarRegional } = require('../../utils/regional-afiliacion');

const MAX_BYTES = 1024 * 1024;

function claveRegional(regional) {
  return normalizarRegional(regional)?.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase() ?? null;
}

async function listar() {
  const [sedes, firmas] = await Promise.all([
    prisma.establecimiento.findMany({ distinct: ['departamento'], select: { departamento: true } }),
    prisma.firmaRegionalCarnet.findMany({ select: { clave: true, regional: true, jefeMedico: true } }),
  ]);
  const regiones = new Map(
    sedes.map(({ departamento }) => [claveRegional(departamento), normalizarRegional(departamento)]).filter(([clave]) => clave),
  );
  const registradas = new Map(firmas.map(firma => [firma.clave, firma]));
  for (const firma of firmas) regiones.set(firma.clave, firma.regional);
  return [...regiones].map(([clave, regional]) => ({
    regional, jefeMedico: registradas.get(clave)?.jefeMedico ?? null,
  })).sort((a, b) => a.regional.localeCompare(b.regional, 'es'));
}

function mapFirma({ regional, jefeMedico, firmaMime, firma }) {
  return { regional, jefeMedico, firmaDataUrl: `data:${firmaMime};base64,${Buffer.from(firma).toString('base64')}` };
}

async function obtener(regional) {
  const clave = claveRegional(regional);
  if (!clave) return null;
  const firma = await prisma.firmaRegionalCarnet.findUnique({ where: { clave } });
  return firma ? mapFirma(firma) : null;
}

async function guardar(regional, nombre, imagen, usuarioId) {
  const clave = claveRegional(regional);
  const nombreRegional = normalizarRegional(regional);
  const jefeMedico = typeof nombre === 'string' ? nombre.trim() : '';
  if (!clave || nombreRegional.length > 100 || !jefeMedico || jefeMedico.length > 120) {
    throw new ApiError(400, 'firma_invalida', 'Indique la regional y el nombre del jefe médico');
  }
  const firmaMime = detectarMimeImagen(imagen);
  if (!['image/jpeg', 'image/png'].includes(firmaMime) || imagen.length > MAX_BYTES) {
    throw new ApiError(400, 'firma_invalida', 'Adjunte la firma en formato PNG o JPEG, de hasta 1 MB');
  }
  const datos = { regional: nombreRegional, jefeMedico, firmaMime, firma: imagen, actualizadoPor: Number(usuarioId) };
  return mapFirma(await prisma.firmaRegionalCarnet.upsert({
    where: { clave }, create: { ...datos, clave }, update: datos,
  }));
}

module.exports = { listar, obtener, guardar, MAX_BYTES };
