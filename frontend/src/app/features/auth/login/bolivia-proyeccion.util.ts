import { BOLIVIA_DEPARTAMENTOS_GEOJSON } from '../../../shared/data/bolivia-departamentos.geojson';

export interface CoordenadaWgs84 {
  lat: number;
  lon: number;
}

export interface PuntoSvg {
  x: number;
  y: number;
}

export interface EstadoCamaraMapa {
  cx: number;
  cy: number;
  zoom: number;
}

export const MAPA_BOLIVIA_VIEWBOX_ANCHO = 1000;
export const MAPA_BOLIVIA_VIEWBOX_ALTO = 1120;
const MAPA_PADDING_SVG = 34;

export const CAMARA_NACIONAL_INICIAL: EstadoCamaraMapa = {
  cx: MAPA_BOLIVIA_VIEWBOX_ANCHO / 2,
  cy: MAPA_BOLIVIA_VIEWBOX_ALTO / 2,
  zoom: 1,
};

const DEG_TO_RAD = Math.PI / 180;
const RADIO_TIERRA_KM = 6371;

function aMercatorX(lon: number): number {
  return lon * DEG_TO_RAD;
}

function aMercatorY(lat: number): number {
  const latLimitada = Math.max(-85, Math.min(85, lat));
  return Math.log(Math.tan(Math.PI / 4 + (latLimitada * DEG_TO_RAD) / 2));
}

interface LimitesMercator {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  escala: number;
  offsetX: number;
  offsetY: number;
}

function calcularLimitesMercator(): LimitesMercator {
  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const depto of BOLIVIA_DEPARTAMENTOS_GEOJSON) {
    for (const [lon, lat] of depto.coordinates) {
      const mx = aMercatorX(lon);
      const my = aMercatorY(lat);
      if (mx < minX) minX = mx;
      if (mx > maxX) maxX = mx;
      if (my < minY) minY = my;
      if (my > maxY) maxY = my;
    }
  }

  const anchoMercator = Math.max(1e-9, maxX - minX);
  const altoMercator = Math.max(1e-9, maxY - minY);
  const anchoUtil = MAPA_BOLIVIA_VIEWBOX_ANCHO - MAPA_PADDING_SVG * 2;
  const altoUtil = MAPA_BOLIVIA_VIEWBOX_ALTO - MAPA_PADDING_SVG * 2;
  const escala = Math.min(anchoUtil / anchoMercator, altoUtil / altoMercator);

  const anchoProyectado = anchoMercator * escala;
  const altoProyectado = altoMercator * escala;

  return {
    minX,
    maxX,
    minY,
    maxY,
    escala,
    offsetX: (MAPA_BOLIVIA_VIEWBOX_ANCHO - anchoProyectado) / 2,
    offsetY: (MAPA_BOLIVIA_VIEWBOX_ALTO - altoProyectado) / 2,
  };
}

const LIMITES_BOLIVIA = calcularLimitesMercator();

/**
 * Proyecta una coordenada WGS84 (EPSG:4326) al sistema de coordenadas SVG
 * utilizando proyección Web Mercator uniforme compartida con los polígonos GeoJSON.
 */
export function proyectarWgs84ASvg(lat: number, lon: number): PuntoSvg {
  const mx = aMercatorX(lon);
  const my = aMercatorY(lat);
  return {
    x: Number((LIMITES_BOLIVIA.offsetX + (mx - LIMITES_BOLIVIA.minX) * LIMITES_BOLIVIA.escala).toFixed(2)),
    y: Number((LIMITES_BOLIVIA.offsetY + (LIMITES_BOLIVIA.maxY - my) * LIMITES_BOLIVIA.escala).toFixed(2)),
  };
}

/**
 * Convierte un anillo de coordenadas GeoJSON [lon, lat] a una cadena SVG `d`.
 */
export function geoJsonRingASvgPath(coordinates: readonly (readonly [number, number])[]): string {
  if (!coordinates.length) {
    return '';
  }
  const comandos: string[] = [];
  for (let i = 0; i < coordinates.length; i += 1) {
    const [lon, lat] = coordinates[i];
    const punto = proyectarWgs84ASvg(lat, lon);
    comandos.push(`${i === 0 ? 'M' : 'L'}${punto.x} ${punto.y}`);
  }
  comandos.push('Z');
  return comandos.join(' ');
}

