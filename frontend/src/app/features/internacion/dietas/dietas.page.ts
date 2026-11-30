import { Component, OnInit } from '@angular/core';
import { InternacionService, AsignacionDieta, HistorialCambio } from '../../../core/services/internacion.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-dietas',
  templateUrl: './dietas.page.html',
  styleUrls: ['./dietas.page.scss']
})
export class DietasPage implements OnInit {
  dietas: AsignacionDieta[] = [];
  cargando = true;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  editando: AsignacionDieta | null = null;
  historialAbiertoId: number | null = null;

  readonly tiposDieta = [
    'Normal', 'Blanda', 'Blanda hipocalórica', 'Líquida clara', 'Líquida completa',
    'Diabética 1800 kcal', 'Diabética 2000 kcal', 'Hiposódica', 'Hiperproteica',
    'Nutrición parenteral', 'NPO (ayuno absoluto)'
  ];

  constructor(private internacionService: InternacionService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.internacionService.listarDietas().subscribe(lista => {
      this.dietas = lista;
      this.cargando = false;
    });
  }

  editar(d: AsignacionDieta): void {
    this.editando = { ...d };
  }

  guardarEdicion(): void {
    if (this.editando) {
      this.internacionService.actualizarDieta(this.editando.id, {
        dieta: this.editando.dieta,
        restricciones: this.editando.restricciones
      }).subscribe({
        next: () => {
          this.toastService.exito('Dieta actualizada');
          this.editando = null;
        },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la dieta')
      });
    }
  }

  cancelarEdicion(): void { this.editando = null; }

  alternarHistorial(id: number): void {
    this.historialAbiertoId = this.historialAbiertoId === id ? null : id;
  }

  historialInvertido(historial: HistorialCambio[]): HistorialCambio[] {
    return historial.slice().reverse();
  }
}
