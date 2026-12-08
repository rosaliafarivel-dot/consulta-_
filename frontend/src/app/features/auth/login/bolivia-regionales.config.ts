import { Establecimiento } from '../../../core/models/medico.model';
import { BOLIVIA_DEPARTAMENTOS_GEOJSON } from '../../../shared/data/bolivia-departamentos.geojson';
import {
  centroideSvgRing,
  CoordenadaWgs84,
  distanciaKmWgs84,
  geoJsonRingASvgPath,
  proyectarWgs84ASvg,
} from './bolivia-proyeccion.util';

export interface ConfigDeptoBolivia {
  slug: string;
  codigo: string;
  nombre: string;
  labelX: number;
  labelY: number;
  centroLat: number;
  centroLon: number;
}

export interface ReferenciaGeograficaSede extends CoordenadaWgs84 {
  slug: string;
  ciudadGrupo: string;
  referencia: string;
  esAproximada: boolean;
}

export interface MarcadorRegionalMapa {
  id: number;
  nombre: string;
  nombreCorto: string;
  ciudad: string;
  ciudadGrupo: string;
  departamento: string;
  departamentoSlug: string;
  tipo: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  esAproximada: boolean;
  referenciaUbicacion: string;
  disponible: boolean;
  establecimiento: Establecimiento;
}

export interface GrupoCiudadMapa {
  clave: string;
  titulo: string;
  departamento: string;
  departamentoSlug: string;
  lat: number;
  lon: number;
  x: number;
  y: number;
  cantidad: number;
  disponibles: number;
  esAproximada: boolean;
  marcadores: MarcadorRegionalMapa[];
}

export interface MarcadorDesplegadoMapa {
  marcador: MarcadorRegionalMapa;
  x: number;
  y: number;
  desplazado: boolean;
}

export interface DeptoMapaLogin {
  slug: string;
  code: string;
  nombre: string;
  d: string;
  labelX: number;
  labelY: number;
  habilitado: boolean;
  cantidadSedes: number;
}

export const UMBRAL_AGRUPACION_NACIONAL_KM = 32;

const OFFSETS_ETIQUETA_DEPTO_SVG: Record<string, { dx: number; dy: number }> = {
  lapaz: { dx: -8, dy: -20 },
  oruro: { dx: -4, dy: 6 },
  potosi: { dx: -10, dy: 16 },
  tarija: { dx: 18, dy: 12 },
  chuquisaca: { dx: 18, dy: 4 },
  cochabamba: { dx: 4, dy: -16 },
  santacruz: { dx: 30, dy: 10 },
  beni: { dx: 10, dy: -12 },
  pando: { dx: 4, dy: 4 },
};

/**
 * Normaliza cadenas departamentales, ciudades o direcciones para búsqueda tolerante
 * (ej. "Potosí" -> "potosi", "Av. 6 de Agosto Nº 2874" -> "av 6 de agosto n 2874").
 */
export function normalizarClaveGeografica(valor?: string | null): string {
  return (valor ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[°º]/g, '')
    .trim()
    .toLowerCase();
}

function construirConfigDeptos(): Record<string, ConfigDeptoBolivia> {
  const resultado: Record<string, ConfigDeptoBolivia> = {};
  for (const depto of BOLIVIA_DEPARTAMENTOS_GEOJSON) {
    const centro = centroideSvgRing(depto.coordinates);
    const offset = OFFSETS_ETIQUETA_DEPTO_SVG[depto.slug] ?? { dx: 0, dy: 0 };
    const lonMedia =
      depto.coordinates.reduce((acc, [lon]) => acc + lon, 0) / Math.max(1, depto.coordinates.length);
    const latMedia =
      depto.coordinates.reduce((acc, [, lat]) => acc + lat, 0) / Math.max(1, depto.coordinates.length);
    resultado[depto.slug] = {
      slug: depto.slug,
      codigo: depto.code,
      nombre: depto.nombre,
      labelX: Number((centro.x + offset.dx).toFixed(2)),
      labelY: Number((centro.y + offset.dy).toFixed(2)),
      centroLat: Number(latMedia.toFixed(4)),
      centroLon: Number(lonMedia.toFixed(4)),
    };
  }
  return resultado;
}

