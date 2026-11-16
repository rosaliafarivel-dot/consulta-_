import { Component, OnInit } from '@angular/core';
import { InternacionService, KardexPaciente, KardexItem, HistorialCambio } from '../../../core/services/internacion.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-kardex',
  templateUrl: './kardex.page.html',
  styleUrls: ['./kardex.page.scss']
})
export class KardexPage implements OnInit {
  kardexList: KardexPaciente[] = [];
  private seleccionadoId: number | null = null;
  cargando = true;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  editando: { pacienteId: number; index: number } | null = null;
  formEditar: Partial<KardexItem> = {};
  historialAbierto: { pacienteId: number; index: number } | null = null;

  constructor(private internacionService: InternacionService, private toastService: ToastService) {}

  get seleccionado(): KardexPaciente | null {
    return this.kardexList.find(paciente => paciente.id === this.seleccionadoId) ?? null;
  }

  ngOnInit(): void {
    this.internacionService.listarKardex().subscribe(lista => {
      this.kardexList = lista;
      this.cargando = false;
    });
  }

  seleccionar(k: KardexPaciente): void {
    this.seleccionadoId = this.seleccionadoId === k.id ? null : k.id;
    this.editando = null;
    this.historialAbierto = null;
  }

  editarItem(pacienteId: number, index: number, item: KardexItem): void {
    this.editando = { pacienteId, index };
    this.formEditar = { ...item };
  }

  guardarEdicionItem(): void {
    if (!this.editando) return;
    this.internacionService.actualizarKardexItem(this.editando.pacienteId, this.editando.index, {
      dosis: this.formEditar.dosis,
      via: this.formEditar.via,
      manana: this.formEditar.manana,
      tarde: this.formEditar.tarde,
      noche: this.formEditar.noche,
      observaciones: this.formEditar.observaciones
    }).subscribe({
      next: () => {
        this.toastService.exito('Kardex actualizado');
        this.editando = null;
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el kardex')
    });
  }

  cancelarEdicionItem(): void { this.editando = null; }

  alternarHistorial(pacienteId: number, index: number): void {
    const mismo = this.historialAbierto?.pacienteId === pacienteId && this.historialAbierto?.index === index;
    this.historialAbierto = mismo ? null : { pacienteId, index };
  }

  historialInvertido(historial: HistorialCambio[]): HistorialCambio[] {
    return historial.slice().reverse();
  }
}
