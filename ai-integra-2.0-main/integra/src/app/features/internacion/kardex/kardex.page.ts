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
  seleccionado: KardexPaciente | null = null;
  cargando = true;
  editando: { pacienteId: number; index: number } | null = null;
  formEditar: Partial<KardexItem> = {};
  historialAbierto: { pacienteId: number; index: number } | null = null;

  constructor(private internacionService: InternacionService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.internacionService.listarKardex().subscribe(lista => {
      this.kardexList = lista;
      this.cargando = false;
    });
  }

  seleccionar(k: KardexPaciente): void {
    this.seleccionado = this.seleccionado?.id === k.id ? null : k;
  }

  turnosActivos(med: any): string[] {
    const t: string[] = [];
    if (med.manana) t.push('Mañana');
    if (med.tarde) t.push('Tarde');
    if (med.noche) t.push('Noche');
    return t;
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
