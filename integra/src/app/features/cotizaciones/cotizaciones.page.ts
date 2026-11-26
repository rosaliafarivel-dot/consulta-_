import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false,
  selector: 'app-cotizaciones',
  host: { class: 'gestion-tema' },
  templateUrl: './cotizaciones.page.html',
  styleUrls: ['./cotizaciones.page.scss']
})
export class CotizacionesPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];

  constructor(private moduloService: ModuloService) {}

  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(modulos => {
      this.modulo = modulos.find(m => m.mdl_ruta === '/cotizaciones') ?? null;
    });
    this.moduloService.obtenerMenusDeModulo(23).subscribe(items => {
      this.menuItems = items;
    });
  }
}