/**
 * Calcula el centroide geométrico proyectado en SVG de un polígono GeoJSON.
 */
export function centroideSvgRing(coordinates: readonly (readonly [number, number])[]): PuntoSvg {
  if (!coordinates.length) {
    return { x: CAMARA_NACIONAL_INICIAL.cx, y: CAMARA_NACIONAL_INICIAL.cy };
  }
  let sumaX = 0;
  let sumaY = 0;
  for (const [lon, lat] of coordinates) {
    const p = proyectarWgs84ASvg(lat, lon);
    sumaX += p.x;
    sumaY += p.y;
  }
  return {
    x: Number((sumaX / coordinates.length).toFixed(2)),
    y: Number((sumaY / coordinates.length).toFixed(2)),
  };
}

/**
 * Evalúa por ray-casting si una coordenada WGS84 se encuentra dentro de un polígono [lon, lat][].
 */
export function puntoEnPoligonoWgs84(
  lat: number,
  lon: number,
  coordinates: readonly (readonly [number, number])[]
): boolean {
  let dentro = false;
  for (let i = 0, j = coordinates.length - 1; i < coordinates.length; j = i++) {
    const xi = coordinates[i][0];
    const yi = coordinates[i][1];
    const xj = coordinates[j][0];
    const yj = coordinates[j][1];
    const cruzaY = (yi > lat) !== (yj > lat);
    if (cruzaY) {
      const xInterseccion = ((xj - xi) * (lat - yi)) / (yj - yi || 1e-12) + xi;
      if (lon < xInterseccion) {
        dentro = !dentro;
      }
    }
  }
  return dentro;
}

/**
 * Distancia geodésica aproximada (Haversine) en kilómetros entre dos coordenadas WGS84.
 */
