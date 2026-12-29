import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { combineLatest, Subscription, switchMap, timer } from 'rxjs';
import { LaboratorioService, SolicitudLab, EstudioLab } from '../../../core/services/laboratorio.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';
import { PacienteContexto, PacienteContextoService } from '../../../core/services/paciente-contexto.service';

@Component({
  standalone: false,
  selector: 'app-ce-laboratorio',
  templateUrl: './laboratorio.page.html',
  styleUrls: ['./laboratorio.page.scss']
})
export class CeLaboratorioPage implements OnInit, OnDestroy {

  vista: 'listado' | 'nuevo' = 'listado';
  solicitudes: SolicitudLab[] = [];
  catalogoEstudios: EstudioLab[] = [];
  medicosLista: Medico[] = [];
  cargando = true;
  errorListado = false;
  cargandoCatalogos = true;
  errorCatalogos = false;
  enviando = false;
  readonly porPagina = 10;
  pagina = 1;
  filtro = '';
  filtroEstado = '';
  readonly estados = ['pendiente', 'en_proceso', 'completada', 'cancelada'];
  private consultaPaciente?: Subscription;
  private consultaListado?: Subscription;
  private consultaCatalogos?: Subscription;

  // Búsqueda de paciente
  buscandoPaciente = false;
  pacienteEncontrado: Paciente | null = null;
  estadoBusqueda: 'idle' | 'encontrado' | 'no_encontrado' | 'error' = 'idle';

  // Búsqueda de médico
  terminoBusquedaMedico = '';
  medicoEncontrado: Medico | null = null;
  medicosSugeridos: Medico[] = [];

  // Búsqueda de estudios
  terminoBusquedaEstudio = '';
  estudiosSugeridos: EstudioLab[] = [];
  pacienteContextoActual: PacienteContexto | null = null;
  private queryParamsSub?: Subscription;

  form: {
    paciente: string; ci: string; medicoSolicitante: string;
    urgente: boolean;
    estudiosSeleccionados: string[];
  } = this.formVacio();

  constructor(
    private labService: LaboratorioService,
    private padron: PadronService,
    private medicoService: MedicoService,
    private authService: AuthService,
    private toastService: ToastService,
    private pacienteContexto: PacienteContextoService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.cargarListado();
    this.cargarCatalogos();
    this.queryParamsSub = this.route.queryParamMap.subscribe(qp => {
      this.pacienteContextoActual = this.pacienteContexto.pacienteActual;
      if (qp.get('nuevo') === '1' && this.pacienteContextoActual && this.vista !== 'nuevo') {
        this.abrirNuevo();
      }
    });
  }

  ionViewWillEnter(): void {
    this.pacienteContextoActual = this.pacienteContexto.pacienteActual;
    const qp = this.route.snapshot.queryParamMap;
    if (
      qp.get('nuevo') === '1' &&
      this.pacienteContextoActual &&
      (this.vista !== 'nuevo' || this.form.ci !== this.pacienteContextoActual.ci)
    ) {
      this.abrirNuevo();
    }
  }

  ngOnDestroy(): void {
    this.queryParamsSub?.unsubscribe();
    this.consultaPaciente?.unsubscribe();
    this.consultaListado?.unsubscribe();
    this.consultaCatalogos?.unsubscribe();
  }