export const DEPARTAMENTOS_BOLIVIA_CONFIG: Record<string, ConfigDeptoBolivia> = construirConfigDeptos();

/**
 * Coordenadas WGS84 (EPSG:4326) centralizadas por sede institucional y ciudad.
 * Las direcciones de establecimientos no verificadas a nivel de predio exacto se marcan
 * explícitamente con `esAproximada: true`.
 */
const REFERENCIAS_ESPECIFICAS_POR_PATRON: readonly {
  coincidir: (texto: string) => boolean;
  ref: ReferenciaGeograficaSede;
}[] = [
  {
    coincidir: t => t.includes('rosendo gutierrez'),
    ref: {
      slug: 'lapaz',
      ciudadGrupo: 'La Paz · Área Metropolitana',
      lat: -16.5172,
      lon: -68.13409,
      referencia: 'Calle Rosendo Gutiérrez Nº 386, Sopocachi',
      esAproximada: false,
    },
  },
  {
    coincidir: t => t.includes('sopocachi') || t.includes('6 de agosto'),
    ref: {
      slug: 'lapaz',
      ciudadGrupo: 'La Paz · Área Metropolitana',
      lat: -16.5146,
      lon: -68.1243,
      referencia: 'Av. 6 de Agosto, Sopocachi (ref. urbana)',
      esAproximada: true,
    },
  },
  {
    coincidir: t => t.includes('obrajes') || t.includes('14 de septiembre') || t.includes('oficina nacional'),
    ref: {
      slug: 'lapaz',
      ciudadGrupo: 'La Paz · Área Metropolitana',
      lat: -16.529,
      lon: -68.1125,
      referencia: 'Zona Obrajes, La Paz (ref. urbana)',
      esAproximada: true,
    },
  },
  {
    coincidir: t => t.includes('brasil') || t.includes('hospital central cns la paz'),
    ref: {
      slug: 'lapaz',
      ciudadGrupo: 'La Paz · Área Metropolitana',
      lat: -16.49924,
      lon: -68.11798,
      referencia: 'Av. Brasil Nº 239, Miraflores, La Paz',
      esAproximada: false,
    },
  },
  {
    coincidir: t => t.includes('hospital general del norte'),
    ref: {
      slug: 'lapaz',
      ciudadGrupo: 'La Paz · Área Metropolitana',
      lat: -16.4898,
      lon: -68.1285,
      referencia: 'Sector Norte, La Paz (ref. urbana aprox.)',
      esAproximada: true,
    },
  },
  {
    coincidir: t => t.includes('aniceto arce'),
    ref: {
      slug: 'cochabamba',
      ciudadGrupo: 'Cochabamba',
      lat: -17.3842,
      lon: -66.1461,
      referencia: 'Av. Aniceto Arce, Cochabamba',
      esAproximada: false,
    },
  },
  {
    coincidir: t => t.includes('calancha'),
    ref: {
      slug: 'cochabamba',
      ciudadGrupo: 'Cochabamba',
      lat: -17.3823,
      lon: -66.1663,
      referencia: 'Calle Calancha Nº 1417, Cochabamba',
      esAproximada: false,
    },
  },
  {
    coincidir: t => t.includes('cristo redentor'),
    ref: {
      slug: 'santacruz',
      ciudadGrupo: 'Santa Cruz de la Sierra',
      lat: -17.7705,
      lon: -63.1826,
      referencia: 'Av. Cristo Redentor, Santa Cruz de la Sierra',
      esAproximada: false,
    },
  },
  {
    coincidir: t => t.includes('espana') && t.includes('sucre'),
    ref: {
      slug: 'chuquisaca',
      ciudadGrupo: 'Sucre',
      lat: -19.0475,
      lon: -65.2592,
      referencia: 'Calle España, Sucre',
      esAproximada: false,
    },
  },
];

