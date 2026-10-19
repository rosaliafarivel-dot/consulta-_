import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { QuirurgicoService, CirugiaProgram } from '../../../core/services/quirurgico.service';
import { MedicoService } from '../../../core/services/medico.service';
import { Quirofano } from '../../../core/models/quirurgico.model';
import { Medico } from '../../../core/models/medico.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({ standalone: false, selector: 'app-prog-quirurgico', templateUrl: './programacion.page.html', styleUrls: ['./programacion.page.scss'] })
export class ProgramacionQuirurgicoPage implements OnInit {
  cirugias: CirugiaProgram[] = [];
  filtradas: CirugiaProgram[] = [];
  quirofanos: Quirofano[] = [];
  medicos: Medico[] = [];
  cargando = true;
  filtroEstado = 'todas';
  terminoBusqueda = '';

  vista: 'listado' | 'detalle' | 'editar' | 'nuevo' = 'listado';
  seleccionada: CirugiaProgram | null = null;
  guardado = false;
  guardadoEditar = false;
  confirmandoEliminar = false;

  readonly tipos = ['programada', 'menor', 'mayor', 'emergencia'];
  readonly estados = ['programada', 'en_proceso', 'completada', 'cancelada'];
  readonly filtrosEstado = ['todas', 'programada', 'en_proceso', 'completada', 'cancelada'];

  form = {
    paciente: '', ci: '', quirofano: '', cirujano: '',
    procedimiento: '', diagnostico: '', fecha: '', hora: '', tipo: 'programada'
  };

  formEditar = {
    paciente: '', ci: '', quirofano: '', cirujano: '',
    procedimiento: '', diagnostico: '', fecha: '', hora: '',
    tipo: 'programada', estado: 'programada' as CirugiaProgram['estado']
  };

  procesando = false;
  formFinalizar = { sala: '' };

  constructor(
    private qService: QuirurgicoService,
    private medicoService: MedicoService,
    private toastService: ToastService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    combineLatest([
      this.qService.listarProgramacion(),
      this.qService.listarQuirofanos(),
      this.medicoService.listarMedicos()
    ]).subscribe(([cirugias, quirofanos, medicos]) => {
      this.cirugias = cirugias;
      this.quirofanos = quirofanos;
      this.medicos = medicos;
      this.aplicarFiltros();
      this.cargando = false;
    });
  }

  iniciarCirugia(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.qService.iniciarCirugia(this.seleccionada.id).subscribe({
      next: actualizada => {
        this.procesando = false;
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito('Cirugía iniciada');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo iniciar la cirugía');
      }
    });
  }

  finalizarCirugia(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.qService.finalizarCirugia(this.seleccionada.id, { sala: this.formFinalizar.sala }).subscribe({
      next: actualizada => {
        this.procesando = false;
        this.seleccionada = actualizada;
        this.formFinalizar = { sala: '' };
        this.cargar();
        this.toastService.exito('Cirugía finalizada — paciente pasado a postoperatorio');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo finalizar la cirugía');
      }
    });
  }

  cancelarCirugia(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.qService.cancelarCirugia(this.seleccionada.id).subscribe({
      next: actualizada => {
        this.procesando = false;
        this.seleccionada = actualizada;
        this.cargar();
        this.toastService.exito('Cirugía cancelada');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cancelar la cirugía');
      }
    });
  }

  aplicarFiltros(): void {
    let lista = this.cirugias.filter(c => !c.eliminado);
    if (this.filtroEstado !== 'todas') lista = lista.filter(c => c.estado === this.filtroEstado);
    const t = this.terminoBusqueda.toLowerCase();
    if (t.length >= 4) {
      lista = lista.filter(c =>
        c.paciente.toLowerCase().includes(t) ||
        c.ci.includes(t) ||
        c.procedimiento.toLowerCase().includes(t)
      );
    }
    this.filtradas = lista;
  }

