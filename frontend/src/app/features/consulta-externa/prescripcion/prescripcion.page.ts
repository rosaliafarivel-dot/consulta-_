import { especialidadesUnicas, mismaEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Subject, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Diagnostico, opcionesDiagnostico } from '../../../core/models/clinico.model';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { ClinicoService, Medicamento } from '../../../core/services/clinico.service';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { ConsultaExternaService } from '../../../core/services/consulta-externa.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { AuthService } from '../../../core/services/auth.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PadronService } from '../../../core/services/padron.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PdfPrescripcionService } from '../../../shared/services/pdf-prescripcion.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { VozService } from '../../../core/services/voz.service';
import { ToastService } from '../../../shared/services/toast.service';

/** Sentinel de opción "Otros" en el select de medicamento. */
const OTROS = -1;

interface ItemReceta {
  medicamento: Medicamento | null;
  nombreLibre?: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  via: string;
}

/** Fila del listado de pacientes admitidos hoy (esperando prescripción). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  consultorioNombre: string;
}

@Component({
  standalone: false,
  selector: 'app-prescripcion',
  templateUrl: './prescripcion.page.html',
  styleUrls: ['./prescripcion.page.scss']
})
export class PrescripcionPage implements OnInit {
  diagnosticos: Diagnostico[] = [];
  diagnosticosOpc: ReturnType<typeof opcionesDiagnostico> = [];
  medicamentos: Medicamento[] = [];
  cargando = true;
  emitiendo = false;
  emitida = false;
  codigoEmitido = '';

  readonly OTROS = OTROS;
  esOtros = false;

  modoVoz: 'inactivo' | 'escuchando' | 'procesando' = 'inactivo';

  diagnosticoId: number | null = null;
  items: ItemReceta[] = [];
  dictadosPendientes: ItemReceta[] = [];

  nuevoItem = {
    medicamentoId: null as number | null,
    nombreLibre: '',
    dosis: '',
    frecuencia: '',
    duracion: '',
    via: ''
  };

  readonly frecuencias = ['Cada 4 horas', 'Cada 6 horas', 'Cada 8 horas', 'Cada 12 horas', 'Una vez al día', 'Dos veces al día', 'Tres veces al día'];
  readonly duraciones = ['3 días', '5 días', '7 días', '10 días', '14 días', '21 días', '30 días', 'Indefinido'];
  // [PREVIEW cbc7d79] Vías de administración y estado reactivo (aditivo)
  readonly viasAdministracion = ['Oral', 'Sublingual', 'Intramuscular', 'Intravenosa', 'Subcutánea', 'Tópica', 'Inhalatoria', 'Oftálmica', 'Ótica', 'Rectal'];
  private pacienteContextoClave: string | null = null;
  private catalogosCargados = false;
  private readonly recargarLista$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  paciente: PacienteContexto | null = null;

  /** El módulo siempre arranca en el listado de admitidos de hoy, salvo que ya venga un paciente en contexto. */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | null = null;
  cargandoEspecialidades = true;
  readonly fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  constructor(
    private clinicoService: ClinicoService,
    private prescripcionService: PrescripcionService,
    private pacienteContexto: PacienteContextoService,
    private authService: AuthService,
    private pdfService: PdfPrescripcionService,
    private deepseekService: DeepseekService,
    private vozService: VozService,
    private toastService: ToastService,
    private medicoService: MedicoService,
    private padron: PadronService,
    private reservaService: ReservaService,
    private consultaExternaSrv: ConsultaExternaService,
    private sanitizer: DomSanitizer,
    private router: Router
  ) {}

  protected sincronizarVistaInicial(): void {
    const ctx = this.pacienteContexto.pacienteActual;
    const claveActual = ctx ? `${ctx.id}-${ctx.reservaId ?? 'sin'}` : null;
    if (claveActual !== this.pacienteContextoClave) {
      this.pacienteContextoClave = claveActual;
      this.paciente = ctx;
      this.vista = ctx ? 'formulario' : 'listado';
    }
    if (!this.catalogosCargados && this.especialidades.length > 0) {
      this.catalogosCargados = true;
    }
  }

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = this.paciente ? 'formulario' : 'listado';

    if (this.vista === 'listado') {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });

    combineLatest([
      this.clinicoService.listarDiagnosticos(),
      this.clinicoService.listarMedicamentos()
    ]).subscribe(([diagnosticos, medicamentos]) => {
      this.diagnosticos = diagnosticos;
      this.diagnosticosOpc = opcionesDiagnostico(diagnosticos);
      this.medicamentos = medicamentos;
      this.cargando = false;
    });
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  /** Carga los pacientes admitidos hoy (reserva en estado 'atendida') para la especialidad elegida. */
  private cargarPacientesAtendidos(): void {
    if (!this.especialidadId) {
      this.pacientesAtendidos = [];
      return;
    }
    this.cargandoPacientes = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId) &&
          r.rsr_fecha === this.fechaValidacion &&
          r.rsr_estado === 'atendida'
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (PacienteAtendido | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearPaciente(r, p)),
            // Una persona que ya no está en el padrón no debe tumbar todo el worklist.
            catchError(() => of(null))
          )))
      )
    ).subscribe({
      next: filas => {
        this.pacientesAtendidos = filas.filter((f): f is PacienteAtendido => !!f);
        this.cargandoPacientes = false;
      },
      error: () => {
        this.pacientesAtendidos = [];
        this.cargandoPacientes = false;
      }
    });
  }

  private mapearPaciente(r: Reserva, p: Paciente): PacienteAtendido {
    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—'
    };
  }

  /** Selecciona un paciente del listado y abre el formulario de prescripción para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = 'formulario';
  }

  /** Vuelve al listado de admitidos (sin confirmación: una receta no emitida no se pierde nada crítico). */
  volverAlListado(): void {
    this.nueva();
    this.pacienteContexto.limpiar();
    this.paciente = null;
    this.vista = 'listado';
    if (this.especialidades.length === 0) {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  onMedicamentoChange(): void {
    this.esOtros = this.nuevoItem.medicamentoId === OTROS;
    if (this.esOtros) {
      this.nuevoItem.via = '';
      return;
    }
    const med = this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId);
    if (med) this.nuevoItem.via = med.mdm_via_administracion;
  }

  agregarItem(): void {
    const med = this.esOtros ? null : this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId) ?? null;
    const nombreLibre = this.nuevoItem.nombreLibre.trim();
    if ((!med && !nombreLibre) || !this.nuevoItem.dosis || !this.nuevoItem.frecuencia || !this.nuevoItem.duracion) return;
    this.items.push({
      medicamento: med,
      nombreLibre: med ? undefined : nombreLibre,
      dosis: this.nuevoItem.dosis,
      frecuencia: this.nuevoItem.frecuencia,
      duracion: this.nuevoItem.duracion,
      via: this.nuevoItem.via
    });
    this.nuevoItem = { medicamentoId: null, nombreLibre: '', dosis: '', frecuencia: '', duracion: '', via: '' };
    this.esOtros = false;
    this.cargarSiguienteDictado();
  }

  eliminarItem(index: number): void {
    this.items.splice(index, 1);
  }

  activarVoz(): void {
    if (this.modoVoz !== 'inactivo') {
      if (this.modoVoz === 'escuchando') {
        this.vozService.detener();
      }
      return;
    }

    if (!this.vozService.disponible) {
      this.toastService.error('Micrófono no disponible en este navegador.');
      return;
    }

    this.modoVoz = 'escuchando';

    this.vozService.iniciarEscucha('es-ES').subscribe({
      next: transcript => {
        this.modoVoz = 'procesando';
        this.procesarTranscripcion(transcript);
      },
      error: err => {
        this.modoVoz = 'inactivo';
        const msg = typeof err === 'string' ? err : err?.message || 'Error al capturar audio';
        this.toastService.error(msg);
      }
    });
  }

  private procesarTranscripcion(texto: string): void {
    this.deepseekService.extraerPrescripcion(texto, this.medicamentos, this.diagnosticos).subscribe({
      next: extraccion => {
        const diagnosticoId = Number(extraccion.diagnosticoId);
        let diagnosticoAgregado = false;
        if (extraccion.diagnosticoId != null && !this.diagnosticoId && this.diagnosticos.some(d => d.dgn_id === diagnosticoId)) {
          this.diagnosticoId = diagnosticoId;
          diagnosticoAgregado = true;
        }
        let reconocidos = 0;
        (Array.isArray(extraccion.items) ? extraccion.items : []).forEach(item => {
          const med = this.medicamentos.find(m => m.mdm_id === Number(item.medicamentoId));
          if (med) {
            reconocidos++;
            this.dictadosPendientes.push({
              medicamento: med,
              dosis: typeof item.dosis === 'string' ? item.dosis.trim() : '',
              frecuencia: typeof item.frecuencia === 'string' ? item.frecuencia.trim() : '',
              duracion: typeof item.duracion === 'string' ? item.duracion.trim() : '',
              via: med.mdm_via_administracion
            });
          }
        });
        this.cargarSiguienteDictado();
        this.modoVoz = 'inactivo';
        if (reconocidos) this.toastService.exito(`${reconocidos} medicamento(s) reconocido(s). Revise y agregue cada uno a la receta.`);
        else if (diagnosticoAgregado) this.toastService.advertencia('Diagnóstico reconocido; no se identificó un medicamento del catálogo.');
        else this.toastService.advertencia('No se reconocieron datos del catálogo. Intente dictar el nombre y presentación del medicamento.');
      },
      error: (err: Error) => {
        this.modoVoz = 'inactivo';
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  get puedeCargarDictado(): boolean {
    const f = this.nuevoItem;
    return !f.medicamentoId && !f.nombreLibre && !f.dosis && !f.frecuencia && !f.duracion;
  }

  cargarSiguienteDictado(): void {
    if (!this.puedeCargarDictado || !this.dictadosPendientes.length) return;
    const item = this.dictadosPendientes.shift()!;
    this.esOtros = false;
    this.nuevoItem = { medicamentoId: item.medicamento?.mdm_id ?? null, nombreLibre: '',
      dosis: item.dosis, frecuencia: item.frecuencia, duracion: item.duracion, via: item.via };
  }

  nombreItem(item: ItemReceta): string {
    return item.medicamento?.mdm_nombre_comercial ?? item.nombreLibre ?? '';
  }

  emitir(): void {
    if (this.emitiendo || this.items.length === 0) return;
    this.emitiendo = true;
    const paciente = this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();
    this.prescripcionService.emitirPrescripcion({
      prs_paciente_id: paciente?.id ?? null,
      prs_paciente_nombre: paciente?.nombreCompleto ?? 'Paciente sin identificar',
      prs_medico_nombre: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      prs_diagnostico_id: this.diagnosticoId,
      prs_fecha: new Date().toISOString().slice(0, 10),
      prs_items: this.items.map(item => ({
        itp_medicamento_id: item.medicamento?.mdm_id ?? null,
        itp_medicamento_nombre: this.nombreItem(item),
        itp_dosis: item.dosis,
        itp_frecuencia: item.frecuencia,
        itp_duracion: item.duracion,
        itp_via: item.via
      }))
    }).subscribe(nueva => {
      this.emitiendo = false;
      this.codigoEmitido = nueva.prs_codigo;
      this.emitida = true;
    }, err => {
      this.emitiendo = false;
      const mensaje = err?.error?.error?.message
        ?? (err?.status === 409
          ? 'La receta entró en conflicto con otro registro. Actualiza la pantalla e inténtalo de nuevo.'
          : 'No se pudo emitir la prescripción. Revisa los datos e inténtalo de nuevo.');
      this.toastService.error(mensaje);
    });
  }

  imprimir(): void {
    const paciente = this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();
    const diagnostico = this.diagnosticos.find(d => d.dgn_id === this.diagnosticoId);
    this.pdfService.generar({
      codigo: this.codigoEmitido || 'BORRADOR',
      paciente: paciente?.nombreCompleto ?? 'Paciente sin identificar',
      medico: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      fecha: new Date().toISOString().slice(0, 10),
      diagnostico: diagnostico ? `${diagnostico.dgn_codigo_cie10} — ${diagnostico.dgn_nombre}` : undefined,
      items: this.items.map(item => ({
        nombre: this.nombreItem(item),
        dosis: item.dosis,
        frecuencia: item.frecuencia,
        duracion: item.duracion,
        via: item.via
      }))
    });
  }

  nueva(): void {
    this.diagnosticoId = null;
    this.items = [];
    this.dictadosPendientes = [];
    this.nuevoItem = { medicamentoId: null, nombreLibre: '', dosis: '', frecuencia: '', duracion: '', via: '' };
    this.esOtros = false;
    this.emitiendo = false;
    this.emitida = false;
    this.codigoEmitido = '';
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    const enFichaje = this.router.url.startsWith('/consulta-externa/fichaje/');
    this.pacienteContexto.limpiar();
    this.router.navigate([enFichaje ? '/consulta-externa/fichaje/consultorios' : '/consulta-externa/dashboard']);
  }
}
