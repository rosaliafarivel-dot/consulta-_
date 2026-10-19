import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Cama } from '../../../core/models/internacion.model';
import { InternacionService, PacienteInternado } from '../../../core/services/internacion.service';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-ingresos',
  templateUrl: './ingresos.page.html',
  styleUrls: ['./ingresos.page.scss']
})
export class IngresosPage implements OnInit {
  camasDisponibles: Cama[] = [];
  medicos: Medico[] = [];
  pacientesActivos: PacienteInternado[] = [];
  cargando = true;
  vistaActiva: 'listado' | 'nuevo' = 'listado';
  guardado = false;

  form = {
    nombre: '',
    ci: '',
    edad: null as number | null,
    camaId: null as number | null,
    medicoId: null as number | null,
    diagnostico: '',
    servicio: '',
    observaciones: ''
  };

  constructor(
    private internacionService: InternacionService,
    private medicoService: MedicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.internacionService.camasDisponibles(),
      this.internacionService.listarPacientesInternados(),
      this.medicoService.listarMedicos()
    ]).subscribe(([camas, pacientes, medicos]) => {
      this.camasDisponibles = camas;
      this.pacientesActivos = pacientes;
      this.medicos = medicos;
      this.cargando = false;
    });
  }

  guardar(): void {
    if (!this.form.camaId) return;
    this.internacionService.crearIngresoDirecto({
      nombre: this.form.nombre,
      ci: this.form.ci,
      edad: this.form.edad ?? 0,
      camaId: this.form.camaId,
      medico: this.form.medicoId ? this.nombreMedico(this.form.medicoId) : '',
      diagnostico: this.form.diagnostico
    }).subscribe({
      next: () => { this.guardado = true; },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el ingreso')
    });
  }

  nuevo(): void {
    this.form = { nombre: '', ci: '', edad: null, camaId: null, medicoId: null, diagnostico: '', servicio: '', observaciones: '' };
    this.guardado = false;
    this.vistaActiva = 'nuevo';
  }

  volver(): void { this.vistaActiva = 'listado'; this.guardado = false; }

  nombreMedico(id: number): string {
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `Dr. ${m.mdc_apellido_paterno}` : '-';
  }
}
