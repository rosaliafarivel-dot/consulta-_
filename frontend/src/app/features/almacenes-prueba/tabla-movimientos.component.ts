import { Component, Input } from '@angular/core';
import { MovimientoAlp } from './almacenes-prueba.service';

/** Movimientos con sus lotes; `producto` oculta la columna cuando todos son del mismo (Kardex). */
@Component({
  standalone: false,
  selector: 'app-alp-tabla-movimientos',
  template: `
    <div class="alp-tabla"><table>
      <thead><tr><th>Fecha</th><th *ngIf="producto">Producto</th><th>Tipo</th><th class="num">Cantidad</th><th class="num">Saldo</th><th>Lotes</th><th>Referencia</th><th>Destino o proveedor</th><th>Registró</th></tr></thead>
      <tbody><tr *ngFor="let m of filas">
        <td class="fecha">{{ m.fecha | date:'dd/MM/yyyy' }}</td>
        <td *ngIf="producto">{{ m.nombre }}<small>{{ m.codigo }}</small></td>
        <td><app-status-chip [tono]="m.tipo === 'entrada' ? 'success' : 'info'" [icono]="m.tipo === 'entrada' ? 'arrow-down' : 'arrow-up'" [texto]="m.tipo === 'entrada' ? 'Entrada' : 'Salida'"></app-status-chip></td>
        <td class="num">{{ m.cantidad | number:'1.0-3' }}</td>
        <td class="num">{{ m.saldo_nuevo | number:'1.0-3' }}<small>antes {{ m.saldo_anterior | number:'1.0-3' }}</small></td>
        <td>{{ m.lotes || '—' }}</td>
        <td>{{ m.referencia || '—' }}<small *ngIf="m.observacion">{{ m.observacion }}</small></td>
        <td>{{ m.destino || m.proveedor || '—' }}<small *ngIf="m.destino && m.proveedor">{{ m.proveedor }}</small></td>
        <td>{{ m.usuario || 'No registrado' }}</td>
      </tr></tbody>
    </table></div>`,
})
export class TablaMovimientosComponent {
  @Input() filas: MovimientoAlp[] = [];
  @Input() producto = true;
}
