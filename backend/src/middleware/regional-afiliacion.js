const { solicitudActual } = require('./contexto-solicitud');
const catalogo = require('../../config/sedes-institucionales.json').sedes;
const regionales = require('../../config/regionales-afiliacion.json');

// No inferir por departamento: Riberalta y Trinidad, así como Tupiza y Potosí,
// son regionales distintas. Los IDs locales pueden variar entre bases.
const regionalPorNombre = new Map();
for (const [regional, codigos] of Object.entries(regionales)) {
  for (const codigo of codigos) {
    const sede = catalogo.find(s => s.codigo === codigo);
    if (!sede || regionalPorNombre.has(sede.nombre)) throw new Error(`Catálogo regional inválido: ${codigo}`);
    regionalPorNombre.set(sede.nombre, regional);
  }
}

const modelosRegionales = new Set([
  'Persona', 'PersonaZona', 'PadronLegado', 'FotoPersona', 'Afiliacion', 'RelacionFamiliar', 'IngresoPlanillaAfiliacion',
  'Baja', 'ValidacionIdentidad', 'AuditoriaAfiliacion', 'DocumentoRespaldo',
  'LoteDesvinculacion', 'DetalleLoteDesvinculacion',
]);

async function cargarSedesAfiliacion(prisma, sedeId, req = solicitudActual()) {
  if (!req) return [sedeId];
  if (req.alcanceAfiliacion?.sedeId !== sedeId) {
    // Resolver sólo con el catálogo servidor, nunca con IDs de la entrada HTTP.
    req.alcanceAfiliacion = { sedeId, promesa: (async () => {
      // Las instalaciones de sucursal pueden conservar las otras sedes del
      // catálogo como inactivas para el login. Sus afiliaciones regionales
      // siguen siendo consultables si están presentes en esta base local.
      const sedes = await prisma.establecimiento.findMany({ select: { id: true, nombre: true } });
      const regional = regionalPorNombre.get(sedes.find(s => s.id === sedeId)?.nombre);
      const ids = regional ? sedes.filter(s => regionalPorNombre.get(s.nombre) === regional).map(s => s.id) : [sedeId];
      return ids;
    })() };
  }
  const alcance = req.alcanceAfiliacion;
  alcance.ids = await alcance.promesa;
  return alcance.ids;
}

function filtroRegional(sedeId, req = solicitudActual()) {
  const alcance = req?.alcanceAfiliacion;
  return alcance?.sedeId === sedeId && alcance.ids?.length > 1 ? { in: alcance.ids } : sedeId;
}

module.exports = { cargarSedesAfiliacion, filtroRegional, modelosRegionales };
