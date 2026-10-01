import { Component, OnInit } from '@angular/core';
import { LaboratorioService, SolicitudLab, EstudioLab } from '../../../core/services/laboratorio.service';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { Asegurado } from '../../../core/models/asegurado.model';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-lab-solicitudes',
  templateUrl: './solicitudes.page.html',
  styleUrls: ['./solicitudes.page.scss']
})
export class SolicitudesLabPage implements OnInit {

  solicitudes: SolicitudLab[] = [];
  filtradas: SolicitudLab[] = [];
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionada: SolicitudLab | null = null;
  filtroEstado = 'todas';
  guardado = false;

  buscandoPaciente = false;
  pacienteEncontrado: Asegurado | null = null;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' = 'idle';

  catalogoEstudios: EstudioLab[] = [];
  estudiosSugeridos: EstudioLab[] = [];
  terminoBusquedaEstudio = '';
  medicosLista: Medico[] = [];
  medicosSugeridos: Medico[] = [];
  medicoEncontrado: Medico | null = null;
  terminoBusquedaMedico = '';

  procesandoVoz = false;
  camposFaltantesVoz: string[] = [];

  form: {
    paciente: string; ci: string; medicoSolicitante: string;
    fecha: string; hora: string; urgente: boolean;
    estudiosSeleccionados: string[];
  } = {
    paciente: '', ci: '', medicoSolicitante: '',
    fecha: new Date().toISOString().split('T')[0],
    hora: '08:00', urgente: false,
    estudiosSeleccionados: []
  };

  readonly estados = ['todas', 'pendiente', 'en_proceso', 'completada', 'cancelada'];

  readonly horas = ['07:00','07:30','08:00','08:30','09:00','09:30','10:00','10:30',
                    '11:00','11:30','12:00','12:30','13:00','13:30','14:00','14:30'];

  constructor(
    private labService: LaboratorioService,
    private aseguradoService: AseguradoService,
    private medicoService: MedicoService,
    private deepseekService: DeepseekService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.labService.listarSolicitudes().subscribe(lista => {
      this.solicitudes = lista;
      this.aplicarFiltro();
      this.cargando = false;
    });
    this.medicoService.listarMedicos().subscribe(lista => {
      this.medicosLista = lista;
    });
    this.labService.listarCatalogo().subscribe(lista => {
      this.catalogoEstudios = lista;
    });
  }

  aplicarFiltro(): void {
    this.filtradas = this.filtroEstado === 'todas'
      ? [...this.solicitudes]
      : this.solicitudes.filter(s => s.estado === this.filtroEstado);
  }

  cambiarFiltro(estado: string): void {
    this.filtroEstado = estado;
    this.aplicarFiltro();
  }

  verDetalle(s: SolicitudLab): void {
    this.seleccionada = { ...s };
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = {
      paciente: '', ci: '', medicoSolicitante: '',
      fecha: new Date().toISOString().split('T')[0],
      hora: '08:00', urgente: false, estudiosSeleccionados: []
    };
    this.guardado = false;
    this.pacienteEncontrado = null;
    this.estadoBusqueda = 'idle';
    this.medicoEncontrado = null;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = '';
    this.estudiosSugeridos = [];
    this.terminoBusquedaEstudio = '';
    this.camposFaltantesVoz = [];
    this.vista = 'nuevo';
  }

  onErrorVoz(msg: string): void {
    this.toastService.error(msg);
  }

  procesarTranscripcionSolicitud(texto: string): void {
    this.procesandoVoz = true;
    const nombresEstudios = this.catalogoEstudios.map(e => e.est_nombre);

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
        for (const nombre of extraccion.estudiosMencionados ?? []) {
          const estudio = this.catalogoEstudios.find(e => e.est_nombre === nombre);
          if (estudio) this.agregarEstudio(estudio);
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
    this.aseguradoService.buscarPorCi(ci).subscribe(asegurado => {
      this.buscandoPaciente = false;
      if (asegurado) {
        this.pacienteEncontrado = asegurado;
        this.estadoBusqueda = 'encontrado';
        this.form.paciente = `${asegurado.sgr_apellido_paterno} ${asegurado.sgr_apellido_materno}, ${asegurado.sgr_nombre}`;
      } else {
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

  onFechaChange(event: any): void {
    const val = event.detail.value;
    if (val) this.form.fecha = val.substring(0, 10);
  }

  edadAsegurado(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  }

  guardando = false;

  guardar(): void {
    this.guardando = true;
    this.labService.agregarSolicitud({
      paciente: this.form.paciente,
      ci: this.form.ci,
      medicoSolicitante: this.form.medicoSolicitante,
      medicoId: this.medicoEncontrado?.mdc_id ?? null,
      urgente: this.form.urgente,
      estudios: [...this.form.estudiosSeleccionados]
    }).subscribe({
      next: nueva => {
        this.guardando = false;
        this.solicitudes = [nueva, ...this.solicitudes];
        this.aplicarFiltro();
        this.guardado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la solicitud');
      }
    });
  }

  cancelarSolicitud(): void {
    if (!this.seleccionada) return;
    this.labService.cancelarSolicitud(this.seleccionada.id).subscribe({
      next: actualizada => {
        this.seleccionada = actualizada;
        this.aplicarFiltro();
        this.toastService.exito('Solicitud cancelada');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo cancelar la solicitud')
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
    this.guardado = false;
  }

  formValido(): boolean {
    return !!(this.form.paciente && this.form.ci && this.form.medicoSolicitante && this.form.estudiosSeleccionados.length > 0);
  }

  onBusquedaEstudioInput(event: any): void {
    const t = (event.detail.value ?? '').trim().toLowerCase();
    this.terminoBusquedaEstudio = event.detail.value ?? '';

    if (t.length < 2) {
      this.estudiosSugeridos = [];
      return;
    }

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

  especialidadMedico(id: number): string {
    const nombres: Record<number, string> = { 1: 'Medicina General', 2: 'Pediatría', 3: 'Ginecología', 4: 'Medicina Interna', 5: 'Cirugía' };
    return nombres[id] ?? `Especialidad ${id}`;
  }

  colorEstado(estado: string): string {
    const m: Record<string, string> = { pendiente: 'warning', en_proceso: 'primary', completada: 'success', cancelada: 'danger' };
    return m[estado] ?? 'medium';
  }

  etiquetaEstado(estado: string): string {
    const m: Record<string, string> = { pendiente: 'Pendiente', en_proceso: 'En proceso', completada: 'Completada', cancelada: 'Cancelada', todas: 'Todas' };
    return m[estado] ?? estado;
  }

  pendientes(): number { return this.solicitudes.filter(s => s.estado === 'pendiente').length; }
  urgentes(): number  { return this.solicitudes.filter(s => s.urgente && s.estado !== 'cancelada').length; }
}
