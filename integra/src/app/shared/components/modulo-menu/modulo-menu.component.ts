import { Component, Input, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { ItemMenu } from '../../../core/models/modulo.model';

@Component({
  standalone: false,
  selector: 'app-modulo-menu',
  templateUrl: './modulo-menu.component.html'
})
export class ModuloMenuComponent implements OnInit {
  @Input() items: ItemMenu[] = [];
  @Input() moduloNombre = '';

  rutaActiva = '';

  constructor(private router: Router) {}

  ngOnInit(): void {
    this.rutaActiva = this.router.url;
  }

  navegar(ruta: string): void {
    this.router.navigateByUrl(ruta);
  }

  esRutaActiva(ruta: string): boolean {
    return this.rutaActiva.startsWith(ruta);
  }
}
