import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Banda de éxito en línea (no pantalla completa): tarjeta redondeada con
 * fondo suave de éxito, icono, título, subtítulo opcional y una zona de
 * proyección para botones de acción.
 */
@Component({
  standalone: false,
  selector: 'app-success-inline',
  templateUrl: './success-inline.component.html',
  styleUrls: ['./success-inline.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SuccessInlineComponent {
  @Input() titulo = '';
  @Input() subtitulo?: string;
}