  cargarListado(): void {
    this.consultaListado?.unsubscribe();
    this.cargando = true;
    this.errorListado = false;
    this.consultaListado = this.labService.consultarSolicitudes().subscribe({
      next: solicitudes => {
        this.solicitudes = solicitudes;
        this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtradas.length / this.porPagina)));
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.errorListado = true; },
    });
  }

  cargarCatalogos(): void {
    this.consultaCatalogos?.unsubscribe();
    this.cargandoCatalogos = true;
    this.errorCatalogos = false;
    this.consultaCatalogos = combineLatest([
      this.labService.listarCatalogo(),
      this.medicoService.listarMedicos()
    ]).subscribe({
      next: ([catalogo, medicos]) => {
        this.catalogoEstudios = catalogo;
        this.medicosLista = medicos;
        this.cargandoCatalogos = false;
        if (this.vista === 'nuevo' && !this.medicoEncontrado && !this.form.medicoSolicitante) {
          this.autoseleccionarMedicoSesion();
        }
      },
      error: () => { this.cargandoCatalogos = false; this.errorCatalogos = true; },
    });
  }

  get filtradas(): SolicitudLab[] {
    const termino = this.normalizar(this.filtro.trim());
    return this.solicitudes.filter(s =>
      (!this.filtroEstado || s.estado === this.filtroEstado) &&
      (!termino || this.normalizar([s.paciente, s.ci, s.medicoSolicitante, ...s.estudios].join(' ')).includes(termino))
    );
  }

  private normalizar(texto: string): string {
    return texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  abrirNuevo(): void {
    this.consultaPaciente?.unsubscribe();
    this.buscandoPaciente = false;
    this.form = this.formVacio();
    this.pacienteEncontrado = null;
    this.estadoBusqueda = 'idle';
    this.medicoEncontrado = null;
    this.medicosSugeridos = [];
    this.terminoBusquedaMedico = '';
    this.estudiosSugeridos = [];
    this.terminoBusquedaEstudio = '';
    this.vista = 'nuevo';

    // Si hay un paciente en atención (admitido desde el dashboard/admisión/consulta), se precarga
    // en vez de forzar a buscarlo de nuevo por CI.
    const paciente = this.pacienteContexto.pacienteActual;
    this.pacienteContextoActual = paciente;
    if (paciente) {
      this.form.ci = paciente.ci;
      this.form.paciente = paciente.nombreCompleto;
      this.estadoBusqueda = 'encontrado';
      const buscar$ = paciente.id
        ? this.padron.obtenerPaciente(paciente.id)
        : this.padron.buscarPorDocumento(paciente.ci);
      this.consultaPaciente = buscar$.subscribe({
        next: encontrado => (this.pacienteEncontrado = encontrado ?? null),
        error: () => (this.pacienteEncontrado = null)
      });
    }
    this.autoseleccionarMedicoSesion();
  }

  private autoseleccionarMedicoSesion(): void {
    const usuario = this.authService.obtenerUsuarioActual();
    if (!usuario) return;
    const med = this.medicosLista.find(m => m.mdc_usuario_id === usuario.srs_id);
    if (med) {
      this.seleccionarMedico(med);
    }
  }

  volverAConsulta(): void {
    this.router.navigate(['/consulta-externa/consulta']);
  }

  volver(): void {
    if (this.enviando) return;
    this.consultaPaciente?.unsubscribe();
    this.vista = 'listado';
  }

  // Búsqueda paciente por CI
  buscarPorCi(valor: string): void {
    this.consultaPaciente?.unsubscribe();
    const ci = valor.trim();
    this.form.ci = ci;
    this.estadoBusqueda = 'idle';
    this.pacienteEncontrado = null;
    this.form.paciente = '';
    this.buscandoPaciente = ci.length >= 6;
    if (!this.buscandoPaciente) return;
    this.consultaPaciente = timer(250).pipe(switchMap(() => this.padron.buscarPorDocumento(ci))).subscribe({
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
        this.estadoBusqueda = 'error';
      }
    });
  }

  // Búsqueda médico solicitante
  buscarMedico(termino: string): void {
    const t = this.normalizar(termino.trim());
    this.terminoBusquedaMedico = termino;
    this.medicoEncontrado = null;
    this.form.medicoSolicitante = '';
    this.medicosSugeridos = this.medicosLista.filter(m =>
      this.normalizar([m.mdc_nombre, m.mdc_apellido_paterno, m.mdc_apellido_materno, m.mdc_ci].join(' ')).includes(t)
    ).slice(0, 5);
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
  buscarEstudio(termino: string): void {
    const t = this.normalizar(termino.trim());
    this.terminoBusquedaEstudio = termino;
    this.estudiosSugeridos = this.catalogoEstudios.filter(e =>
      !this.form.estudiosSeleccionados.includes(e.est_nombre) &&
      this.normalizar([e.est_nombre, e.est_categoria, e.est_codigo].join(' ')).includes(t)
    ).slice(0, 5);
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
    if (this.enviando) return;
    if (!this.formValido()) {
      this.toastService.advertencia('Complete todos los campos requeridos y agregue al menos un estudio');
      return;
    }
    const nueva = {
      paciente: this.form.paciente,
      ci: this.form.ci,
      medicoSolicitante: this.form.medicoSolicitante,
      medicoId: this.medicoEncontrado?.mdc_id,
      urgente: this.form.urgente,
      estudios: [...this.form.estudiosSeleccionados]
    };
    this.enviando = true;
    this.labService.agregarSolicitud(nueva).subscribe({
      next: solicitud => {
        this.consultaListado?.unsubscribe();
        this.solicitudes = [solicitud, ...this.solicitudes.filter(s => s.id !== solicitud.id)];
        this.enviando = false;
        this.pagina = 1;
        this.filtro = '';
        this.filtroEstado = '';
        this.volver();
        if (this.cargando || this.errorListado) this.cargarListado();
        this.toastService.exito('Solicitud de laboratorio registrada');
      },
      error: err => {
        this.enviando = false;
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
      urgente: false,
      estudiosSeleccionados: [] as string[],
    };
  }
}
