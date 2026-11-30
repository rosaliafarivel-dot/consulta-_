import { Pipe, PipeTransform } from '@angular/core';

const normalizar = (texto: string): string =>
  texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');

@Pipe({ name: 'filtrarInternacion', standalone: false })
export class FiltrarInternacionPipe implements PipeTransform {
  transform<T>(filas: T[], consulta: string, campos: (keyof T)[]): T[] {
    const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
    if (!palabras.length) return filas;

    return filas.filter(fila => {
      const texto = normalizar(campos.map(campo => fila[campo]).join(' '));
      return palabras.every(palabra => texto.includes(palabra));
    });
  }
}
