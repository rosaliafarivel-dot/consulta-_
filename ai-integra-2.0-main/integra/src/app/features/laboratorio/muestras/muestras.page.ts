import { Component, OnInit } from '@angular/core';
import { LaboratorioService, Muestra } from '../../../core/services/laboratorio.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-muestras',
  templateUrl: './muestras.page.html',
  styleUrls: ['./muestras.page.scss']
})
export class MuestrasPage implements OnInit {

  muestras: Muestra[] = [];
  filtradas: Muestra[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' = 'listado';
  seleccionada: Muestra | null = null;
  filtroEstado = 'todas';

  readonly estados = ['todas', 'pendiente', 'tomada', 'rechazada'];

  constructor(private labService: LaboratorioService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.labService.listarMuestras().subscribe(lista => {
      this.muestras = lista;
      this.aplicarFiltro();
      this.cargando = false;
    });
  }

  aplicarFiltro(): void {
    this.filtradas = this.filtroEstado === 'todas'
      ? [...this.muestras]
      : this.muestras.filter(m => m.estado === this.filtroEstado);
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.aplicarFiltro();
  }

  verDetalle(m: Muestra): void {
    this.seleccionada = { ...m };
    this.vista = 'detalle';
  }

  cambiarEstado(estado: Muestra['estado']): void {
    if (!this.seleccionada) return;
    const id = this.seleccionada.id;
    const accion = estado === 'tomada' ? this.labService.tomarMuestra(id) : this.labService.rechazarMuestra(id);
    accion.subscribe({
      next: actualizada => {
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito(estado === 'tomada' ? 'Muestra tomada correctamente' : 'Muestra rechazada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la muestra')
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
  }

  pendientes(): number { return this.muestras.filter(m => m.estado === 'pendiente').length; }
  tomadas(): number   { return this.muestras.filter(m => m.estado === 'tomada').length; }

  colorEstado(estado: string): string {
    return ({ tomada: 'success', rechazada: 'danger', pendiente: 'warning' } as any)[estado] ?? 'medium';
  }

  iconoMuestra(tipo: string): string {
    return tipo === 'orina' ? 'beaker-outline' : 'water-outline';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { pendiente: 'Pendiente', tomada: 'Tomada', rechazada: 'Rechazada', todas: 'Todas' };
    return m[estado] ?? estado;
  }
}