const REFERENCIAS_POR_CIUDAD: Record<string, ReferenciaGeograficaSede> = {
  'cobija': {
    slug: 'pando',
    ciudadGrupo: 'Cobija',
    lat: -11.0306,
    lon: -68.7667,
    referencia: 'Cobija, Pando (ref. urbana)',
    esAproximada: true,
  },
  'pando': {
    slug: 'pando',
    ciudadGrupo: 'Cobija',
    lat: -11.0306,
    lon: -68.7667,
    referencia: 'Cobija, Pando (ref. urbana)',
    esAproximada: true,
  },
  'trinidad': {
    slug: 'beni',
    ciudadGrupo: 'Trinidad',
    lat: -14.8292,
    lon: -64.9014,
    referencia: 'Trinidad, Beni (ref. urbana)',
    esAproximada: true,
  },
  'riberalta': {
    slug: 'beni',
    ciudadGrupo: 'Riberalta',
    lat: -11.0065,
    lon: -66.0631,
    referencia: 'Riberalta, Beni (ref. urbana)',
    esAproximada: true,
  },
  'guayaramerin': {
    slug: 'beni',
    ciudadGrupo: 'Guayaramerín',
    lat: -10.8258,
    lon: -65.3567,
    referencia: 'Guayaramerín, Beni (ref. urbana)',
    esAproximada: true,
  },
  'beni': {
    slug: 'beni',
    ciudadGrupo: 'Trinidad',
    lat: -14.8292,
    lon: -64.9014,
    referencia: 'Trinidad, Beni (ref. urbana)',
    esAproximada: true,
  },
  'la paz': {
    slug: 'lapaz',
    ciudadGrupo: 'La Paz · Área Metropolitana',
    lat: -16.4955,
    lon: -68.1336,
    referencia: 'Centro Urbano, La Paz (ref. urbana)',
    esAproximada: true,
  },
  'el alto': {
    slug: 'lapaz',
    ciudadGrupo: 'La Paz · Área Metropolitana',
    lat: -16.5047,
    lon: -68.1633,
    referencia: 'El Alto, La Paz (ref. urbana)',
    esAproximada: true,
  },
  'sopocachi': {
    slug: 'lapaz',
    ciudadGrupo: 'La Paz · Área Metropolitana',
    lat: -16.515,
    lon: -68.1275,
    referencia: 'Sopocachi, La Paz (ref. urbana)',
    esAproximada: true,
  },
  'obrajes': {
    slug: 'lapaz',
    ciudadGrupo: 'La Paz · Área Metropolitana',
    lat: -16.529,
    lon: -68.1125,
    referencia: 'Obrajes, La Paz (ref. urbana)',
    esAproximada: true,
  },
  'oruro': {
    slug: 'oruro',
    ciudadGrupo: 'Oruro',
    lat: -17.9647,
    lon: -67.106,
    referencia: 'Oruro (ref. urbana)',
    esAproximada: true,
  },
  'cochabamba': {
    slug: 'cochabamba',
    ciudadGrupo: 'Cochabamba',
    lat: -17.3936,
    lon: -66.1568,
    referencia: 'Cochabamba (ref. urbana)',
    esAproximada: true,
  },
  'quillacollo': {
    slug: 'cochabamba',
    ciudadGrupo: 'Cochabamba',
    lat: -17.3928,
    lon: -66.2784,
    referencia: 'Quillacollo, Cochabamba (ref. urbana)',
    esAproximada: true,
  },
  'sacaba': {
    slug: 'cochabamba',
    ciudadGrupo: 'Cochabamba',
    lat: -17.4041,
    lon: -66.0405,
    referencia: 'Sacaba, Cochabamba (ref. urbana)',
    esAproximada: true,
  },
  'santa cruz': {
    slug: 'santacruz',
    ciudadGrupo: 'Santa Cruz de la Sierra',
    lat: -17.7833,
    lon: -63.1821,
    referencia: 'Santa Cruz de la Sierra (ref. urbana)',
    esAproximada: true,
  },
  'santa cruz de la sierra': {
    slug: 'santacruz',
    ciudadGrupo: 'Santa Cruz de la Sierra',
    lat: -17.7833,
    lon: -63.1821,
    referencia: 'Santa Cruz de la Sierra (ref. urbana)',
    esAproximada: true,
  },
  'montero': {
    slug: 'santacruz',
    ciudadGrupo: 'Montero',
    lat: -17.3387,
    lon: -63.2505,
    referencia: 'Montero, Santa Cruz (ref. urbana)',
    esAproximada: true,
  },
  'camiri': {
    slug: 'santacruz',
    ciudadGrupo: 'Camiri',
    lat: -20.0385,
    lon: -63.5283,
    referencia: 'Camiri, Santa Cruz (ref. urbana)',
    esAproximada: true,
  },
  'sucre': {
    slug: 'chuquisaca',
    ciudadGrupo: 'Sucre',
    lat: -19.0358,
    lon: -65.2598,
    referencia: 'Sucre, Chuquisaca (ref. urbana)',
    esAproximada: true,
  },
  'chuquisaca': {
    slug: 'chuquisaca',
    ciudadGrupo: 'Sucre',
    lat: -19.0358,
    lon: -65.2598,
    referencia: 'Sucre, Chuquisaca (ref. urbana)',
    esAproximada: true,
  },
  'potosi': {
    slug: 'potosi',
    ciudadGrupo: 'Potosí',
    lat: -19.5836,
    lon: -65.7531,
    referencia: 'Potosí (ref. urbana)',
    esAproximada: true,
  },
  'uyuni': {
    slug: 'potosi',
    ciudadGrupo: 'Uyuni',
    lat: -20.4628,
    lon: -66.8239,
    referencia: 'Uyuni, Potosí (ref. urbana)',
    esAproximada: true,
  },
  'tupiza': {
    slug: 'potosi',
    ciudadGrupo: 'Tupiza',
    lat: -21.4435,
    lon: -65.7188,
    referencia: 'Tupiza, Potosí (ref. urbana)',
    esAproximada: true,
  },
  'villazon': {
    slug: 'potosi',
    ciudadGrupo: 'Villazón',
    lat: -22.0866,
    lon: -65.5942,
    referencia: 'Villazón, Potosí (ref. urbana)',
    esAproximada: true,
  },
  'tarija': {
    slug: 'tarija',
    ciudadGrupo: 'Tarija',
    lat: -21.5355,
    lon: -64.7296,
    referencia: 'Tarija (ref. urbana)',
    esAproximada: true,
  },
  'yacuiba': {
    slug: 'tarija',
    ciudadGrupo: 'Yacuiba',
    lat: -22.0138,
    lon: -63.6778,
    referencia: 'Yacuiba, Tarija (ref. urbana)',
    esAproximada: true,
  },
  'bermejo': {
    slug: 'tarija',
    ciudadGrupo: 'Bermejo',
    lat: -22.7321,
    lon: -64.3372,
    referencia: 'Bermejo, Tarija (ref. urbana)',
    esAproximada: true,
  },
};

