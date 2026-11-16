import { Pipe, PipeTransform } from '@angular/core';

function normalizar(texto: string): string {
  return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

@Pipe({ name: 'filtrarImagen', standalone: false })
export class FiltrarImagenPipe implements PipeTransform {
  transform<T>(filas: T[], consulta: string, campos: readonly (keyof T)[]): T[] {
    const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
    if (!palabras.length) return filas;

    return filas.filter(fila => {
      const texto = normalizar(campos.map(campo => fila[campo]).join(' '));
      return palabras.every(palabra => texto.includes(palabra));
    });
  }
}
