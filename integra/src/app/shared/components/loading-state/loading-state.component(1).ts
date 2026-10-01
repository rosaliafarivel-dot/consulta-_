import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

/**
 * Estado de carga centrado: spinner de marca + texto.
 */
@Component({
  standalone: false,
  selector: 'app-loading-state',
  templateUrl: './loading-state.component.html',
  styleUrls: ['./loading-state.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LoadingStateComponent {
  @Input() texto = 'Cargando…';
}
