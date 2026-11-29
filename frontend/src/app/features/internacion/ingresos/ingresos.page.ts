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
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  vistaActiva: 'listado' | 'nuevo' = 'listado';
  guardado = false;
  busquedaTitular = '';
  titulares: Paciente[] = [];
  titularSeleccionado: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  beneficiarioId: number | null = null;
  buscandoTitulares = false;
  cargandoBeneficiarios = false;
  errorBeneficiarios = false;
  private busquedaActual = 0;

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
    this.cambiarTitular();
    this.guardado = false;
    this.vistaActiva = 'nuevo';
  }

  buscarTitulares(valor: string): void {
    this.busquedaTitular = valor;
    const q = valor.trim();
    const solicitud = ++this.busquedaActual;
    this.titulares = [];
    this.buscandoTitulares = false;
    if (q.length < 3) return;
    this.buscandoTitulares = true;
    this.padron.buscarPacientes({ q, rol: 'TITULAR', limit: 20 }).subscribe({
      next: page => {
        if (solicitud !== this.busquedaActual) return;
        this.titulares = page.items.filter(p => p.derechos?.vigente);
        this.buscandoTitulares = false;
      },
      error: () => {
        if (solicitud !== this.busquedaActual) return;
        this.buscandoTitulares = false;
        this.toastService.error('No se pudo buscar titulares en el padrón.');
      }
    });
  }

  seleccionarTitular(persona: Paciente): void {
    this.busquedaActual++;
    this.buscandoTitulares = false;
    this.titularSeleccionado = persona;
    this.busquedaTitular = persona.nombreCompleto;
    this.form.asegurado = persona.nombreCompleto;
    this.form.beneficiario = '';
    this.beneficiarioId = null;
    this.form.nombre = persona.nombreCompleto;
    this.form.ci = persona.numeroDocumento || '';
    this.form.edad = persona.edad;
    this.titulares = [];
    this.cargandoBeneficiarios = true;
    this.errorBeneficiarios = false;
    this.padron.beneficiariosDe(persona.id).subscribe({
      next: rows => {
        if (this.titularSeleccionado !== persona) return;
        this.beneficiarios = rows.filter(p => p.derechos?.vigente);
        this.cargandoBeneficiarios = false;
      },
      error: () => {
        if (this.titularSeleccionado !== persona) return;
        this.cargandoBeneficiarios = false;
        this.errorBeneficiarios = true;
        this.toastService.error('No se pudieron cargar los beneficiarios del titular.');
      }
    });
  }

  seleccionarBeneficiario(id: number | null): void {
    const persona = this.beneficiarios.find(b => b.id === id);
    this.beneficiarioId = persona?.id ?? null;
    this.form.beneficiario = persona?.nombreCompleto || '';
    const paciente = persona || this.titularSeleccionado;
    if (!paciente) return;
    this.form.nombre = paciente.nombreCompleto;
    this.form.ci = paciente.numeroDocumento || '';
    this.form.edad = paciente.edad;
  }

  cambiarTitular(): void {
    this.busquedaActual++;
    this.buscandoTitulares = false;
    this.cargandoBeneficiarios = false;
    this.errorBeneficiarios = false;
    this.titularSeleccionado = null;
    this.beneficiarioId = null;
    this.titulares = [];
    this.beneficiarios = [];
    this.busquedaTitular = '';
    this.form.asegurado = '';
    this.form.beneficiario = '';
    this.form.nombre = '';
    this.form.ci = '';
    this.form.edad = null;
  }

  volver(): void {
    this.cambiarTitular();
    this.vistaActiva = 'listado';
    this.guardado = false;
  }

  nombreMedico(id: number): string {
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `Dr. ${m.mdc_apellido_paterno}` : '-';
  }

  private fechaLocal(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }
  private horaLocal(): string { const d = new Date(); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; }
}
