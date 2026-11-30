import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false, selector: 'app-uti', templateUrl: './uti.page.html' })
export class UtiPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  constructor(private moduloService: ModuloService) {}
  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => { this.modulo = m.find(x => x.mdl_id === 11) ?? null; });
    this.moduloService.obtenerMenusDeModulo(11).subscribe(items => this.menuItems = items);
  }
}
