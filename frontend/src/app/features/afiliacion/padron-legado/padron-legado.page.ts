import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import {
  FilaRechazadaLegado, MOTIVOS_LEGADO, MotivoRechazoLegado, ResumenPadronLegado,
} from '../../../core/models/padron-legado.model';
import { PadronLegadoService } from '../../../core/services/padron-legado.service';

/**
 * Cola de filas del padrón anterior que no entraron a `personas`.
 *
 * Es de sólo lectura: no se corrige acá. El dato se arregla en el origen y se
 * vuelve a ejecutar el importador, que reevalúa las filas rechazadas.
 */
@Component({
  standalone: false,
  selector: 'app-padron-legado',
  templateUrl: './padron-legado.page.html',
  styleUrls: ['./padron-legado.page.scss']
})
export class PadronLegadoPage implements OnInit, OnDestroy {
  readonly motivos = MOTIVOS_LEGADO;
  readonly porPagina = 10;
  private consultaFilas?: Subscription;

  resumen: ResumenPadronLegado | null = null;
  filas: FilaRechazadaLegado[] = [];
  total = 0;
  pagina = 1;
  motivo: MotivoRechazoLegado | '' = '';
  busqueda = '';
  cargando = false;
  error = false;
  errorResumen = false;

  ngOnInit(): void {
    this.cargarResumen();
    this.cargar();
  }

  constructor(private legado: PadronLegadoService) {}

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / this.porPagina));
  }

  get ayudaMotivo(): string | null {
    return this.motivo ? this.motivos[this.motivo]?.ayuda ?? null : null;
  }

  cargarResumen(): void {
    this.errorResumen = false;
    this.legado.resumen().subscribe({ next: r => (this.resumen = r), error: () => (this.errorResumen = true) });
  }

  cargar(): void {
    this.consultaFilas?.unsubscribe();
    this.cargando = true;
    this.error = false;
    this.consultaFilas = this.legado.rechazadas({ motivo: this.motivo, q: this.busqueda.trim(), page: this.pagina, limit: this.porPagina }).subscribe({
      next: p => { this.filas = p.items; this.total = p.total; this.cargando = false; },
      error: () => { this.cargando = false; this.error = true; }
    });
  }

  filtrar(motivo: MotivoRechazoLegado | ''): void {
    this.motivo = motivo;
    this.pagina = 1;
    this.cargar();
  }

  buscar(busqueda: string): void {
    this.busqueda = busqueda;
    this.pagina = 1;
    this.cargar();
  }

  irAPagina(n: number): void {
    if (n < 1 || n > this.totalPaginas || n === this.pagina) return;
    this.pagina = n;
    this.cargar();
  }

  etiquetaMotivo(m: MotivoRechazoLegado): string {
    return this.motivos[m]?.etiqueta ?? m;
  }

  ngOnDestroy(): void {
    this.consultaFilas?.unsubscribe();
  }
}
