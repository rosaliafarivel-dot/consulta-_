import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Cama } from '../../../core/models/internacion.model';
import { InternacionService, PacienteInternado } from '../../../core/services/internacion.service';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { ToastService } from '../../../shared/services/toast.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente, PacienteBeneficiario } from '../../../core/models/persona.model';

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
  busquedaTitular = '';
  titulares: Paciente[] = [];
  titularSeleccionado: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  buscandoTitulares = false;
  cargandoBeneficiarios = false;

  form = {
    nombre: '',
    ci: '',
    asegurado: '',
    beneficiario: '',
    distrito: '',
    fechaIngreso: this.fechaLocal(),
    horaIngreso: this.horaLocal(),
    observacionesCuaderno: '',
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
    private toastService: ToastService,
    private padron: PadronService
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
    if (!this.form.camaId || !this.titularSeleccionado || !this.form.fechaIngreso || !this.form.horaIngreso) return;
    this.internacionService.crearIngresoDirecto({
      nombre: this.form.nombre,
      ci: this.form.ci,
      asegurado: this.form.asegurado,
      beneficiario: this.form.beneficiario,
      distrito: this.form.distrito,
      fechaIngreso: this.form.fechaIngreso,
      horaIngreso: this.form.horaIngreso,
      observacionesCuaderno: this.form.observacionesCuaderno,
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
    this.form = { nombre: '', ci: '', asegurado: '', beneficiario: '', distrito: '', fechaIngreso: this.fechaLocal(), horaIngreso: this.horaLocal(), observacionesCuaderno: '', edad: null, camaId: null, medicoId: null, diagnostico: '', servicio: '', observaciones: '' };
    this.busquedaTitular = '';
    this.titulares = [];
    this.titularSeleccionado = null;
    this.beneficiarios = [];
    this.guardado = false;
    this.vistaActiva = 'nuevo';
  }

  buscarTitulares(): void {
    const q = this.busquedaTitular.trim();
    if (q.length < 3) { this.titulares = []; return; }
    this.buscandoTitulares = true;
    this.padron.buscarPacientes({ q, rol: 'TITULAR', limit: 20 }).subscribe({
      next: page => { this.titulares = page.items.filter(p => p.derechos?.vigente); this.buscandoTitulares = false; },
      error: () => { this.buscandoTitulares = false; this.toastService.error('No se pudo buscar titulares en el padrón.'); }
    });
  }

  seleccionarTitular(persona: Paciente): void {
    this.titularSeleccionado = persona;
    this.busquedaTitular = persona.nombreCompleto;
    this.form.asegurado = persona.nombreCompleto;
    this.form.beneficiario = '';
    this.form.nombre = persona.nombreCompleto;
    this.form.ci = persona.numeroDocumento || '';
    this.form.edad = persona.edad;
    this.titulares = [];
    this.cargandoBeneficiarios = true;
    this.padron.beneficiariosDe(persona.id).subscribe({
      next: rows => { this.beneficiarios = rows.filter(p => p.derechos?.vigente); this.cargandoBeneficiarios = false; },
      error: () => { this.beneficiarios = []; this.cargandoBeneficiarios = false; this.toastService.error('No se pudieron cargar los beneficiarios del titular.'); }
    });
  }

  seleccionarBeneficiario(nombreCompleto: string): void {
    const persona = this.beneficiarios.find(b => b.nombreCompleto === nombreCompleto) || null;
    this.form.beneficiario = persona?.nombreCompleto || '';
    const paciente = persona || this.titularSeleccionado;
    if (!paciente) return;
    this.form.nombre = paciente.nombreCompleto;
    this.form.ci = paciente.numeroDocumento || '';
    this.form.edad = paciente.edad;
  }

  cambiarTitular(): void {
    this.titularSeleccionado = null;
    this.titulares = [];
    this.beneficiarios = [];
    this.busquedaTitular = '';
    this.form.asegurado = '';
    this.form.beneficiario = '';
    this.form.nombre = '';
    this.form.ci = '';
    this.form.edad = null;
  }

  volver(): void { this.vistaActiva = 'listado'; this.guardado = false; }

  nombreMedico(id: number): string {
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `Dr. ${m.mdc_apellido_paterno}` : '-';
  }

  private fechaLocal(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private horaLocal(): string { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
}
