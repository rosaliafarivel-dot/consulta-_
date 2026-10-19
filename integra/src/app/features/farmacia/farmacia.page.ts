import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false,
  selector: 'app-farmacia',
  templateUrl: './farmacia.page.html'
})
export class FarmaciaPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];

  constructor(private moduloService: ModuloService) {}

  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => {
      this.modulo = m.find(x => x.mdl_ruta === '/farmacia') ?? null;
    });
    this.moduloService.obtenerMenusDeModulo(5).subscribe(items => this.menuItems = items);
  }
}
