import { especialidadesUnicas, mismaEspecialidad } from '../../../core/utils/especialidades.util';
import {
  VisorPdfDocumento,
  abrirVisorEnPestana,
  crearVisorPdf,
  descargarVisorPdf,
  revocarVisorPdf,
} from '../../../core/utils/pdf-visor.util';
import { Component, DestroyRef, OnDestroy, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { Subject, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Diagnostico } from '../../../core/models/clinico.model';
import { Prescripcion } from '../../../core/models/farmacia.model';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import { ClinicoService, Medicamento } from '../../../core/services/clinico.service';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { AuthService } from '../../../core/services/auth.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PadronService } from '../../../core/services/padron.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ConsultaExternaService, EstadoAfiliadoConsulta } from '../../../core/services/consulta-externa.service';
import { PdfPrescripcionService } from '../../../shared/services/pdf-prescripcion.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { VozService } from '../../../core/services/voz.service';
import { ToastService } from '../../../shared/services/toast.service';

/** Sentinel de opción "Otros" en el select de medicamento. */
const OTROS = -1;

type AlergiaActiva = NonNullable<EstadoAfiliadoConsulta['alergias']>[number];

interface ItemReceta {
  medicamento: Medicamento | null;
  nombreLibre?: string;
  dosis: string;
  via: string;
  frecuencia: string;
  duracion: string;
  cantidadTotal: string;
  indicaciones: string;
}

/** Fila de la bandeja inicial de pacientes admitidos/atendidos en la fecha seleccionada. */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  numeroFicha: string;
  matricula: string;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
  consultorioNombre: string;
  diagnosticoId: number | null;
  diagnosticoTexto: string;
  notaConsultaId: number | null;
  recetaEmitida: Prescripcion | null;
  estadoRecetaEtiqueta: 'Emitida' | 'Pendiente';
  estadoRecetaColor: 'success' | 'warning';
}

@Component({
  standalone: false,
  selector: 'app-prescripcion',
  templateUrl: './prescripcion.page.html',
  styleUrls: ['./prescripcion.page.scss']
})
export class PrescripcionPage implements OnInit, OnDestroy {
  diagnosticos: Diagnostico[] = [];
  medicamentos: Medicamento[] = [];
  cargando = true;
  guardando = false;
  emitida = false;
  codigoEmitido = '';
  ultimaRecetaEmitida: Prescripcion | null = null;
  visorPdf: VisorPdfDocumento | null = null;

  readonly OTROS = OTROS;
  esOtros = false;

  modoVoz: 'inactivo' | 'escuchando' | 'procesando' = 'inactivo';

  diagnosticoId: number | null = null;
  busquedaCie10 = '';
  busquedaMedicamento = '';
  items: ItemReceta[] = [];
  dictadosPendientes: ItemReceta[] = [];
  editandoIndex: number | null = null;

  nuevoItem = {
    medicamentoId: null as number | null,
    nombreLibre: '',
    dosis: '',
    via: 'Oral',
    frecuencia: '',
    duracion: '',
    cantidadTotal: '',
    indicaciones: ''
  };

  readonly viasAdministracion = [
    'Oral',
    'Intramuscular',
    'Intravenosa',
    'Subcutánea',
    'Sublingual',
    'Tópica',
    'Oftálmica',
    'Ótica',
    'Nasal',
    'Inhalatoria',
    'Rectal',
    'Vaginal',
  ];
  readonly frecuencias = ['Cada 4 horas', 'Cada 6 horas', 'Cada 8 horas', 'Cada 12 horas', 'Una vez al día', 'Dos veces al día', 'Tres veces al día'];
  readonly duraciones = ['3 días', '5 días', '7 días', '10 días', '14 días', '21 días', '30 días', 'Indefinido'];

  paciente: PacienteContexto | null = null;
  alergiasPaciente: AlergiaActiva[] = [];
  cargandoAlergias = false;
  historialRecetas: Prescripcion[] = [];
  cargandoHistorial = false;
  private pacienteContextoClave: string | null = null;

