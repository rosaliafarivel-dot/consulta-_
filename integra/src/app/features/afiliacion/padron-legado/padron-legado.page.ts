import { Component, OnInit } from '@angular/core';
import {
  FilaRechazadaLegado, MOTIVOS_LEGADO, MotivoRechazoLegado, ResumenPadronLegado,
} from '../../../core/models/padron-legado.model';
import { PadronLegadoService } from '../../../core/services/padron-legado.service';

const POR_PAGINA = 25;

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
export class PadronLegadoPage implements OnInit {
  readonly motivos = MOTIVOS_LEGADO;

  resumen: ResumenPadronLegado | null = null;
  filas: FilaRechazadaLegado[] = [];
  total = 0;
  pagina = 1;
  motivo: MotivoRechazoLegado | '' = '';
  busqueda = '';
  cargando = false;
  error = false;

  ngOnInit(): void {
    this.cargarResumen();
    this.cargar();
  }

  constructor(private legado: PadronLegadoService) {}

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / POR_PAGINA));
  }

  get ayudaMotivo(): string | null {
    return this.motivo ? this.motivos[this.motivo].ayuda : null;
  }

  cargarResumen(): void {
    this.legado.resumen().subscribe({ next: r => (this.resumen = r), error: () => (this.error = true) });
  }

  cargar(): void {
    this.cargando = true;
    this.error = false;
    this.legado.rechazadas({ motivo: this.motivo, q: this.busqueda.trim(), page: this.pagina, limit: POR_PAGINA }).subscribe({
      next: p => { this.filas = p.items; this.total = p.total; this.cargando = false; },
      error: () => { this.cargando = false; this.error = true; }
    });
  }

  filtrar(motivo: MotivoRechazoLegado | ''): void {
    this.motivo = motivo;
    this.pagina = 1;
    this.cargar();
  }

  buscar(): void {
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

  cantidadDe(m: MotivoRechazoLegado): number {
    return this.resumen?.rechazadasPorMotivo.find(x => x.motivo === m)?.cantidad ?? 0;
  }
}
