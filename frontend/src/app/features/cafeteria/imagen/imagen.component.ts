import { Component, Input, OnChanges } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';

/**
 * Miniatura de un artículo. Descarga la imagen con JWT y la guarda en memoria por
 * (artículo + nombre de archivo): si la imagen cambia, el nombre cambia y se vuelve a pedir.
 */
@Component({
  standalone: false,
  selector: 'app-caf-imagen',
  template: `
    <img *ngIf="url" [src]="url" [alt]="alt" loading="lazy" />
    <ion-icon *ngIf="!url" name="cafe-outline" class="sin-imagen"></ion-icon>
  `,
  styles: [`
    :host { display: block; width: 100%; height: 100%; }
    img { width: 100%; height: 100%; object-fit: cover; display: block; border-radius: inherit; }
    .sin-imagen { width: 100%; height: 100%; padding: 22%; box-sizing: border-box; color: var(--ion-color-medium); opacity: .6; }
  `]
})
export class CafImagenComponent implements OnChanges {
  /** URLs ya descargadas, compartidas por todas las instancias. */
  private static readonly cache = new Map<string, string>();

  @Input() articuloId!: number;
  /** Nombre del archivo (art_imagen). Vacío = sin imagen. */
  @Input() archivo: string | null | undefined;
  @Input() alt = '';
  url: string | null = null;

  constructor(private cafService: CafeteriaService) {}

  ngOnChanges(): void {
    this.url = null;
    if (!this.archivo) { return; }
    const clave = `${this.articuloId}:${this.archivo}`;
    const guardada = CafImagenComponent.cache.get(clave);
    if (guardada) { this.url = guardada; return; }
    this.cafService.obtenerImagen(this.articuloId).subscribe({
      next: blob => {
        const u = URL.createObjectURL(blob);
        CafImagenComponent.cache.set(clave, u);
        if (`${this.articuloId}:${this.archivo}` === clave) { this.url = u; }
      },
      error: () => { this.url = null; } // sin imagen: se queda el icono
    });
  }
}
