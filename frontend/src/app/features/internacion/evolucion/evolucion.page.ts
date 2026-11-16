import { Component, OnInit } from '@angular/core';
import { InternacionService, PacienteInternado, EvolucionRegistro } from '../../../core/services/internacion.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-evolucion',
  templateUrl: './evolucion.page.html',
  styleUrls: ['./evolucion.page.scss']
})
export class EvolucionPage implements OnInit {
  pacientes: PacienteInternado[] = [];
  pacienteSeleccionado: PacienteInternado | null = null;
  evoluciones: EvolucionRegistro[] = [];
  cargandoEvoluciones = false;
  errorEvoluciones = false;
  cargando = true;
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  mostrarFormulario = false;
  guardado = false;

  form = { subjetivo: '', objetivo: '', plan: '' };

  constructor(
    private internacionService: InternacionService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.internacionService.listarPacientesInternados().subscribe(lista => {
      this.pacientes = lista;
      this.cargando = false;
    });
  }

  seleccionar(p: PacienteInternado): void {
    this.pacienteSeleccionado = p;
    this.evoluciones = [];
    this.mostrarFormulario = false;
    this.guardado = false;
    this.cargandoEvoluciones = true;
    this.errorEvoluciones = false;
    this.internacionService.listarEvoluciones(p.id).subscribe({
      next: evoluciones => {
        if (this.pacienteSeleccionado !== p) return;
        this.evoluciones = [...evoluciones].reverse();
        this.cargandoEvoluciones = false;
      },
      error: () => {
        if (this.pacienteSeleccionado !== p) return;
        this.cargandoEvoluciones = false;
        this.errorEvoluciones = true;
      }
    });
  }

  guardar(): void {
    if (!this.pacienteSeleccionado) return;
    this.internacionService.crearEvolucion({
      pacienteId: this.pacienteSeleccionado.id,
      medico: this.pacienteSeleccionado.medico,
      subjetivo: this.form.subjetivo,
      objetivo: this.form.objetivo,
      plan: this.form.plan
    }).subscribe({
      next: nueva => {
        this.evoluciones = [nueva, ...this.evoluciones];
        this.guardado = true;
        this.mostrarFormulario = false;
        this.form = { subjetivo: '', objetivo: '', plan: '' };
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la evolución')
    });
  }

  volver(): void {
    this.pacienteSeleccionado = null;
    this.guardado = false;
    this.form = { subjetivo: '', objetivo: '', plan: '' };
  }
}
