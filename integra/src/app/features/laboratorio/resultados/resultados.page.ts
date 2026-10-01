import { Component, OnInit } from '@angular/core';
import { LaboratorioService, ResultadoLab } from '../../../core/services/laboratorio.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-resultados',
  templateUrl: './resultados.page.html',
  styleUrls: ['./resultados.page.scss']
})
export class ResultadosPage implements OnInit {

  resultados: ResultadoLab[] = [];
  filtrados: ResultadoLab[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' = 'listado';
  seleccionado: ResultadoLab | null = null;
  filtroEstado = 'todos';
  terminoBusqueda = '';

  readonly estados = ['todos', 'pendiente', 'parcial', 'completo'];

  validando = false;

  constructor(private labService: LaboratorioService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.labService.listarResultados().subscribe(lista => {
      this.resultados = lista;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  aplicarFiltros(): void {
    const t = this.terminoBusqueda.toLowerCase();
    this.filtrados = this.resultados.filter(r => {
      const porEstado = this.filtroEstado === 'todos' || r.estado === this.filtroEstado;
      const porTermino = !t || r.paciente.toLowerCase().includes(t) || r.estudio.toLowerCase().includes(t) || r.ci.includes(t);
      return porEstado && porTermino;
    });
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.aplicarFiltros();
  }

  filtrar(event: any): void {
    this.terminoBusqueda = event.detail.value ?? '';
    this.aplicarFiltros();
  }

  verDetalle(r: ResultadoLab): void {
    this.seleccionado = { ...r };
    this.vista = 'detalle';
  }

  validar(): void {
    if (!this.seleccionado) return;
    this.validando = true;
    this.labService.validarResultado(this.seleccionado.id).subscribe({
      next: actualizado => {
        this.validando = false;
        this.seleccionado = actualizado;
        this.cargar();
        this.toastService.exito('Resultado validado correctamente');
      },
      error: err => {
        this.validando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo validar el resultado');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
  }

  colorEstado(estado: string): string {
    return ({ completo: 'success', parcial: 'warning', pendiente: 'medium' } as any)[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    return ({ completo: 'Completo', parcial: 'Parcial', pendiente: 'Pendiente', todos: 'Todos' } as any)[estado] ?? estado;
  }

  alertasCount(r: ResultadoLab): number {
    return r.valores.filter(v => v.alerta).length;
  }

  totalAlertas(): number {
    return this.resultados.reduce((acc, r) => acc + this.alertasCount(r), 0);
  }

  completos(): number { return this.resultados.filter(r => r.estado === 'completo').length; }
  pendientes(): number { return this.resultados.filter(r => r.estado === 'pendiente').length; }
}
