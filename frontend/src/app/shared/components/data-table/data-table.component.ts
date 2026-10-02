import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output } from '@angular/core';

/** Definición de una columna de la tabla de datos. */
export interface ColumnaTabla {
  clave: string;
  titulo: string;
  alineacion?: 'start' | 'end' | 'center';
  numerico?: boolean;
  /** La celda es una URL de imagen (miniatura); si viene vacía se muestra un icono. */
  imagen?: boolean;
}

/** Botón de icono por fila (editar, QR, baja…). Aparece en una columna extra al final. */
export interface AccionTabla {
  id: string;
  /** Nombre de un icono de Ionicons, p. ej. 'qr-code-outline'. */
  icono: string;
  titulo: string;
  tono?: 'primary' | 'danger' | 'success' | 'warning' | 'medium';
  /** Si devuelve false la acción no se muestra en esa fila. */
  visible?: (fila: Record<string, any>) => boolean;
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
  /** Botones de icono por fila (opcional). Si está vacío la tabla se ve igual que antes. */
  @Input() acciones: AccionTabla[] = [];
  @Output() accionEjecutada = new EventEmitter<{ accion: string; fila: Record<string, any> }>();

  alineacion(col: ColumnaTabla): 'start' | 'end' | 'center' {
    return col.alineacion ?? (col.numerico ? 'end' : 'start');
  }

  seleccionar(fila: Record<string, any>): void {
    if (this.filasClicables) {
      this.filaSeleccionada.emit(fila);
    }
  }

  accionesDe(fila: Record<string, any>): AccionTabla[] {
    return this.acciones.filter(a => !a.visible || a.visible(fila));
  }

  ejecutar(evento: Event, accion: AccionTabla, fila: Record<string, any>): void {
    // El clic en un icono no debe abrir la ficha de la fila.
    evento.stopPropagation();
    this.accionEjecutada.emit({ accion: accion.id, fila });
  }

  alPresionarTecla(evento: KeyboardEvent, fila: Record<string, any>): void {
    // Enter/espacio sobre un botón de acción lo activa él, no la fila.
    if (evento.target !== evento.currentTarget) return;
    if (!this.filasClicables) return;
    if (evento.key === 'Enter' || evento.key === ' ' || evento.key === 'Spacebar') {
      evento.preventDefault();
      this.filaSeleccionada.emit(fila);
    }
  }
}
