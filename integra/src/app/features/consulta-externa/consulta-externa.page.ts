import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false, selector: 'app-consulta-externa', templateUrl: './consulta-externa.page.html' })
export class ConsultaExternaPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  constructor(private moduloService: ModuloService) {}
  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(m => { this.modulo = m.find(x => x.mdl_id === 4) ?? null; });
    this.moduloService.obtenerMenusDeModulo(4).subscribe(items => this.menuItems = items);
  }
}
