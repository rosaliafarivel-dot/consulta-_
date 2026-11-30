import { Component } from '@angular/core';
import { Asegurado } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';

interface ResultadoValidacion {
  valido: boolean;
  asegurado?: Asegurado;
  mensaje: string;
}

@Component({
  standalone: false,
  selector: 'app-validar-derechos',
  templateUrl: './validar-derechos.page.html',
  styleUrls: ['./validar-derechos.page.scss']
})
export class ValidarDerechosPage {
  ci = '';
  resultado: ResultadoValidacion | null = null;
  verificando = false;

  constructor(private aseguradoService: AseguradoService) {}

  validar(): void {
    if (!this.ci.trim()) return;
    this.verificando = true;
    this.resultado = null;

    this.aseguradoService.validarDerechos(this.ci.trim()).subscribe(res => {
      this.resultado = res;
      this.verificando = false;
    });
  }

  limpiar(): void {
    this.ci = '';
    this.resultado = null;
  }
}
