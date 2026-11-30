import { Component, OnInit } from '@angular/core';
import { ImagenologiaService, SolicitudImagen } from '../../../core/services/imagenologia.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';

interface EstudioImagenCatalogo { nombre: string; tipo: string; }

@Component({
  standalone: false,
  selector: 'app-imagen-solicitudes',
  templateUrl: './solicitudes.page.html',
  styleUrls: ['./solicitudes.page.scss']
})
export class SolicitudesImagenPage implements OnInit {
  solicitudes: SolicitudImagen[] = [];
  filtradas: SolicitudImagen[] = [];
  filtroEstado = 'todas';
  filtro = '';
  pagina = 1;
  readonly porPagina = 10;
  cargando = true;
  errorCarga = false;

  vista: 'listado' | 'nuevo' = 'listado';
  guardado = false;

  buscandoPaciente = false;
  private consultaPaciente = 0;
  pacienteEncontrado: Paciente | null = null;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' = 'idle';

  medicosLista: Medico[] = [];
  medicosSugeridos: Medico[] = [];
  medicoEncontrado: Medico | null = null;
  terminoBusquedaMedico = '';

  procesandoVoz = false;
  camposFaltantesVoz: string[] = [];

  readonly catalogoEstudios: EstudioImagenCatalogo[] = [
    { nombre: 'Radiografía de tórax PA', tipo: 'radiografia' },
    { nombre: 'Radiografía de abdomen simple', tipo: 'radiografia' },
    { nombre: 'Ecografía abdominal', tipo: 'ecografia' },
    { nombre: 'Ecografía obstétrica', tipo: 'ecografia' },
    { nombre: 'TAC de cráneo sin contraste', tipo: 'tomografia' },
    { nombre: 'TAC de tórax', tipo: 'tomografia' },
    { nombre: 'RMN de columna lumbar', tipo: 'resonancia' },
    { nombre: 'RMN de rodilla', tipo: 'resonancia' },
    { nombre: 'Mamografía bilateral', tipo: 'mamografia' }
  ];

  readonly estados = ['todas', 'pendiente', 'programada', 'realizada', 'cancelada'];

  form: {
    paciente: string; ci: string; medicoSolicitante: string;
    fecha: string; urgente: boolean; estudio: string;
  } = {
    paciente: '', ci: '', medicoSolicitante: '',
    fecha: new Date().toISOString().split('T')[0],
    urgente: false, estudio: ''
  };

  constructor(
    private imagenService: ImagenologiaService,
    private padron: PadronService,
    private medicoService: MedicoService,
    private deepseekService: DeepseekService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.medicoService.listarMedicos().subscribe(lista => this.medicosLista = lista);
  }