function resolverSlugDepartamento(departamento?: string | null, ciudad?: string | null): string | null {
  const claveDepto = normalizarClaveGeografica(departamento).replace(/\s+/g, '');
  if (DEPARTAMENTOS_BOLIVIA_CONFIG[claveDepto]) {
    return claveDepto;
  }
  const claveCiudad = normalizarClaveGeografica(ciudad);
  if (REFERENCIAS_POR_CIUDAD[claveCiudad]) {
    return REFERENCIAS_POR_CIUDAD[claveCiudad].slug;
  }
  return null;
}

export function resolverReferenciaWgs84Establecimiento(
  est: Establecimiento
): ReferenciaGeograficaSede | null {
  const textoCompleto = normalizarClaveGeografica(
    `${est.stb_nombre} ${est.stb_direccion ?? ''} ${est.stb_ciudad} ${est.stb_departamento}`
  );

  for (const regla of REFERENCIAS_ESPECIFICAS_POR_PATRON) {
    if (regla.coincidir(textoCompleto)) {
      return regla.ref;
    }
  }

  const claveCiudad = normalizarClaveGeografica(est.stb_ciudad);
  if (REFERENCIAS_POR_CIUDAD[claveCiudad]) {
    return REFERENCIAS_POR_CIUDAD[claveCiudad];
  }

  // Búsqueda por subcadena si la ciudad incluye texto extra (ej. "Regional Tupiza")
  for (const [clave, ref] of Object.entries(REFERENCIAS_POR_CIUDAD)) {
    if (clave.length >= 4 && textoCompleto.includes(clave)) {
      return ref;
    }
  }

  const slug = resolverSlugDepartamento(est.stb_departamento, est.stb_ciudad);
  if (!slug) {
    return null;
  }
  const deptoCfg = DEPARTAMENTOS_BOLIVIA_CONFIG[slug];
  return {
    slug,
    ciudadGrupo: est.stb_ciudad || deptoCfg.nombre,
    lat: deptoCfg.centroLat,
    lon: deptoCfg.centroLon,
    referencia: `${est.stb_ciudad || deptoCfg.nombre} (ref. departamental aprox.)`,
    esAproximada: true,
  };
}

