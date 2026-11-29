import { Component, OnInit } from '@angular/core';
import { Establecimiento } from '../../../core/models/medico.model';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';

@Component({
  standalone: false,
  selector: 'app-establecimientos',
  templateUrl: './establecimientos.page.html',
  styleUrls: ['./establecimientos.page.scss']
})
export class EstablecimientosPage implements OnInit {
  establecimientos: Establecimiento[] = [];
  cargando = true;

  constructor(private establecimientoService: EstablecimientoService) {}

  ngOnInit(): void {
    this.establecimientoService.listarEstablecimientos().subscribe(lista => {
      this.establecimientos = lista;
      this.cargando = false;
    });
  }

  colorEstado(estado: string): string {
    return estado === 'activo' ? 'success' : 'medium';
  }
}
