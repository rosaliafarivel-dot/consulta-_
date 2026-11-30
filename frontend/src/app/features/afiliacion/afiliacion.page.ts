import { Component, OnInit } from '@angular/core';
import { ItemMenu, Modulo } from '../../core/models/modulo.model';
import { ModuloService } from '../../core/services/modulo.service';

@Component({
  standalone: false,
  selector: 'app-afiliacion',
  templateUrl: './afiliacion.page.html',
  styleUrls: ['./afiliacion.page.scss']
})
export class AfiliacionPage implements OnInit {
  modulo: Modulo | null = null;
  menuItems: ItemMenu[] = [];
  menuAbierto = false;

  constructor(private moduloService: ModuloService) {}

  ngOnInit(): void {
    this.moduloService.obtenerModulos().subscribe(modulos => {
      this.modulo = modulos.find(m => m.mdl_ruta === '/afiliacion') ?? null;
    });
    this.moduloService.obtenerMenusDeModulo(2).subscribe(items => {
      this.menuItems = items;
    });
  }

  toggleMenu(): void {
    this.menuAbierto = !this.menuAbierto;
  }
}
