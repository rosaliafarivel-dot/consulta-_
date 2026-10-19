import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type TonoEstado = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

/**
 * Pastilla de estado accesible. El estado nunca se comunica sólo por color:
 * siempre se acompaña de un icono más el texto. Si no se pasa `icono`, se
 * elige uno por defecto según el `tono`.
 */
@Component({
  standalone: false,
  selector: 'app-status-chip',
  templateUrl: './status-chip.component.html',
  styleUrls: ['./status-chip.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatusChipComponent {
  @Input() tono: TonoEstado = 'neutral';
  @Input() texto = '';
  @Input() icono?: string;

  private static readonly ICONOS: Record<TonoEstado, string> = {
    success: 'checkmark-circle',
    warning: 'warning',
    danger: 'alert-circle',
    info: 'information-circle',
    neutral: 'ellipse'
  };

  get iconoResuelto(): string {
    return this.icono ?? StatusChipComponent.ICONOS[this.tono];
  }
}
