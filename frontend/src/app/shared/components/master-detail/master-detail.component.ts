import { Component, EventEmitter, Input, Output } from '@angular/core';
import { BreakpointService } from '../../../core/services/breakpoint.service';

/**
 * Patrón maestro-detalle responsivo. En pantallas anchas (tablet+escritorio)
 * muestra lista y detalle lado a lado; en teléfono alterna entre lista y
 * detalle según `seleccionActiva`, con una barra de retorno en el detalle.
 */
@Component({
  standalone: false,
  selector: 'app-master-detail',
  templateUrl: './master-detail.component.html',
  styleUrls: ['./master-detail.component.scss']
})
export class MasterDetailComponent {
  @Input() seleccionActiva = false;
  @Input() tituloDetalleMovil?: string;
  @Output() volver = new EventEmitter<void>();

  constructor(public bp: BreakpointService) {}
}
