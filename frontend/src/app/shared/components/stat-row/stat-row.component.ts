import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * Contenedor responsivo que dispone en cuadrícula las tarjetas KPI
 * (`<app-stat-card>`) proyectadas.
 */
@Component({
  standalone: false,
  selector: 'app-stat-row',
  templateUrl: './stat-row.component.html',
  styleUrls: ['./stat-row.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class StatRowComponent {}
