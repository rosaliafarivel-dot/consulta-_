import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Cama } from '../../../core/models/internacion.model';

/** Lista seleccionable de camas disponibles, reutilizable fuera de Internación. */
@Component({
  standalone: false,
  selector: 'app-cama-selector',
  templateUrl: './cama-selector.component.html',
  styleUrls: ['./cama-selector.component.scss']
})
export class CamaSelectorComponent {
  @Input() camas: Cama[] = [];
  @Output() seleccionada = new EventEmitter<Cama>();

  seleccionar(cama: Cama): void {
    this.seleccionada.emit(cama);
  }
}