  cargar(): void {
    this.cargando = true;
    this.errorCarga = false;
    this.imagenService.listarSolicitudes().subscribe({
      next: solicitudes => {
        this.solicitudes = solicitudes;
        this.cambiarFiltro(this.filtroEstado);
        this.cargando = false;
      },
      error: () => {
        this.errorCarga = true;
        this.cargando = false;
      }
    });
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.pagina = 1;
    this.filtradas = estado === 'todas'
      ? this.solicitudes
      : this.solicitudes.filter(s => s.estado === estado);
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { pendiente: 'warning', programada: 'primary', realizada: 'success', cancelada: 'danger' };
    return m[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { pendiente: 'Pendiente', programada: 'Programada', realizada: 'Realizada', cancelada: 'Cancelada', todas: 'Todas' };
    return m[estado] ?? estado;
  }

  abrirNuevo(): void {
    this.form = {
      paciente: '', ci: '', medicoSolicitante: '',
      fecha: new Date().toISOString().split('T')[0],
      urgente: false, estudio: ''
    };
    this.guardado = false;
    this.buscandoPaciente = false;
    this.pacienteEncontrado = null;
    this.estadoBusqueda = 'idle';
    this.medicoEncontrado = null;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = '';
    this.camposFaltantesVoz = [];
    this.vista = 'nuevo';
  }

  volver(): void {
    this.consultaPaciente++;
    this.vista = 'listado';
    this.guardado = false;
  }

  onCiInput(event: any): void {
    const ci = (event.detail.value ?? '').trim();
    const consulta = ++this.consultaPaciente;
    this.form.ci = ci;
    this.estadoBusqueda = 'idle';
    this.pacienteEncontrado = null;
    this.form.paciente = '';
    this.buscandoPaciente = ci.length >= 6;
    if (!this.buscandoPaciente) return;
    this.padron.buscarPorDocumento(ci).subscribe({
      next: encontrado => {
        if (consulta !== this.consultaPaciente) return;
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
        if (consulta !== this.consultaPaciente) return;
        this.buscandoPaciente = false;
        this.pacienteEncontrado = null;
        this.estadoBusqueda = 'no_encontrado';
        this.form.paciente = '';
      }
    });
  }

  onBusquedaMedicoInput(event: any): void {
    const t = (event.detail.value ?? '').trim().toLowerCase();
    this.terminoBusquedaMedico = t;
    this.medicoEncontrado = null;
    this.form.medicoSolicitante = '';

    if (t.length < 2) {
      this.medicosSugeridos = [];
      return;
    }

    this.medicosSugeridos = this.medicosLista.filter(m =>
      m.mdc_ci.includes(t) ||
      m.mdc_apellido_paterno.toLowerCase().includes(t) ||
      m.mdc_apellido_materno.toLowerCase().includes(t) ||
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

  formValido(): boolean {
    return !this.buscandoPaciente && !!(this.form.paciente && this.form.ci && this.form.medicoSolicitante && this.form.estudio);
  }

  guardando = false;

  guardar(): void {
    if (this.guardando || !this.formValido()) return;
    const estudioCat = this.catalogoEstudios.find(e => e.nombre === this.form.estudio);
    this.guardando = true;
    this.imagenService.crear({
      paciente: this.form.paciente,
      ci: this.form.ci,
      estudio: this.form.estudio,
      tipo: estudioCat?.tipo ?? 'radiografia',
      medicoSolicitante: this.form.medicoSolicitante,
      medicoId: this.medicoEncontrado?.mdc_id ?? null,
      urgente: this.form.urgente
    }).subscribe({
      next: nueva => {
        this.guardando = false;
        this.solicitudes = [nueva, ...this.solicitudes];
        this.cambiarFiltro(this.filtroEstado);
        this.guardado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la solicitud');
      }
    });
  }

  cancelarSolicitud(s: SolicitudImagen): void {
    this.imagenService.cancelarSolicitud(s.id).subscribe({
      next: actualizada => {
        this.solicitudes = this.solicitudes.map(x => x.id === actualizada.id ? actualizada : x);
        this.cambiarFiltro(this.filtroEstado);
        this.toastService.exito('Solicitud cancelada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo cancelar la solicitud')
    });
  }

  onErrorVoz(msg: string): void {
    this.toastService.error(msg);
  }

  procesarTranscripcionSolicitud(texto: string): void {
    this.procesandoVoz = true;
    const nombresEstudios = this.catalogoEstudios.map(e => e.nombre);

    this.deepseekService.extraerSolicitudEstudio(texto, nombresEstudios, {
      paciente: this.form.paciente, ci: this.form.ci,
      medicoSolicitante: this.form.medicoSolicitante, urgente: this.form.urgente
    }).subscribe({
      next: extraccion => {
        this.procesandoVoz = false;

        if (extraccion.ci && !this.form.ci) {
          this.onCiInput({ detail: { value: extraccion.ci } });
        }
        if (extraccion.paciente && !this.form.paciente) {
          this.form.paciente = extraccion.paciente;
        }
        if (extraccion.medicoSolicitante && !this.form.medicoSolicitante) {
          this.form.medicoSolicitante = extraccion.medicoSolicitante;
        }
        if (extraccion.urgente !== undefined) {
          this.form.urgente = extraccion.urgente;
        }
        const primerEstudio = (extraccion.estudiosMencionados ?? [])[0];
        if (primerEstudio && !this.form.estudio) {
          this.form.estudio = primerEstudio;
        }

        this.camposFaltantesVoz = extraccion.camposFaltantes ?? [];
        if (this.camposFaltantesVoz.length === 0) {
          this.toastService.exito('Formulario completado por voz');
        } else {
          this.toastService.advertencia(`Faltan datos: ${this.camposFaltantesVoz.join(', ')}. Puedes seguir dictando.`);
        }
      },
      error: (err: Error) => {
        this.procesandoVoz = false;
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }
}
