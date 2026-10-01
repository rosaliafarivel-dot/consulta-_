import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Ambulancia, AmbulanciaProgramacion, PersonalAmbulancia, DiaSemana, DIAS_SEMANA } from '../../../core/models/ambulancia.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { ToastService } from '../../../shared/services/toast.service';

export const ETIQUETA_DIA: Record<DiaSemana, string> = {
  lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves',
  viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo'
};

const FORM_VACIO = {
  apg_dia_semana: 'lunes' as DiaSemana,
  apg_hora_inicio: '07:00',
  apg_hora_fin: '19:00',
  apg_personal_ids: [] as number[],
  apg_activo: true
};

@Component({
  standalone: false,
  selector: 'app-ambulancias-programacion',
  templateUrl: './programacion.page.html',
  styleUrls: ['./programacion.page.scss']
})
export class ProgramacionPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';

  dias = DIAS_SEMANA;
  etiquetaDia = ETIQUETA_DIA;

  ambulancias: Ambulancia[] = [];
  personal: PersonalAmbulancia[] = [];
  programacion: AmbulanciaProgramacion[] = [];

  ambulanciaSeleccionadaId = 0;
  filasPorDia: Record<DiaSemana, AmbulanciaProgramacion[]> = this.filasVacias();

  form = { ...FORM_VACIO };

  constructor(
    private ambulanciaService: AmbulanciaService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.ambulanciaService.listar(),
      this.ambulanciaService.listarPersonal()
    ]).subscribe(([ambulancias, personal]) => {
      this.ambulancias = ambulancias;
      this.personal = personal.filter(p => p.pam_estado === 'activo');
      this.ambulanciaSeleccionadaId = ambulancias[0]?.amb_id ?? 0;
      this.cargarProgramacion();
    });
  }

  private filasVacias(): Record<DiaSemana, AmbulanciaProgramacion[]> {
    return DIAS_SEMANA.reduce((acc, d) => ({ ...acc, [d]: [] }), {} as Record<DiaSemana, AmbulanciaProgramacion[]>);
  }

  cambiarAmbulancia(): void {
    this.cargarProgramacion();
  }

  private cargarProgramacion(): void {
    if (!this.ambulanciaSeleccionadaId) { this.cargando = false; return; }
    this.cargando = true;
    this.ambulanciaService.listarProgramacion(this.ambulanciaSeleccionadaId).subscribe(lista => {
      this.programacion = lista;
      const filas = this.filasVacias();
      lista.forEach(p => filas[p.apg_dia_semana].push(p));
      this.filasPorDia = filas;
      this.cargando = false;
    });
  }

  nombrePersonal(id: number): string {
    const p = this.personal.find(x => x.pam_id === id);
    return p ? `${p.pam_nombre} ${p.pam_apellido_paterno}` : '—';
  }

  togglePersonal(id: number): void {
    const i = this.form.apg_personal_ids.indexOf(id);
    if (i >= 0) this.form.apg_personal_ids.splice(i, 1);
    else this.form.apg_personal_ids.push(id);
  }

  personalSeleccionado(id: number): boolean {
    return this.form.apg_personal_ids.includes(id);
  }

  abrirNuevo(dia?: DiaSemana): void {
    this.form = { ...FORM_VACIO, apg_dia_semana: dia ?? 'lunes', apg_personal_ids: [] };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.ambulanciaSeleccionadaId || !this.form.apg_hora_inicio || !this.form.apg_hora_fin || this.form.apg_personal_ids.length === 0) {
      this.toastService.advertencia('Completa el horario y asigna al menos un tripulante');
      return;
    }
    this.guardando = true;
    this.ambulanciaService.crearProgramacion(this.ambulanciaSeleccionadaId, { ...this.form }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Turno programado correctamente');
        this.cargarProgramacion();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo programar el turno');
      }
    });
  }

  eliminar(p: AmbulanciaProgramacion): void {
    this.ambulanciaService.eliminarProgramacion(p.apg_id).subscribe({
      next: () => {
        this.toastService.exito('Turno eliminado');
        this.cargarProgramacion();
      },
      error: () => this.toastService.error('No se pudo eliminar el turno')
    });
  }

  cancelar(): void {
    this.vista = 'listado';
  }
}