export function distanciaKmWgs84(a: CoordenadaWgs84, b: CoordenadaWgs84): number {
  const dLat = (b.lat - a.lat) * DEG_TO_RAD;
  const dLon = (b.lon - a.lon) * DEG_TO_RAD;
  const lat1 = a.lat * DEG_TO_RAD;
  const lat2 = b.lat * DEG_TO_RAD;
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * RADIO_TIERRA_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Limita el centro y zoom de la cámara para mantener a Bolivia siempre visible dentro del lienzo SVG.
 */
export function limitarCamaraMapa(camara: EstadoCamaraMapa, zoomMin = 1, zoomMax = 10): EstadoCamaraMapa {
  const zoom = Math.max(zoomMin, Math.min(zoomMax, camara.zoom));
  const mitadVisibleX = MAPA_BOLIVIA_VIEWBOX_ANCHO / (2 * zoom);
  const mitadVisibleY = MAPA_BOLIVIA_VIEWBOX_ALTO / (2 * zoom);

  const minCx = zoom <= 1.01 ? CAMARA_NACIONAL_INICIAL.cx : Math.max(120, mitadVisibleX * 0.45);
  const maxCx =
    zoom <= 1.01
      ? CAMARA_NACIONAL_INICIAL.cx
      : Math.min(MAPA_BOLIVIA_VIEWBOX_ANCHO - 120, MAPA_BOLIVIA_VIEWBOX_ANCHO - mitadVisibleX * 0.45);
  const minCy = zoom <= 1.01 ? CAMARA_NACIONAL_INICIAL.cy : Math.max(120, mitadVisibleY * 0.45);
  const maxCy =
    zoom <= 1.01
      ? CAMARA_NACIONAL_INICIAL.cy
      : Math.min(MAPA_BOLIVIA_VIEWBOX_ALTO - 120, MAPA_BOLIVIA_VIEWBOX_ALTO - mitadVisibleY * 0.45);

  const cx = minCx > maxCx ? CAMARA_NACIONAL_INICIAL.cx : Math.max(minCx, Math.min(maxCx, camara.cx));
  const cy = minCy > maxCy ? CAMARA_NACIONAL_INICIAL.cy : Math.max(minCy, Math.min(maxCy, camara.cy));

  return { cx, cy, zoom };
}

/**
 * Calcula automáticamente el centro y nivel de zoom óptimos para encuadrar un conjunto de puntos SVG.
 */
export function calcularCamaraParaPuntos(
  puntos: readonly PuntoSvg[],
  zoomMin = 3.2,
  zoomMax = 7.2,
  margenBaseSvg = 95
): EstadoCamaraMapa {
  if (!puntos.length) {
    return { ...CAMARA_NACIONAL_INICIAL };
  }

  let minX = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  for (const p of puntos) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const spanX = Math.max(maxX - minX, 38) + margenBaseSvg;
  const spanY = Math.max(maxY - minY, 38) + margenBaseSvg;

  const zoomX = MAPA_BOLIVIA_VIEWBOX_ANCHO / spanX;
  const zoomY = MAPA_BOLIVIA_VIEWBOX_ALTO / spanY;
  const zoomCalculado = Math.min(zoomX, zoomY);

  return limitarCamaraMapa({ cx, cy, zoom: Math.max(zoomMin, Math.min(zoomMax, zoomCalculado)) }, 1, zoomMax);
}

export function formatearViewBoxCamara(camara: EstadoCamaraMapa): string {
  const ancho = MAPA_BOLIVIA_VIEWBOX_ANCHO / camara.zoom;
  const alto = MAPA_BOLIVIA_VIEWBOX_ALTO / camara.zoom;
  const x = camara.cx - ancho / 2;
  const y = camara.cy - alto / 2;
  return `${x.toFixed(2)} ${y.toFixed(2)} ${ancho.toFixed(2)} ${alto.toFixed(2)}`;
}

export interface PosicionLuzPorcentaje {
  xPct: number;
  yPct: number;
}

/**
 * Calcula la posición porcentual [xPct, yPct] de la iluminación ambiental sobre el contenedor
 * del mapa a partir de las coordenadas SVG proyectadas, la cámara activa (cx, cy, zoom)
 * y las dimensiones actuales del lienzo (respetando preserveAspectRatio="xMidYMid meet").
 */
export function calcularPosicionLuzPorcentaje(
  punto: PuntoSvg,
  camara: EstadoCamaraMapa,
  lienzoAncho = 0,
  lienzoAlto = 0
): PosicionLuzPorcentaje {
  const anchoVisible = MAPA_BOLIVIA_VIEWBOX_ANCHO / Math.max(1, camara.zoom);
  const altoVisible = MAPA_BOLIVIA_VIEWBOX_ALTO / Math.max(1, camara.zoom);
  const vx = camara.cx - anchoVisible / 2;
  const vy = camara.cy - altoVisible / 2;

  let xPct: number;
  let yPct: number;

  if (lienzoAncho > 0 && lienzoAlto > 0) {
    const escala = Math.min(lienzoAncho / anchoVisible, lienzoAlto / altoVisible);
    const offX = (lienzoAncho - anchoVisible * escala) / 2;
    const offY = (lienzoAlto - altoVisible * escala) / 2;
    xPct = ((offX + (punto.x - vx) * escala) / lienzoAncho) * 100;
    yPct = ((offY + (punto.y - vy) * escala) / lienzoAlto) * 100;
  } else {
    xPct = ((punto.x - vx) / anchoVisible) * 100;
    yPct = ((punto.y - vy) / altoVisible) * 100;
  }

  return {
    xPct: Number(Math.max(-15, Math.min(115, xPct)).toFixed(2)),
    yPct: Number(Math.max(-15, Math.min(115, yPct)).toFixed(2)),
  };
}

/**
 * Calcula la duración de la transición de cámara entre 550 ms y 950 ms según la distancia
 * recorrida y la variación de escala del zoom.
 */
export function calcularDuracionCamaraMs(
  origen: EstadoCamaraMapa,
  destino: EstadoCamaraMapa
): number {
  const distSvg = Math.hypot(destino.cx - origen.cx, destino.cy - origen.cy);
  const deltaZoom = Math.abs(
    Math.log2(Math.max(1, destino.zoom) / Math.max(1, origen.zoom))
  );
  const duracion = Math.round(560 + Math.min(240, distSvg * 0.48) + Math.min(150, deltaZoom * 38));
  return Math.max(550, Math.min(950, duracion));
}
