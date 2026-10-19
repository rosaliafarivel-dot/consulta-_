import { Component, OnInit } from '@angular/core';
import { EmergenciaService, PacienteTriaje } from '../../../core/services/emergencia.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { Diagnostico } from '../../../core/models/clinico.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-atencion-emergencia',
  templateUrl: './atencion.page.html',
  styleUrls: ['./atencion.page.scss']
})
export class AtencionEmergenciaPage implements OnInit {
  pacientesActivos: PacienteTriaje[] = [];
  diagnosticos: Diagnostico[] = [];
  pacienteSeleccionado: PacienteTriaje | null = null;
  cargando = true;
  guardado = false;

  form = {
    motivo: '',
    procedimientos: '',
    diagnosticoId: null as number | null,
    estadoEgreso: '' as string,
    observaciones: ''
  };

  readonly estadosEgreso = [
    { valor: 'alta', etiqueta: 'Alta médica' },
    { valor: 'internacion', etiqueta: 'Internación' },
    { valor: 'cirugia', etiqueta: 'Quirúrgico' },
    { valor: 'uti', etiqueta: 'UTI' },
    { valor: 'traslado', etiqueta: 'Traslado' }
  ];

  constructor(
    private emergenciaService: EmergenciaService,
    private clinicoService: ClinicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.emergenciaService.listarTriaje().subscribe(lista => {
      this.pacientesActivos = lista.filter(p => p.estado === 'en_atencion');
      this.cargando = false;
    });
    this.clinicoService.listarDiagnosticos().subscribe(d => this.diagnosticos = d);
  }

  seleccionar(p: PacienteTriaje): void {
    this.pacienteSeleccionado = p;
    this.form.motivo = p.motivo;
    this.guardado = false;
  }

  guardar(): void {
    if (!this.pacienteSeleccionado) return;
    this.emergenciaService.registrarAtencion(this.pacienteSeleccionado.id, {
      motivo: this.form.motivo,
      procedimientos: this.form.procedimientos,
      diagnosticoId: this.form.diagnosticoId,
      estadoEgreso: this.form.estadoEgreso,
      observaciones: this.form.observaciones
    }).subscribe({
      next: () => { this.guardado = true; },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la atención')
    });
  }

  volver(): void {
    this.pacienteSeleccionado = null;
    this.guardado = false;
  }

  colorNivel(color: string): string {
    const m: Record<string, string> = { rojo: 'danger', naranja: 'warning', amarillo: 'medium', verde: 'success', azul: 'primary' };
    return m[color] ?? 'medium';
  }
}
