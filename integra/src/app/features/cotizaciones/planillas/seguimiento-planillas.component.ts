import { Component, EventEmitter, HostListener, inject, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';
import { RegistroSeguimiento, RespuestaSeguimiento, SeguimientoPlanillasService } from './seguimiento-planillas.service';

@Component({
  standalone: false,
  selector: 'app-seguimiento-planillas',
  templateUrl: './seguimiento-planillas.component.html',
  styleUrls: ['./seguimiento-planillas.component.scss'],
})
export class SeguimientoPlanillasComponent implements OnInit, OnDestroy {
  @Output() detalle = new EventEmitter<RegistroSeguimiento>();
  consulta = '';
  categoria = 'PENDIENTE';
  orden = 'asc';
  cargando = false;
  error = '';
  datos: RespuestaSeguimiento | null = null;
  seleccionado: RegistroSeguimiento | null = null;
  private peticion?: Subscription;
  private temporizador?: ReturnType<typeof setInterval>;
  readonly categorias = [
    { clave: 'PENDIENTE', nombre: 'Pendientes' },
    { clave: 'POR_PAGAR', nombre: 'Por pagar' },
    { clave: 'AL_DIA', nombre: 'Al día' },
    { clave: 'FUERA_PLAZO', nombre: 'Fuera de plazo' },
  ] as const;

  private servicio = inject(SeguimientoPlanillasService);
  ngOnInit(): void {
    this.cargar();
    this.temporizador = setInterval(() => {
      if (!document.hidden && !this.cargando) this.cargar(this.datos?.pagina || 1);
    }, 60000);
  }
  ngOnDestroy(): void {
    this.peticion?.unsubscribe();
    clearInterval(this.temporizador);
  }
  @HostListener('document:visibilitychange')
  actualizarAlVolver(): void {
    if (!document.hidden) this.cargar(this.datos?.pagina || 1);
  }
  cargar(pagina = 1): void {
    this.peticion?.unsubscribe();
    this.cargando = true;
    this.error = '';
    this.seleccionado = null;
    this.peticion = this.servicio.consultar(this.consulta.trim(), this.categoria, this.orden, pagina).subscribe({
      next: datos => { this.datos = datos; this.cargando = false; },
      error: () => {
        this.datos = null;
        this.cargando = false;
        this.error = 'No se pudo consultar el seguimiento de planillas. Reintente la conexión con el servidor.';
      },
    });
  }
  cambiarCategoria(categoria: string): void {
    this.categoria = categoria;
    this.orden = 'asc';
    this.cargar();
  }
  buscarEnTodas(): void { this.categoria = 'TODAS'; this.cargar(); }
  limpiar(): void { this.consulta = ''; this.categoria = 'PENDIENTE'; this.orden = 'asc'; this.cargar(); }
  nombreCategoria(clave: string): string {
    return this.categorias.find(c => c.clave === clave)?.nombre || 'Sin clasificación';
  }
  fecha(valor: string | null): string {
    return valor ? valor.split('-').reverse().join('/') : 'No registrada';
  }
  identificar(_indice: number, fila: RegistroSeguimiento): string { return fila.clave; }
}
