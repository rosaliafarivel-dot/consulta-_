import { Injectable, signal } from '@angular/core';

/** Pendientes que un módulo muestra junto a sus opciones del menú lateral (ruta → cantidad). */
@Injectable({ providedIn: 'root' })
export class ContadoresMenuService {
  readonly porRuta = signal<Record<string, number>>({});
}