function acortarNombreSucursal(nombre: string): string {
  return nombre
    .replace(/\s*-\s*Caja de Salud de Caminos y R\.?A\.?/gi, '')
    .replace(/^Regional\s+/i, 'Reg. ')
    .trim();
}

/**
 * Construye todos los marcadores con sus coordenadas WGS84 reales proyectadas a SVG
 * mediante la misma proyección Web Mercator usada para el GeoJSON departamental.
 */
export function construirMarcadoresRegionales(establecimientos: Establecimiento[]): MarcadorRegionalMapa[] {
  const regionales = establecimientos.filter(e => e.stb_id > 0);
  const marcadores: MarcadorRegionalMapa[] = [];

  for (const est of regionales) {
    const ref = resolverReferenciaWgs84Establecimiento(est);
    if (!ref) {
      continue;
    }
    const puntoSvg = proyectarWgs84ASvg(ref.lat, ref.lon);
    marcadores.push({
      id: est.stb_id,
      nombre: est.stb_nombre,
      nombreCorto: acortarNombreSucursal(est.stb_nombre),
      ciudad: est.stb_ciudad,
      ciudadGrupo: ref.ciudadGrupo,
      departamento: est.stb_departamento || DEPARTAMENTOS_BOLIVIA_CONFIG[ref.slug].nombre,
      departamentoSlug: ref.slug,
      tipo: est.stb_tipo,
      lat: ref.lat,
      lon: ref.lon,
      x: puntoSvg.x,
      y: puntoSvg.y,
      esAproximada: ref.esAproximada,
      referenciaUbicacion: ref.referencia,
      disponible: est.stb_estado === 'activo',
      establecimiento: est,
    });
  }

  return marcadores;
}

/**
 * Agrupa marcadores cercanos geográficamente (<= `umbralKm`) para el Nivel 1 (Vista Nacional).
 * No agrupa ciudades distantes dentro del mismo departamento (ej. Potosí y Tupiza quedan separados;
 * La Paz y El Alto se agrupan como área metropolitana).
 */
export function agruparMarcadoresPorProximidad(
  marcadores: readonly MarcadorRegionalMapa[],
  umbralKm = UMBRAL_AGRUPACION_NACIONAL_KM
): GrupoCiudadMapa[] {
  const pendientes = [...marcadores];
  const grupos: GrupoCiudadMapa[] = [];

  while (pendientes.length > 0) {
    const semilla = pendientes.shift()!;
    const miembros: MarcadorRegionalMapa[] = [semilla];

    for (let i = pendientes.length - 1; i >= 0; i -= 1) {
      const candidato = pendientes[i];
      if (distanciaKmWgs84(semilla, candidato) <= umbralKm) {
        miembros.push(candidato);
        pendientes.splice(i, 1);
      }
    }

    miembros.sort((a, b) => a.id - b.id);
    const lat = Number((miembros.reduce((s, m) => s + m.lat, 0) / miembros.length).toFixed(5));
    const lon = Number((miembros.reduce((s, m) => s + m.lon, 0) / miembros.length).toFixed(5));
    const puntoCentro = proyectarWgs84ASvg(lat, lon);
    const ciudadesUnicas = Array.from(new Set(miembros.map(m => m.ciudadGrupo)));
    const titulo =
      miembros.length === 1
        ? miembros[0].ciudad || miembros[0].ciudadGrupo
        : ciudadesUnicas.length === 1
          ? ciudadesUnicas[0]
          : `${miembros[0].ciudadGrupo}`;

    const disponibles = miembros.filter(m => m.disponible).length;
    grupos.push({
      clave: `${semilla.departamentoSlug}:${miembros.map(m => m.id).join('-')}`,
      titulo,
      departamento: semilla.departamento,
      departamentoSlug: semilla.departamentoSlug,
      lat,
      lon,
      x: puntoCentro.x,
      y: puntoCentro.y,
      cantidad: miembros.length,
      disponibles,
      esAproximada: miembros.some(m => m.esAproximada),
      marcadores: miembros,
    });
  }

  return grupos;
}

