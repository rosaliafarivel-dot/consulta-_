import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { EmergenciaService, PacienteTriaje } from '../../../core/services/emergencia.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-triaje',
  templateUrl: './triaje.page.html',
  styleUrls: ['./triaje.page.scss']
})
export class TriajePage implements OnInit {
  pacientes: PacienteTriaje[] = [];
  filtrados: PacienteTriaje[] = [];
  filtroEstado = 'todos';
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: PacienteTriaje | null = null;
  guardado = false;

  form = { nombre: '', ci: '', edad: 0, genero: 'M' as 'M'|'F', motivo: '', nivel: 'III' as string, color: 'amarillo', urgente: false, estado: 'espera' };
  guardando = false;

  readonly estados = ['todos', 'espera', 'en_atencion', 'observacion', 'alta'];
  readonly niveles = [
    { valor: 'I', color: 'rojo', label: 'Nivel I — Rojo (Crítico)' },
    { valor: 'II', color: 'naranja', label: 'Nivel II — Naranja (Urgente)' },
    { valor: 'III', color: 'amarillo', label: 'Nivel III — Amarillo (Menos urgente)' },
    { valor: 'IV', color: 'verde', label: 'Nivel IV — Verde (No urgente)' },
    { valor: 'V', color: 'azul', label: 'Nivel V — Azul (Sin urgencia)' },
  ];

  formObservacion = { cama: '', medico: '' };

  atendiendo = false;

  constructor(
    private emergenciaService: EmergenciaService,
    private toastService: ToastService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.emergenciaService.listarTriaje().subscribe(lista => {
      this.pacientes = lista.sort((a, b) => a.nivel.localeCompare(b.nivel));
      this.filtrados = this.pacientes;
      this.cargando = false;
    });
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.filtrados = estado === 'todos' ? this.pacientes : this.pacientes.filter(p => p.estado === estado);
  }

  verDetalle(p: PacienteTriaje): void {
    this.seleccionado = p;
    this.guardado = false;
    this.formObservacion = { cama: '', medico: '' };
    this.vista = 'detalle';
  }

  /** Pasa el paciente seleccionado de 'espera' a 'en_atencion' y navega a la pantalla de Atención. */
  atender(): void {
    if (!this.seleccionado) return;
    this.atendiendo = true;
    this.emergenciaService.iniciarAtencion(this.seleccionado.id).subscribe({
      next: () => {
        this.atendiendo = false;
        this.toastService.exito('Paciente pasado a atención');
        this.router.navigate(['/emergencias/atencion']);
      },
      error: err => {
        this.atendiendo = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo iniciar la atención');
      }
    });
  }

  moverAObservacion(): void {
    if (!this.seleccionado) return;
    this.emergenciaService.moverAObservacion(this.seleccionado.id, this.formObservacion.cama, this.formObservacion.medico).subscribe({
      next: () => {
        this.toastService.exito('Paciente movido a Observación');
        this.volver();
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo mover a Observación')
    });
  }

  abrirNuevo(): void {
    this.form = { nombre: '', ci: '', edad: 0, genero: 'M', motivo: '', nivel: 'III', color: 'amarillo', urgente: false, estado: 'espera' };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  onNivelChange(): void {
    const n = this.niveles.find(x => x.valor === this.form.nivel);
    if (n) this.form.color = n.color;
  }

  guardar(): void {
    if (!this.form.nombre.trim() || !this.form.ci.trim() || !this.form.motivo.trim()) {
      this.toastService.advertencia('Completa nombre, CI y motivo');
      return;
    }
    this.guardando = true;
    this.emergenciaService.crearTriajeManual({
      nombre: this.form.nombre, ci: this.form.ci, edad: this.form.edad, genero: this.form.genero,
      motivo: this.form.motivo, nivel: this.form.nivel, color: this.form.color, urgente: this.form.urgente
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el triaje');
      }
    });
  }
  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  enEspera(): number { return this.pacientes.filter(p => p.estado === 'espera').length; }

  colorNivel(color: string): string {
    const m: Record<string, string> = { rojo: 'danger', naranja: 'warning', amarillo: 'medium', verde: 'success', azul: 'primary' };
    return m[color] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { todos: 'Todos', espera: 'En espera', en_atencion: 'En atención', observacion: 'Observación', derivado: 'Derivado', alta: 'Alta' };
    return m[estado] ?? estado;
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { espera: 'warning', en_atencion: 'primary', observacion: 'tertiary', derivado: 'medium', alta: 'success' };
    return m[estado] ?? 'medium';
  }
}
