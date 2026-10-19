import { Component, OnInit } from '@angular/core';
import { LaboratorioService, SolicitudLab, EstudioLab } from '../../../core/services/laboratorio.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { ToastService } from '../../../shared/services/toast.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { combineLatest } from 'rxjs';

@Component({
  standalone: false,
  selector: 'app-ce-laboratorio',
  templateUrl: './laboratorio.page.html',
  styleUrls: ['./laboratorio.page.scss']
})
export class CeLaboratorioPage implements OnInit {

  vista: 'listado' | 'nuevo' = 'listado';
  solicitudes: SolicitudLab[] = [];
  catalogoEstudios: EstudioLab[] = [];
  medicosLista: Medico[] = [];
  cargando = true;
  enviada = false;

  // Búsqueda de paciente
  buscandoPaciente = false;
  pacienteEncontrado: Paciente | null = null;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' = 'idle';

  // Búsqueda de médico
  terminoBusquedaMedico = '';
  medicoEncontrado: Medico | null = null;
  medicosSugeridos: Medico[] = [];

  // Búsqueda de estudios
  terminoBusquedaEstudio = '';
  estudiosSugeridos: EstudioLab[] = [];

  form: {
    paciente: string; ci: string; medicoSolicitante: string;
    fecha: string; hora: string; urgente: boolean;
    estudiosSeleccionados: string[];
    observaciones: string;
  } = this.formVacio();

  readonly horas = [
    '07:00','07:30','08:00','08:30','09:00','09:30','10:00','10:30',
    '11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30',
    '15:00','15:30','16:00','16:30','17:00','17:30'
  ];