  cambiarFiltro(e: string): void { this.filtroEstado = e; this.aplicarFiltros(); }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltros();
  }

  verDetalle(c: CirugiaProgram): void {
    this.seleccionada = c;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
    this.vista = 'detalle';
  }

  abrirEditar(): void {
    if (!this.seleccionada) return;
    const c = this.seleccionada;
    this.formEditar = {
      paciente: c.paciente, ci: c.ci, quirofano: c.quirofano, cirujano: c.cirujano,
      procedimiento: c.procedimiento, diagnostico: c.diagnostico,
      fecha: c.fecha, hora: c.hora, tipo: c.tipo, estado: c.estado
    };
    this.guardadoEditar = false;
    this.vista = 'editar';
  }

  guardarEditar(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.qService.actualizarCirugia(this.seleccionada.id, { ...this.formEditar }).subscribe({
      next: actualizada => {
        this.procesando = false;
        this.seleccionada = actualizada;
        this.guardadoEditar = true;
        this.cargar();
        this.vista = 'detalle';
        this.toastService.exito('Cirugía actualizada');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la cirugía');
      }
    });
  }

  cancelarEditar(): void { this.vista = 'detalle'; }

  abrirNuevo(): void {
    this.form = { paciente: '', ci: '', quirofano: '', cirujano: '', procedimiento: '', diagnostico: '', fecha: '', hora: '', tipo: 'programada' };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardarNuevo(): void {
    this.procesando = true;
    this.qService.crearCirugia({ ...this.form }).subscribe({
      next: () => {
        this.procesando = false;
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Cirugía programada');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo programar la cirugía');
      }
    });
  }

  softDelete(): void {
    if (!this.seleccionada) return;
    this.procesando = true;
    this.qService.eliminarCirugia(this.seleccionada.id).subscribe({
      next: () => {
        this.procesando = false;
        this.confirmandoEliminar = false;
        this.cargar();
        this.toastService.exito('Cirugía eliminada');
        this.volver();
      },
      error: err => {
        this.procesando = false;
        this.confirmandoEliminar = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo eliminar la cirugía');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
    this.guardado = false;
    this.guardadoEditar = false;
    this.confirmandoEliminar = false;
  }

  formValido(): boolean {
    return !!(this.form.paciente.trim() && this.form.quirofano && this.form.cirujano && this.form.procedimiento.trim() && this.form.fecha && this.form.hora);
  }

  formEditarValido(): boolean {
    return !!(this.formEditar.paciente.trim() && this.formEditar.quirofano && this.formEditar.cirujano && this.formEditar.procedimiento.trim() && this.formEditar.fecha && this.formEditar.hora);
  }

  abrirConsentimientos(): void {
    if (!this.seleccionada) return;
    this.router.navigate(['/quirurgico/consentimientos'], {
      queryParams: {
        cirugiaId: this.seleccionada.id,
        paciente: this.seleccionada.paciente,
        ci: this.seleccionada.ci,
      }
    });
  }

  nombreCompletoMedico(m: Medico): string {
    return `${m.mdc_nombre} ${m.mdc_apellido_paterno} ${m.mdc_apellido_materno}`.trim();
  }

  hoy(): string { return new Date().toISOString().split('T')[0]; }

  colorEstado(e: string): string { return ({ programada: 'primary', en_proceso: 'warning', completada: 'success', cancelada: 'danger' } as any)[e] ?? 'medium'; }
  etiquetaEstado(e: string): string { return ({ todas: 'Todas', programada: 'Programada', en_proceso: 'En proceso', completada: 'Completada', cancelada: 'Cancelada' } as any)[e] ?? e; }
  colorTipo(t: string): string { return t === 'emergencia' ? 'danger' : t === 'mayor' ? 'warning' : 'primary'; }
  etiquetaTipo(t: string): string { return ({ programada: 'Programada', menor: 'Menor', mayor: 'Mayor', emergencia: 'Emergencia' } as any)[t] ?? t; }
}
