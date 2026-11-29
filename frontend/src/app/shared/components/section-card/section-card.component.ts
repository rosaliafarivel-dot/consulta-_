import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Contenedor de tarjeta con cabecera de sección opcional en mayúsculas.
 * Generaliza la combinación de las clases globales `.tarjeta` + `.seccion-titulo`.
 */
@Component({
  standalone: false,
  selector: 'app-section-card',
  templateUrl: './section-card.component.html',
  styleUrls: ['./section-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SectionCardComponent {
  @Input() titulo?: string;
}
