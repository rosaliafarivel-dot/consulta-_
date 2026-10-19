import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false, selector: 'app-reserva-fichas', templateUrl: './reserva-fichas.page.html' })
export class ReservaFichasPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  constructor(private moduloService: ModuloService) {}
  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => { this.modulo = m.find(x => x.mdl_id === 3) ?? null; });
    this.moduloService.obtenerMenusDeModulo(3).subscribe(items => this.menuItems = items);
  }
}
