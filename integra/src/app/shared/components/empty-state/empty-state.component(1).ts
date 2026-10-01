import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Estado vacío autocontenido. Reutiliza el lenguaje visual de la clase global
 * `.sin-resultados` (icono grande atenuado + título + subtítulo opcional).
 */
@Component({
  standalone: false,
  selector: 'app-empty-state',
  templateUrl: './empty-state.component.html',
  styleUrls: ['./empty-state.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class EmptyStateComponent {
  @Input() icono = 'documents-outline';
  @Input() titulo = '';
  @Input() subtitulo?: string;
}
