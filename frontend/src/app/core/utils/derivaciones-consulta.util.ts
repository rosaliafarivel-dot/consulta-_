import { Especialidad } from '../models/medico.model';

export const CODIGOS_INTERNOS_POLICLINICO = new Set([
  'MG', 'MGE9',
  'MF',
  'MI',
  'GIN', 'GIN9',
  'ODO', 'ODO9',
  'CAR', 'CAR9',
  'PED', 'PED9',
  'OBS',
  'OFT', 'OFT9',
  'TRA', 'TRA9',
  'CIR',
  'LAB',
]);

export const CODIGOS_NIVEL2_O_EXTERNOS = new Set([
  'NEU', 'NEU9',
  'DER', 'DER9',
  'END', 'END9',
  'NEF',
  'ONC',
  'PSI',
  'URO',
  'REU',
  'CIPED',
  'CAPED',
  'CIRVAS',
  'OFTPED',
]);

export function esMedicinaGeneralEsp(esp?: Especialidad | null): boolean {
  if (!esp) return false;
  const cod = String(esp.spc_codigo || '').trim().toUpperCase();
  if (cod === 'MG' || cod === 'MGE9') return true;
  return esp.spc_nombre.toLowerCase().includes('medicina general');
}

export function esEspecialidadInternaPoliclinico(esp: Especialidad): boolean {
  const cod = String(esp.spc_codigo || '').trim().toUpperCase();
  if (cod && CODIGOS_INTERNOS_POLICLINICO.has(cod)) return true;
  if (cod && CODIGOS_NIVEL2_O_EXTERNOS.has(cod)) return false;
  const nom = esp.spc_nombre.toLowerCase();
  return [
    'medicina general', 'medicina familiar', 'medicina interna',
    'ginecolog', 'odontolog', 'cardiolog', 'pediatr', 'obstetric',
    'oftalmolog', 'traumatolog', 'cirug',
  ].some(p => nom.includes(p)) && !nom.includes('pediátrica') && !nom.includes('neurolog');
}

export function puedeDerivarAExterno(origen?: Especialidad | null): boolean {
  return !esMedicinaGeneralEsp(origen);
}

export function especialidadesDestinoPermitidas(
  todas: Especialidad[],
  origen?: Especialidad | null,
  modo: 'INTERNA' | 'EXTERNA' | 'TRANSFERENCIA' = 'INTERNA'
): Especialidad[] {
  if (esMedicinaGeneralEsp(origen)) {
    if (modo === 'EXTERNA' || modo === 'TRANSFERENCIA') return [];
    return todas.filter(e => esEspecialidadInternaPoliclinico(e) && !esMedicinaGeneralEsp(e));
  }
  return todas;
}