/**
 * Calcula posiciones visuales para marcadores enfocados conservando sus coordenadas SVG reales (`m.x, m.y`).
 * Solo aplica una separación mínima en abanico cuando dos sucursales prácticamente se superponen
 * bajo el nivel de zoom actual, sin modificar nunca la ubicación geográfica original.
 */
export function calcularMarcadoresDesplegados(
  marcadores: readonly MarcadorRegionalMapa[],
  zoomActual: number,
  separacionMinPx = 38
): MarcadorDesplegadoMapa[] {
  const zoomSeguro = Math.max(1, zoomActual);
  const umbralSvg = separacionMinPx / zoomSeguro;
  const resultado = marcadores.map(marcador => ({
    marcador,
    x: marcador.x,
    y: marcador.y,
    desplazado: false,
  }));

  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 0; i < resultado.length; i += 1) {
      for (let j = i + 1; j < resultado.length; j += 1) {
        const a = resultado[i];
        const b = resultado[j];
        let dx = b.x - a.x;
        let dy = b.y - a.y;
        let dist = Math.hypot(dx, dy);

        if (dist < umbralSvg) {
          if (dist < 1e-4) {
            const angulo = -Math.PI / 2 + (j * 2 * Math.PI) / Math.max(2, resultado.length);
            dx = Math.cos(angulo);
            dy = Math.sin(angulo);
            dist = 1;
          }
          const empuje = (umbralSvg - dist) * 0.55;
          const ux = dx / dist;
          const uy = dy / dist;
          a.x = Number((a.x - ux * empuje).toFixed(2));
          a.y = Number((a.y - uy * empuje).toFixed(2));
          b.x = Number((b.x + ux * empuje).toFixed(2));
          b.y = Number((b.y + uy * empuje).toFixed(2));
          a.desplazado = true;
          b.desplazado = true;
        }
      }
    }
  }

  return resultado;
}

const DEPARTAMENTOS_PROYECTADOS = BOLIVIA_DEPARTAMENTOS_GEOJSON.map(depto => ({
  slug: depto.slug,
  code: depto.code,
  nombre: depto.nombre,
  d: geoJsonRingASvgPath(depto.coordinates),
}));

export interface UbicacionEtiquetaResuelta {
  dx: number;
  dy: number;
  textAnchor: 'start' | 'middle' | 'end';
  visible: boolean;
}

export interface EntradaEtiquetaColision {
  clave: string;
  x: number;
  y: number;
  texto: string;
  radioMarcador: number;
  prioritario: boolean;
  peso: number;
}

