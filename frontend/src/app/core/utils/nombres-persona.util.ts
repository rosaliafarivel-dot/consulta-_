export function nombreSinTildes(valor: string): string {
  return valor.normalize('NFD').replace(/[Nn]\u0303/gu, letra => letra.normalize('NFC')).replace(/\p{M}/gu, '');
}

export function sanearNombrePersona(valor: string): string {
  return nombreSinTildes(valor).toUpperCase().replace(/[^A-ZÑ ]/g, ' ').replace(/ +/g, ' ');
}