  constructor(
    private labService: LaboratorioService,
    private padron: PadronService,
    private medicoService: MedicoService,
    private toastService: ToastService,
    private pacienteContexto: PacienteContextoService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.labService.listarSolicitudes(),
      this.labService.listarCatalogo(),
      this.medicoService.listarMedicos()
    ]).subscribe(([solicitudes, catalogo, medicos]) => {
      this.solicitudes = solicitudes;
      this.catalogoEstudios = catalogo;
      this.medicosLista = medicos;
      this.cargando = false;
    });
  }

  abrirNuevo(): void {
    this.form = this.formVacio();
    this.pacienteEncontrado = null;
    this.estadoBusqueda = 'idle';
    this.medicoEncontrado = null;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = '';
    this.estudiosSugeridos = [];
    this.terminoBusquedaEstudio = '';
    this.enviada = false;
    this.vista = 'nuevo';

    // Si hay un paciente en atención (admitido desde el dashboard/admisión), se precarga
    // en vez de forzar a buscarlo de nuevo por CI.
    const paciente = this.pacienteContexto.pacienteActual;
    if (paciente) {
      this.form.ci = paciente.ci;
      this.form.paciente = paciente.nombreCompleto;
      this.estadoBusqueda = 'encontrado';
      this.padron.buscarPorDocumento(paciente.ci).subscribe({
        next: encontrado => (this.pacienteEncontrado = encontrado ?? null),
        error: () => (this.pacienteEncontrado = null)
      });
    }
  }

  volver(): void {
    this.vista = 'listado';
    this.enviada = false;
  }

  // Búsqueda paciente por CI
  onCiInput(event: any): void {
    const ci = (event.detail.value ?? '').trim();
    this.form.ci = ci;
    if (ci.length < 6) {
      this.estadoBusqueda = 'idle';
      this.pacienteEncontrado = null;
      this.form.paciente = '';
      return;
    }
    this.buscandoPaciente = true;
    this.padron.buscarPorDocumento(ci).subscribe({
      next: encontrado => {
        this.buscandoPaciente = false;
        if (encontrado) {
          this.pacienteEncontrado = encontrado;
          this.estadoBusqueda = 'encontrado';
          this.form.paciente = encontrado.nombreCompleto;
        } else {
          this.pacienteEncontrado = null;
          this.estadoBusqueda = 'no_encontrado';
          this.form.paciente = '';
        }
      },
      error: () => {
        this.buscandoPaciente = false;
        this.pacienteEncontrado = null;
        this.estadoBusqueda = 'no_encontrado';
        this.form.paciente = '';
      }
    });
  }

  // Búsqueda médico solicitante
  onBusquedaMedicoInput(event: any): void {
    const t = (event.detail.value ?? '').trim().toLowerCase();
    this.terminoBusquedaMedico = event.detail.value ?? '';
    this.medicoEncontrado = null;
    this.form.medicoSolicitante = '';
    if (t.length < 2) { this.medicosSugeridos = []; return; }
    this.medicosSugeridos = this.medicosLista.filter(m =>
      m.mdc_ci.includes(t) ||
      m.mdc_apellido_paterno.toLowerCase().includes(t) ||
      m.mdc_nombre.toLowerCase().includes(t)
    );
  }

  seleccionarMedico(m: Medico): void {
    this.medicoEncontrado = m;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = `${m.mdc_apellido_paterno} ${m.mdc_apellido_materno}, ${m.mdc_nombre}`;
    this.form.medicoSolicitante = `Dr. ${m.mdc_apellido_paterno} ${m.mdc_apellido_materno}, ${m.mdc_nombre}`;
  }

  limpiarMedico(): void {
    this.medicoEncontrado = null;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = '';
    this.form.medicoSolicitante = '';
  }

  // Búsqueda de estudios
  onBusquedaEstudioInput(event: any): void {
    const t = (event.detail.value ?? '').trim().toLowerCase();
    this.terminoBusquedaEstudio = event.detail.value ?? '';
    if (t.length < 2) { this.estudiosSugeridos = []; return; }
    this.estudiosSugeridos = this.catalogoEstudios.filter(e =>
      !this.form.estudiosSeleccionados.includes(e.est_nombre) &&
      (e.est_nombre.toLowerCase().includes(t) ||
       e.est_categoria.toLowerCase().includes(t) ||
       e.est_codigo.toLowerCase().includes(t))
    );
  }

  agregarEstudio(e: EstudioLab): void {
    if (!this.form.estudiosSeleccionados.includes(e.est_nombre)) {
      this.form.estudiosSeleccionados = [...this.form.estudiosSeleccionados, e.est_nombre];
    }
    this.estudiosSugeridos = [];
    this.terminoBusquedaEstudio = '';
  }

  quitarEstudio(nombre: string): void {
    this.form.estudiosSeleccionados = this.form.estudiosSeleccionados.filter(e => e !== nombre);
  }

  formValido(): boolean {
    return !!(this.form.paciente && this.form.ci && this.form.medicoSolicitante && this.form.estudiosSeleccionados.length > 0);
  }

  enviar(): void {
    if (!this.formValido()) {
      this.toastService.advertencia('Complete todos los campos requeridos y agregue al menos un estudio');
      return;
    }
    const nueva = {
      paciente: this.form.paciente,
      ci: this.form.ci,
      medicoSolicitante: this.form.medicoSolicitante,
      urgente: this.form.urgente,
      estudios: [...this.form.estudiosSeleccionados]
    };
    this.labService.agregarSolicitud(nueva).subscribe({
      next: () => {
        this.enviada = true;
        this.toastService.exito('Solicitud de laboratorio registrada');
      },
      error: err => {
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la solicitud de laboratorio');
      }
    });
  }

  colorEstado(estado: string): string {
    return ({ pendiente: 'warning', en_proceso: 'primary', completada: 'success', cancelada: 'danger' } as any)[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    return ({ pendiente: 'Pendiente', en_proceso: 'En proceso', completada: 'Completada', cancelada: 'Cancelada' } as any)[estado] ?? estado;
  }

  private formVacio() {
    return {
      paciente: '', ci: '', medicoSolicitante: '',
      fecha: new Date().toISOString().split('T')[0],
      hora: '08:00', urgente: false,
      estudiosSeleccionados: [] as string[],
      observaciones: ''
    };
  }
}