interface CajaEtiqueta {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

function cajasSeSuperponen(a: CajaEtiqueta, b: CajaEtiqueta): boolean {
  return !(a.maxX < b.minX || a.minX > b.maxX || a.maxY < b.minY || a.minY > b.maxY);
}

/**
 * Resuelve posiciones no superpuestas para etiquetas de ciudades y sucursales bajo la escala
 * compensada actual, priorizando siempre los elementos en hover o seleccionados.
 */
export function resolverUbicacionEtiquetas(
  entradas: readonly EntradaEtiquetaColision[],
  escalaCompensada: number,
  fontSizeSvg = 27
): Map<string, UbicacionEtiquetaResuelta> {
  const resultado = new Map<string, UbicacionEtiquetaResuelta>();
  if (!entradas.length) {
    return resultado;
  }

  const ordenadas = [...entradas].sort((a, b) => {
    if (a.prioritario !== b.prioritario) return a.prioritario ? -1 : 1;
    return b.peso - a.peso;
  });

  const ocupadas: CajaEtiqueta[] = entradas.map(e => {
    const r = e.radioMarcador * escalaCompensada * 0.92;
    return { minX: e.x - r, maxX: e.x + r, minY: e.y - r, maxY: e.y + r };
  });

  const altoTexto = fontSizeSvg * escalaCompensada * 1.15;

  for (const item of ordenadas) {
    const anchoTexto = Math.max(4, item.texto.length) * fontSizeSvg * escalaCompensada * 0.56;
    const offsetPin = (item.radioMarcador + 18) * escalaCompensada;

    const candidatos: {
      dx: number;
      dy: number;
      textAnchor: 'start' | 'middle' | 'end';
      caja: CajaEtiqueta;
    }[] = [
      {
        dx: 0,
        dy: item.radioMarcador + 20,
        textAnchor: 'middle',
        caja: {
          minX: item.x - anchoTexto / 2,
          maxX: item.x + anchoTexto / 2,
          minY: item.y + offsetPin - altoTexto * 0.5,
          maxY: item.y + offsetPin + altoTexto * 0.55,
        },
      },
      {
        dx: item.radioMarcador + 16,
        dy: 1,
        textAnchor: 'start',
        caja: {
          minX: item.x + offsetPin * 0.85,
          maxX: item.x + offsetPin * 0.85 + anchoTexto,
          minY: item.y - altoTexto * 0.5,
          maxY: item.y + altoTexto * 0.5,
        },
      },
      {
        dx: -(item.radioMarcador + 16),
        dy: 1,
        textAnchor: 'end',
        caja: {
          minX: item.x - offsetPin * 0.85 - anchoTexto,
          maxX: item.x - offsetPin * 0.85,
          minY: item.y - altoTexto * 0.5,
          maxY: item.y + altoTexto * 0.5,
        },
      },
      {
        dx: 0,
        dy: -(item.radioMarcador + 20),
        textAnchor: 'middle',
        caja: {
          minX: item.x - anchoTexto / 2,
          maxX: item.x + anchoTexto / 2,
          minY: item.y - offsetPin - altoTexto * 0.55,
          maxY: item.y - offsetPin + altoTexto * 0.5,
        },
      },
    ];

    let elegido = candidatos[0];
    let colocado = false;
    for (const cand of candidatos) {
      const choca = ocupadas.some(c => cajasSeSuperponen(cand.caja, c));
      if (!choca) {
        elegido = cand;
        colocado = true;
        break;
      }
    }

    if (colocado || item.prioritario) {
      ocupadas.push(elegido.caja);
      resultado.set(item.clave, {
        dx: elegido.dx,
        dy: elegido.dy,
        textAnchor: elegido.textAnchor,
        visible: true,
      });
    } else {
      resultado.set(item.clave, {
        dx: candidatos[0].dx,
        dy: candidatos[0].dy,
        textAnchor: candidatos[0].textAnchor,
        visible: false,
      });
    }
  }

  return resultado;
}

/**
 * Construye los 9 departamentos proyectados desde el GeoJSON WGS84 oficial con su estado real en red.
 */
export function construirDepartamentosMapa(marcadores: MarcadorRegionalMapa[]): DeptoMapaLogin[] {
  return DEPARTAMENTOS_PROYECTADOS.map(depto => {
    const cfg = DEPARTAMENTOS_BOLIVIA_CONFIG[depto.slug];
    const sedesActivas = marcadores.filter(m => m.departamentoSlug === depto.slug && m.disponible);
    return {
      ...depto,
      labelX: cfg?.labelX ?? 500,
      labelY: cfg?.labelY ?? 560,
      habilitado: sedesActivas.length > 0,
      cantidadSedes: sedesActivas.length,
    };
  });
}