  /** Arranca en el listado de admitidos/atendidos de hoy salvo que ya venga un paciente en contexto. */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | 'TODAS' = 'TODAS';
  cargandoEspecialidades = true;
  fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();
  private catalogosCargados = false;
  private readonly recargarLista$ = new Subject<void>();
  private readonly destroyRef = inject(DestroyRef);

  // Buscador rápido de asegurado por CI, matrícula o nombre en la bandeja inicial
  terminoBusquedaAsegurado = '';
  buscandoAsegurados = false;
  busquedaAseguradoRealizada = false;
  resultadosAsegurados: Paciente[] = [];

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

  ngOnDestroy(): void {
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    this.recargarLista$.pipe(
      switchMap(() => {
        const fecha = /^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion) ? this.fechaValidacion : this.hoy();
        this.cargandoPacientes = true;
        return this.reservaService.reservasEnRango(fecha, fecha, { estado: 'confirmada,atendida' }).pipe(
          map(reservas => reservas
            .filter(r =>
              this.especialidadId === 'TODAS' ||
              mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId)
            )
            .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
          ),
          switchMap(reservas => {
            if (reservas.length === 0) return of([] as PacienteAtendido[]);
            const reservaIds = reservas.map(r => r.rsr_id);
            return forkJoin({
              pacientes: forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
                catchError(() => of(null))
              ))),
              notas: this.clinicoService.listarNotasConsulta({ reservaIds }).pipe(catchError(() => of([]))),
              prescripciones: this.prescripcionService.consultarPrescripciones().pipe(catchError(() => of([] as Prescripcion[]))),
            }).pipe(
              map(({ pacientes, notas, prescripciones }) => {
                const notaMedicaPorReserva = new Map<number, { diagnosticoId: number | null; notaId: number | null }>();
                for (const n of notas) {
                  if (n.reservaId === null || n.reservaId === undefined) continue;
                  const previo = notaMedicaPorReserva.get(n.reservaId);
                  if (n.diagnosticoId !== null && n.diagnosticoId !== undefined) {
                    notaMedicaPorReserva.set(n.reservaId, { diagnosticoId: n.diagnosticoId, notaId: n.id });
                  } else if (!previo && (n.subjetivo || n.objetivo || n.analisis || n.plan)) {
                    notaMedicaPorReserva.set(n.reservaId, { diagnosticoId: null, notaId: n.id });
                  }
                }

                return reservas
                  .map((r, idx) => {
                    const p = pacientes[idx];
                    if (!p) return null;
                    const metaNota = notaMedicaPorReserva.get(r.rsr_id);
                    const receta = prescripciones.find(pr =>
                      pr.prs_reserva_id === r.rsr_id ||
                      (pr.prs_paciente_id === r.rsr_persona_id && pr.prs_fecha === fecha)
                    ) ?? null;
                    return this.mapearPaciente(
                      r,
                      p,
                      metaNota?.diagnosticoId ?? receta?.prs_diagnostico_id ?? null,
                      metaNota?.notaId ?? null,
                      receta
                    );
                  })
                  .filter((f): f is PacienteAtendido => !!f);
              })
            );
          }),
          catchError(() => of([] as PacienteAtendido[]))
        );
      }),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(filas => {
      this.pacientesAtendidos = filas;
      this.cargandoPacientes = false;
    });

    combineLatest([
      this.clinicoService.listarDiagnosticos(),
      this.clinicoService.listarMedicamentos()
    ]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(([diagnosticos, medicamentos]) => {
      this.diagnosticos = diagnosticos;
      this.medicamentos = medicamentos;
      this.cargando = false;
    });

    this.sincronizarVistaInicial();
  }

  ionViewWillEnter(): void {
    this.sincronizarVistaInicial();
  }

  private sincronizarVistaInicial(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    const claveActual = this.paciente
      ? `${this.paciente.id}:${this.paciente.reservaId ?? ''}:${this.paciente.especialidadId ?? ''}`
      : null;

    if (claveActual !== this.pacienteContextoClave) {
      this.pacienteContextoClave = claveActual;
      this.nueva();
    }

    this.vista = this.paciente ? 'formulario' : 'listado';
    if (this.paciente) {
      if (this.paciente.diagnosticoId !== null && this.paciente.diagnosticoId !== undefined && !this.diagnosticoId) {
        this.diagnosticoId = this.paciente.diagnosticoId;
      }
      this.cargarContextoClinicoPaciente(this.paciente);
    } else {
      this.alergiasPaciente = [];
      this.historialRecetas = [];
    }

    if (!this.catalogosCargados) {
      forkJoin({
        especialidades: this.medicoService.listarEspecialidades(),
        consultorios: this.medicoService.listarConsultorios()
      }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(({ especialidades, consultorios }) => {
        this.especialidades = especialidades;
        this.consultoriosMapa = new Map(consultorios.map(c => [c.cns_id, c]));
        this.cargandoEspecialidades = false;
        this.catalogosCargados = true;
        if (this.vista === 'listado') {
          this.cargarPacientesAtendidos();
        }
      });
    } else if (this.vista === 'listado') {
      this.cargarPacientesAtendidos();
    }
  }

  private cargarContextoClinicoPaciente(ctx: PacienteContexto): void {
    this.cargandoAlergias = true;
    this.cargandoHistorial = true;

    this.consultaExternaSrv.obtenerEstadoAfiliado(ctx.id).pipe(
      catchError(() => of(null)),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(est => {
      this.alergiasPaciente = est?.alergias ?? [];
      this.cargandoAlergias = false;
    });

    this.prescripcionService.consultarPrescripciones(ctx.id).pipe(
      catchError(() => of([] as Prescripcion[])),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(lista => {
      this.historialRecetas = [...lista].sort((a, b) => b.prs_id - a.prs_id);
      this.cargandoHistorial = false;
    });

    // Si el médico llegó directo o desde Signos/Admisión sin diagnosticoId en contexto, intentar resolverlo desde la nota de reserva
    if (!this.diagnosticoId && ctx.reservaId) {
      this.clinicoService.listarNotasConsulta({ reservaId: ctx.reservaId }).pipe(
        catchError(() => of([])),
        takeUntilDestroyed(this.destroyRef)
      ).subscribe(notas => {
        const conDx = [...notas].reverse().find(n => n.diagnosticoId !== null && n.diagnosticoId !== undefined);
        if (conDx?.diagnosticoId && !this.diagnosticoId) {
          this.diagnosticoId = conDx.diagnosticoId;
        }
        if (conDx && !ctx.notaConsultaId) {
          this.pacienteContexto.actualizarAtencion({ notaConsultaId: conDx.id, diagnosticoId: this.diagnosticoId });
          this.paciente = this.pacienteContexto.pacienteActual;
        }
      });
    }
  }

  nombreEspecialidad(id: number | 'TODAS' | null): string {
    if (id === 'TODAS' || id === null) return 'Todas las especialidades';
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  nombreDiagnostico(id: number | null): string {
    if (!id) return '';
    const d = this.diagnosticos.find(x => x.dgn_id === id);
    return d ? `${d.dgn_codigo_cie10} — ${d.dgn_nombre}` : '';
  }

  formatearFicha(reservaId: number | null | undefined): string {
    return reservaId ? `F-${String(reservaId).padStart(5, '0')}` : '—';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  onFechaChange(): void {
    if (/^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion)) {
      this.cargarPacientesAtendidos();
    }
  }

  /** Carga los pacientes admitidos/atendidos en la fecha seleccionada (estado 'atendida'), para todas o una especialidad. */
  cargarPacientesAtendidos(): void {
    if (!this.catalogosCargados) return;
    this.recargarLista$.next();
  }

  private mapearPaciente(
    r: Reserva,
    p: Paciente,
    diagnosticoId: number | null,
    notaConsultaId: number | null,
    recetaEmitida: Prescripcion | null
  ): PacienteAtendido {
    return {
      reserva: r,
      paciente: p,
      numeroFicha: `F-${String(r.rsr_id).padStart(5, '0')}`,
      matricula: p.matricula || 'Sin matrícula',
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      diagnosticoId,
      diagnosticoTexto: diagnosticoId ? (this.nombreDiagnostico(diagnosticoId) || `CIE-10 #${diagnosticoId}`) : 'Sin diagnóstico registrado',
      notaConsultaId,
      recetaEmitida,
      estadoRecetaEtiqueta: recetaEmitida ? 'Emitida' : 'Pendiente',
      estadoRecetaColor: recetaEmitida ? 'success' : 'warning',
    };
  }

  /** Buscador rápido de asegurado por CI, matrícula o nombre desde la bandeja inicial. */
  buscarAsegurados(): void {
    const q = this.terminoBusquedaAsegurado.trim();
    if (!q) {
      this.resultadosAsegurados = [];
      this.busquedaAseguradoRealizada = false;
      return;
    }
    this.buscandoAsegurados = true;
    this.busquedaAseguradoRealizada = false;
    this.padron.buscarPacientes({ q, limit: 10 }).pipe(
      catchError(() => of({ items: [] as Paciente[], total: 0, page: 1, limit: 10 })),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(res => {
      this.resultadosAsegurados = res.items ?? [];
      this.buscandoAsegurados = false;
      this.busquedaAseguradoRealizada = true;
    });
  }

  limpiarBusquedaAsegurados(): void {
    this.terminoBusquedaAsegurado = '';
    this.resultadosAsegurados = [];
    this.busquedaAseguradoRealizada = false;
  }

  /** Selecciona un paciente de la bandeja de hoy y abre el formulario de prescripción vinculado a su consulta. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    if (item.diagnosticoId || item.notaConsultaId) {
      this.pacienteContexto.actualizarAtencion({
        diagnosticoId: item.diagnosticoId,
        notaConsultaId: item.notaConsultaId,
      });
    }
    this.paciente = this.pacienteContexto.pacienteActual;
    this.pacienteContextoClave = `${item.paciente.id}:${item.reserva.rsr_id}:${item.reserva.rsr_especialidad_id ?? ''}`;
    this.nueva();
    if (item.diagnosticoId) {
      this.diagnosticoId = item.diagnosticoId;
    }
    this.vista = 'formulario';
    if (this.paciente) {
      this.cargarContextoClinicoPaciente(this.paciente);
    }
  }

  /** Abre prescripción e historial de recetas para un asegurado encontrado en el buscador rápido. */
  seleccionarAseguradoRapido(p: Paciente): void {
    this.pacienteContexto.establecerDesdePaciente(p, null, null);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.pacienteContextoClave = `${p.id}::`;
    this.nueva();
    this.vista = 'formulario';
    if (this.paciente) {
      this.cargarContextoClinicoPaciente(this.paciente);
    }
  }

  /** Vuelve a la bandeja de admitidos. */
  volverAlListado(): void {
    this.nueva();
    this.pacienteContexto.limpiar();
    this.paciente = null;
    this.pacienteContextoClave = null;
    this.alergiasPaciente = [];
    this.historialRecetas = [];
    this.vista = 'listado';
    if (this.catalogosCargados) {
      this.cargarPacientesAtendidos();
    }
  }

  private hoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  // ── Búsqueda rápida CIE-10 y Medicamentos (Vademécum) ─────────────────────────────────────────────

  get diagnosticosFiltrados(): Diagnostico[] {
    const term = this.busquedaCie10.trim().toLowerCase();
    if (!term) return this.diagnosticos;
    const filtrados = this.diagnosticos.filter(d =>
      d.dgn_codigo_cie10.toLowerCase().includes(term) ||
      d.dgn_nombre.toLowerCase().includes(term)
    );
    if (this.diagnosticoId !== null && !filtrados.some(d => d.dgn_id === this.diagnosticoId)) {
      const actual = this.diagnosticos.find(d => d.dgn_id === this.diagnosticoId);
      if (actual) return [actual, ...filtrados];
    }
    return filtrados;
  }

  get sugerenciasCie10(): Diagnostico[] {
    if (!this.busquedaCie10.trim()) return [];
    return this.diagnosticosFiltrados.slice(0, 8);
  }

  seleccionarDiagnosticoRapido(d: Diagnostico): void {
    this.diagnosticoId = d.dgn_id;
    this.busquedaCie10 = '';
  }

  get medicamentosFiltrados(): Medicamento[] {
    const term = this.busquedaMedicamento.trim().toLowerCase();
    if (!term) return this.medicamentos;
    const filtrados = this.medicamentos.filter(m =>
      m.mdm_nombre_comercial.toLowerCase().includes(term) ||
      m.mdm_principio_activo.toLowerCase().includes(term) ||
      m.mdm_concentracion.toLowerCase().includes(term) ||
      m.mdm_codigo.toLowerCase().includes(term) ||
      m.mdm_grupo_terapeutico.toLowerCase().includes(term)
    );
    if (this.nuevoItem.medicamentoId && this.nuevoItem.medicamentoId !== OTROS) {
      const actual = this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId);
      if (actual && !filtrados.some(m => m.mdm_id === actual.mdm_id)) {
        return [actual, ...filtrados];
      }
    }
    return filtrados;
  }

  get sugerenciasMedicamentos(): Medicamento[] {
    if (!this.busquedaMedicamento.trim()) return [];
    return this.medicamentosFiltrados.slice(0, 8);
  }

  seleccionarMedicamentoRapido(med: Medicamento): void {
    this.esOtros = false;
    this.nuevoItem.medicamentoId = med.mdm_id;
    this.nuevoItem.nombreLibre = '';
    this.nuevoItem.via = med.mdm_via_administracion || this.nuevoItem.via || 'Oral';
    this.busquedaMedicamento = '';
  }

  onMedicamentoChange(): void {
    this.esOtros = this.nuevoItem.medicamentoId === OTROS;
    if (this.esOtros) {
      this.nuevoItem.via = this.nuevoItem.via || 'Oral';
      return;
    }
    const med = this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId);
    if (med) {
      this.nuevoItem.via = med.mdm_via_administracion || 'Oral';
    }
  }

  get alergiaCoincidente(): AlergiaActiva | null {
    if (this.alergiasPaciente.length === 0) return null;
    const med = this.esOtros ? null : this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId);
    const textoMed = [
      med?.mdm_nombre_comercial ?? '',
      med?.mdm_principio_activo ?? '',
      this.nuevoItem.nombreLibre ?? ''
    ].join(' ').toLowerCase().trim();
    if (!textoMed) return null;

    return this.alergiasPaciente.find(a => {
      const sust = (a.sustancia || '').toLowerCase().trim();
      return sust.length >= 3 && textoMed.includes(sust);
    }) ?? null;
  }

  get itemFormularioValido(): boolean {
    const tieneMed = this.esOtros ? Boolean(this.nuevoItem.nombreLibre.trim()) : Boolean(this.nuevoItem.medicamentoId);
    return tieneMed &&
      Boolean(this.nuevoItem.dosis.trim()) &&
      Boolean(this.nuevoItem.via.trim()) &&
      Boolean(this.nuevoItem.frecuencia.trim()) &&
      Boolean(this.nuevoItem.duracion.trim()) &&
      Boolean(this.nuevoItem.cantidadTotal.trim());
  }

  agregarItem(): void {
    const med = this.esOtros ? null : this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId) ?? null;
    const nombreLibre = this.nuevoItem.nombreLibre.trim();
    if (!this.itemFormularioValido || (!med && !nombreLibre)) return;

    const nuevo: ItemReceta = {
      medicamento: med,
      nombreLibre: med ? undefined : nombreLibre,
      dosis: this.nuevoItem.dosis.trim(),
      via: this.nuevoItem.via.trim() || 'Oral',
      frecuencia: this.nuevoItem.frecuencia.trim(),
      duracion: this.nuevoItem.duracion.trim(),
      cantidadTotal: this.nuevoItem.cantidadTotal.trim(),
      indicaciones: this.nuevoItem.indicaciones.trim(),
    };

    if (this.editandoIndex !== null && this.editandoIndex >= 0 && this.editandoIndex < this.items.length) {
      this.items = this.items.map((it, idx) => (idx === this.editandoIndex ? nuevo : it));
      this.editandoIndex = null;
      this.toastService.exito('Ítem de receta actualizado.');
    } else {
      this.items = [...this.items, nuevo];
    }

    this.resetearNuevoItem();
    this.cargarSiguienteDictado();
  }

  editarItem(index: number): void {
    const item = this.items[index];
    if (!item) return;
    this.editandoIndex = index;
    this.esOtros = !item.medicamento;
    this.nuevoItem = {
      medicamentoId: item.medicamento ? item.medicamento.mdm_id : OTROS,
      nombreLibre: item.nombreLibre ?? '',
      dosis: item.dosis,
      via: item.via || 'Oral',
      frecuencia: item.frecuencia,
      duracion: item.duracion,
      cantidadTotal: item.cantidadTotal,
      indicaciones: item.indicaciones,
    };
    this.busquedaMedicamento = '';
  }

  cancelarEdicionItem(): void {
    this.editandoIndex = null;
    this.resetearNuevoItem();
  }

  eliminarItem(index: number): void {
    this.items = this.items.filter((_, idx) => idx !== index);
    if (this.editandoIndex === index) {
      this.cancelarEdicionItem();
    } else if (this.editandoIndex !== null && this.editandoIndex > index) {
      this.editandoIndex--;
    }
  }

  private resetearNuevoItem(): void {
    this.nuevoItem = {
      medicamentoId: null,
      nombreLibre: '',
      dosis: '',
      via: 'Oral',
      frecuencia: '',
      duracion: '',
      cantidadTotal: '',
      indicaciones: '',
    };
    this.esOtros = false;
    this.busquedaMedicamento = '';
  }

  // ── Dictado por voz ───────────────────────────────────────────────────────────────────────────────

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
        if (extraccion.diagnosticoId !== null && extraccion.diagnosticoId !== undefined && !this.diagnosticoId && this.diagnosticos.some(d => d.dgn_id === diagnosticoId)) {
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
              via: med.mdm_via_administracion || 'Oral',
              frecuencia: typeof item.frecuencia === 'string' ? item.frecuencia.trim() : '',
              duracion: typeof item.duracion === 'string' ? item.duracion.trim() : '',
              cantidadTotal: '',
              indicaciones: ''
            });
          }
        });
        this.cargarSiguienteDictado();
        this.modoVoz = 'inactivo';
        if (reconocidos) this.toastService.exito(`${reconocidos} medicamento(s) reconocido(s). Complete cantidad total e indicaciones antes de agregar.`);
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
    this.nuevoItem = {
      medicamentoId: item.medicamento?.mdm_id ?? null,
      nombreLibre: '',
      dosis: item.dosis,
      via: item.via || 'Oral',
      frecuencia: item.frecuencia,
      duracion: item.duracion,
      cantidadTotal: item.cantidadTotal,
      indicaciones: item.indicaciones,
    };
  }

  nombreItem(item: ItemReceta): string {
    return item.medicamento?.mdm_nombre_comercial ?? item.nombreLibre ?? '';
  }

  // ── Guardado y Receta en PDF ──────────────────────────────────────────────────────────────────────

  emitir(): void {
    if (this.guardando || this.items.length === 0) return;
    const paciente = this.paciente ?? this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();

    this.guardando = true;
    this.prescripcionService.emitirPrescripcion({
      prs_paciente_id: paciente?.id ?? null,
      prs_reserva_id: paciente?.reservaId ?? null,
      prs_nota_consulta_id: paciente?.notaConsultaId ?? null,
      prs_paciente_nombre: paciente?.nombreCompleto ?? 'Paciente sin identificar',
      prs_medico_nombre: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      prs_diagnostico_id: this.diagnosticoId,
      prs_fecha: this.hoy(),
      prs_items: this.items.map(item => ({
        itp_medicamento_id: item.medicamento?.mdm_id ?? null,
        itp_medicamento_nombre: this.nombreItem(item),
        itp_dosis: item.dosis,
        itp_frecuencia: item.frecuencia,
        itp_duracion: item.duracion,
        itp_via: item.via || 'Oral',
        itp_cantidad_total: item.cantidadTotal || null,
        itp_indicaciones: item.indicaciones || null,
      }))
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: nueva => {
        this.guardando = false;
        this.codigoEmitido = nueva.prs_codigo;
        this.ultimaRecetaEmitida = nueva;
        this.emitida = true;
        this.historialRecetas = [nueva, ...this.historialRecetas.filter(r => r.prs_id !== nueva.prs_id)];
        this.toastService.exito(`Prescripción ${nueva.prs_codigo} emitida y vinculada a la atención.`);
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo emitir la prescripción médica.');
      }
    });
  }

  private armarDatosPdf(receta?: Prescripcion | null) {
    const paciente = this.paciente ?? this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();
    const dxId = receta ? receta.prs_diagnostico_id : this.diagnosticoId;
    const diagnostico = this.diagnosticos.find(d => d.dgn_id === dxId);

    const items = receta
      ? receta.prs_items.map(it => ({
          nombre: it.itp_medicamento_nombre,
          dosis: it.itp_dosis,
          via: it.itp_via,
          frecuencia: it.itp_frecuencia,
          duracion: it.itp_duracion,
          cantidadTotal: it.itp_cantidad_total,
          indicaciones: it.itp_indicaciones,
        }))
      : this.items.map(item => ({
          nombre: this.nombreItem(item),
          dosis: item.dosis,
          via: item.via,
          frecuencia: item.frecuencia,
          duracion: item.duracion,
          cantidadTotal: item.cantidadTotal,
          indicaciones: item.indicaciones,
        }));

    return {
      codigo: receta?.prs_codigo || this.codigoEmitido || 'BORRADOR',
      paciente: receta?.prs_paciente_nombre || paciente?.nombreCompleto || 'Paciente sin identificar',
      ci: paciente?.ci,
      matricula: paciente?.matricula,
      especialidad: paciente?.especialidadId ? this.nombreEspecialidad(paciente.especialidadId) : undefined,
      medico: receta?.prs_medico_nombre || (usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico'),
      fecha: receta?.prs_fecha || this.hoy(),
      diagnostico: diagnostico ? `${diagnostico.dgn_codigo_cie10} — ${diagnostico.dgn_nombre}` : undefined,
      alergias: this.alergiasPaciente.map(a => `${a.sustancia} (${a.gravedad})`),
      items,
    };
  }

  verPdfReceta(receta?: Prescripcion | null): void {
    const datos = this.armarDatosPdf(receta);
    const blob = this.pdfService.generarBlob(datos);
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = crearVisorPdf(
      this.sanitizer,
      blob,
      `Receta Médica — ${datos.codigo}`,
      `receta-${datos.codigo}.pdf`
    );
  }

  imprimir(receta?: Prescripcion | null): void {
    this.pdfService.generar(this.armarDatosPdf(receta));
  }

  cerrarVisorPdf(): void {
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = null;
  }

  descargarPdfActual(): void {
    descargarVisorPdf(this.visorPdf);
  }

  abrirPdfNuevaPestana(): void {
    abrirVisorEnPestana(this.visorPdf);
  }

  nueva(): void {
    this.diagnosticoId = this.paciente?.diagnosticoId ?? null;
    this.busquedaCie10 = '';
    this.items = [];
    this.dictadosPendientes = [];
    this.editandoIndex = null;
    this.resetearNuevoItem();
    this.emitida = false;
    this.guardando = false;
    this.codigoEmitido = '';
    this.ultimaRecetaEmitida = null;
  }

  /** Vuelve a Consulta Médica conservando al asegurado y la atención en curso. */
  volverAConsulta(): void {
    this.router.navigate(['/consulta-externa/consulta']);
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate(['/consulta-externa/dashboard']);
  }
}
