import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false, selector: 'app-internacion', templateUrl: './internacion.page.html' })
export class InternacionPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  constructor(private moduloService: ModuloService) {}
  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => { this.modulo = m.find(x => x.mdl_id === 9) ?? null; });
    this.moduloService.obtenerMenusDeModulo(9).subscribe(items => this.menuItems = items);
  }
}
