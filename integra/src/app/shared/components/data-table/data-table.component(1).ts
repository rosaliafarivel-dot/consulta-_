import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Definición de una columna de la tabla de datos. */
export interface ColumnaTabla {
  clave: string;
  titulo: string;
  alineacion?: 'start' | 'end' | 'center';
  numerico?: boolean;
}

/**
 * Tabla de datos semántica, responsiva y accesible. Cabecera fija, filas cebra,
 * columnas numéricas alineadas a la derecha con `num-tabular`, y filas
 * opcionalmente clicables (teclado + ratón) que emiten `filaSeleccionada`.
 */
@Component({
  standalone: false,
  selector: 'app-data-table',
  templateUrl: './data-table.component.html',
  styleUrls: ['./data-table.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DataTableComponent {
  @Input() columnas: ColumnaTabla[] = [];
  @Input() filas: Record<string, any>[] = [];
  @Input() filasClicables = false;
  @Input() mensajeVacio = 'Sin datos';
  @Output() filaSeleccionada = new EventEmitter<Record<string, any>>();

  alineacion(col: ColumnaTabla): 'start' | 'end' | 'center' {
    return col.alineacion ?? (col.numerico ? 'end' : 'start');
  }

  seleccionar(fila: Record<string, any>): void {
    if (this.filasClicables) {
      this.filaSeleccionada.emit(fila);
    }
  }

  alPresionarTecla(evento: KeyboardEvent, fila: Record<string, any>): void {
    if (!this.filasClicables) return;
    if (evento.key === 'Enter' || evento.key === ' ' || evento.key === 'Spacebar') {
      evento.preventDefault();
      this.filaSeleccionada.emit(fila);
    }
  }
}
