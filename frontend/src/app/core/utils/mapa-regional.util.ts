import { Establecimiento } from '../models/medico.model';

const CENTROS_REGIONALES: Record<string, [number, number]> = {
  'la paz': [-16.500, -68.150],
  'el alto': [-16.500, -68.190],
  'cochabamba': [-17.382, -66.160],
  'santa cruz': [-17.786, -63.181],
  'santa cruz de la sierra': [-17.786, -63.181],
  'oruro': [-17.972, -67.093],
  'potosi': [-19.584, -65.753],
  'chuquisaca': [-19.033, -65.263],
  'sucre': [-19.033, -65.263],
  'tarija': [-21.535, -64.730],
  'beni': [-14.832, -64.903],
  'trinidad': [-14.832, -64.903],
  'pando': [-11.027, -68.769],
  'cobija': [-11.027, -68.769],
  'riberalta': [-11.010, -66.053],
  'yacuiba': [-22.016, -63.678],
  'uyuni': [-20.459, -66.826],
};

function claveRegion(valor?: string): string {
  return (valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function centroDeSede(sede?: Establecimiento): [number, number] | undefined {
  return CENTROS_REGIONALES[claveRegion(sede?.stb_ciudad)]
    ?? CENTROS_REGIONALES[claveRegion(sede?.stb_departamento)];
}
