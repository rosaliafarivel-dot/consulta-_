import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

export type TonoStat = 'primary' | 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Tarjeta KPI: número grande tabular, etiqueta debajo y una insignia de icono
 * opcional teñida por `tono`.
 */
@Component({
  standalone: false,
  selector: 'app-stat-card',
  templateUrl: './stat-card.component.html',
  styleUrls: ['./stat-card.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatCardComponent {
  @Input() valor: string | number = '';
  @Input() etiqueta = '';
  @Input() icono?: string;
  @Input() tono: TonoStat = 'primary';
}
