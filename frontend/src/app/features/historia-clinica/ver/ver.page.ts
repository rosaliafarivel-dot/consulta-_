import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  HistoriaClinicaService, ResumenHistoria, ConsultaHistoria,
  AlergiaPaciente, AntecedentePaciente, CategoriaAntecedente, GravedadAlergia,
  NuevaAlergia, NuevoAntecedente, TipoAlergia,
  ExpedientePaciente, LineaTiempo, TipoEvento
} from '../../../core/services/historia-clinica.service';

@Component({ standalone: false, selector: 'app-ver-hc', templateUrl: './ver.page.html', styleUrls: ['./ver.page.scss'] })
export class VerHcPage implements OnInit {
  historia: ResumenHistoria | null = null;
  cargando = true;
  seccionActiva = 'datos';
  /** true cuando el id de la URL falta o es inválido: no se carga ningún dato en ese caso. */
  errorIdInvalido = false;
  /** El servidor respondió 403: no hay una autorización vigente del paciente para este usuario. */
  sinAutorizacion = false;
  private personaId = 0;

  // ── Alergias y antecedentes ──
  readonly tiposAlergia: { valor: TipoAlergia; label: string }[] = [
    { valor: 'medicamento', label: 'Medicamento' },
    { valor: 'alimento', label: 'Alimento' },
    { valor: 'ambiental', label: 'Ambiental' },
    { valor: 'otro', label: 'Otro' }
  ];
  readonly gravedades: { valor: GravedadAlergia; label: string }[] = [
    { valor: 'leve', label: 'Leve' },
    { valor: 'moderada', label: 'Moderada' },
    { valor: 'grave', label: 'Grave' }
  ];
  readonly categoriasAntecedente: { valor: CategoriaAntecedente; label: string }[] = [
    { valor: 'cronico', label: 'Enfermedades crónicas' },
    { valor: 'personal', label: 'Antecedentes personales' },
    { valor: 'quirurgico', label: 'Antecedentes quirúrgicos' },
    { valor: 'familiar', label: 'Antecedentes familiares' },
    { valor: 'medicacion_habitual', label: 'Medicación habitual' },
    { valor: 'habito', label: 'Hábitos' }
  ];
  nuevaAlergia: NuevaAlergia = this.alergiaVacia();
  nuevoAntecedente: NuevoAntecedente = this.antecedenteVacio();
  errorAlergia = '';
  errorAntecedente = '';
  guardando = false;

  readonly secciones = [
    { id: 'datos', label: 'Datos', icon: 'person-outline' },
    { id: 'alertas', label: 'Alergias y antecedentes', icon: 'alert-circle-outline' },
    { id: 'linea', label: 'Línea de tiempo', icon: 'time-outline' },
    { id: 'consultas', label: 'Consultas', icon: 'medical-outline' },
    { id: 'internaciones', label: 'Internaciones', icon: 'bed-outline' },
    { id: 'prescripciones', label: 'Prescripciones', icon: 'document-text-outline' },
    { id: 'resultados', label: 'Lab/Imagen', icon: 'flask-outline' },
    { id: 'odontologia', label: 'Odontología', icon: 'happy-outline' },
    { id: 'vacunas', label: 'Vacunación', icon: 'shield-checkmark-outline' },
    { id: 'social', label: 'Trabajo Social', icon: 'people-circle-outline' },
    { id: 'especialidades', label: 'Especialidades', icon: 'clipboard-outline' },
    { id: 'cirugias', label: 'Cirugías', icon: 'cut-outline' },
    { id: 'interconsultas', label: 'Interconsultas', icon: 'swap-horizontal-outline' },
    { id: 'otros', label: 'Transfusiones y notificaciones', icon: 'water-outline' }
  ];

  // ── Línea de tiempo ──
  readonly tiposEvento: { valor: TipoEvento; label: string; icon: string }[] = [
    { valor: 'consulta', label: 'Consultas', icon: 'medical-outline' },
    { valor: 'internacion', label: 'Internaciones', icon: 'bed-outline' },
    { valor: 'prescripcion', label: 'Recetas', icon: 'document-text-outline' },
    { valor: 'laboratorio', label: 'Laboratorio', icon: 'flask-outline' },
    { valor: 'imagen', label: 'Imagenología', icon: 'images-outline' },
    { valor: 'vacuna', label: 'Vacunas', icon: 'shield-checkmark-outline' },
    { valor: 'odontologia', label: 'Odontología', icon: 'happy-outline' },
    { valor: 'trabajo_social', label: 'Trabajo social', icon: 'people-circle-outline' },
    { valor: 'cirugia', label: 'Cirugías', icon: 'cut-outline' },
    { valor: 'interconsulta', label: 'Interconsultas', icon: 'swap-horizontal-outline' },
    { valor: 'transfusion', label: 'Transfusiones', icon: 'water-outline' },
    { valor: 'ficha', label: 'Fichas de especialidad', icon: 'clipboard-outline' },
    { valor: 'notificacion_epi', label: 'Notificaciones epidemiológicas', icon: 'warning-outline' }
  ];
  lineaTiempo: LineaTiempo | null = null;
  lineaCargando = false;
  lineaError = '';
  /** Vacío = todos los tipos. */
  filtroTipo: TipoEvento | '' = '';
  filtroDesde = '';
  filtroHasta = '';

  // ── Expediente (fichas, cirugías, interconsultas, transfusiones) ──
  expediente: ExpedientePaciente | null = null;
  expedienteCargando = false;
  expedienteError = '';

  constructor(private route: ActivatedRoute, private hcService: HistoriaClinicaService) {}

  ngOnInit(): void {
    const idParam = this.route.snapshot.queryParamMap.get('id');
    const id = Number(idParam);

    // Un id ausente o inválido en la URL ya no cae por defecto al asegurado #1 —
    // eso abriría silenciosamente la historia clínica de otro paciente ante un
    // enlace malformado o incompleto. En su lugar se muestra un error explícito
    // y no se carga ningún dato.
    if (!idParam || !Number.isFinite(id) || id <= 0) {
      this.errorIdInvalido = true;
      this.cargando = false;
      return;
    }

    this.personaId = id;
    this.hcService.obtenerResumenHistoria(id).subscribe({
      next: h => { this.historia = h; this.cargando = false; },
      error: err => {
        this.historia = null;
        this.cargando = false;
        // 403 = el servidor exige la autorización del paciente (flujo "Solicitar autorización").
        this.sinAutorizacion = err?.status === 403;
      }
    });
  }

  /** Las pestañas nuevas cargan sus datos recién cuando se abren. */
  alCambiarSeccion(id: string): void {
    this.seccionActiva = id;
    if (id === 'linea' && !this.lineaTiempo && !this.lineaCargando) this.cargarLineaTiempo();
    if (['especialidades', 'cirugias', 'interconsultas', 'otros'].includes(id)
        && !this.expediente && !this.expedienteCargando) this.cargarExpediente();
  }

  cargarLineaTiempo(): void {
    if (this.filtroDesde && this.filtroHasta && this.filtroDesde > this.filtroHasta) {
      this.lineaError = 'La fecha "desde" no puede ser posterior a "hasta".';
      return;
    }
    this.lineaCargando = true;
    this.lineaError = '';
    this.hcService.obtenerLineaTiempo(this.personaId, {
      tipos: this.filtroTipo ? [this.filtroTipo] : undefined,
      desde: this.filtroDesde || undefined,
      hasta: this.filtroHasta || undefined
    }).subscribe({
      next: lt => { this.lineaTiempo = lt; this.lineaCargando = false; },
      error: err => { this.lineaCargando = false; this.falloCarga(err, m => this.lineaError = m); }
    });
  }

  limpiarFiltrosLinea(): void {
    this.filtroTipo = '';
    this.filtroDesde = '';
    this.filtroHasta = '';
    this.cargarLineaTiempo();
  }

  iconoEvento(tipo: TipoEvento): string {
    return this.tiposEvento.find(t => t.valor === tipo)?.icon ?? 'ellipse-outline';
  }

  cargarExpediente(): void {
    this.expedienteCargando = true;
    this.expedienteError = '';
    this.hcService.obtenerExpediente(this.personaId).subscribe({
      next: e => { this.expediente = e; this.expedienteCargando = false; },
      error: err => { this.expedienteCargando = false; this.falloCarga(err, m => this.expedienteError = m); }
    });
  }

  /** Igual que al guardar: si la autorización venció, se vuelve al flujo de solicitud. */
  private falloCarga(err: any, mostrar: (mensaje: string) => void): void {
    if (err?.status === 403) {
      this.historia = null;
      this.sinAutorizacion = true;
      return;
    }
    mostrar(err?.error?.error?.message ?? 'No se pudo cargar la información. Intente nuevamente.');
  }

  personaIdActual(): number {
    return this.personaId;
  }

  // ── Alergias ────────────────────────────────────────────────────────

  alergiasActivas(): AlergiaPaciente[] {
    return (this.historia?.alergias ?? []).filter(a => a.estado === 'activa');
  }

  alergiasInactivas(): AlergiaPaciente[] {
    return (this.historia?.alergias ?? []).filter(a => a.estado === 'inactiva');
  }

  colorGravedad(g: GravedadAlergia): string {
    return g === 'grave' ? 'danger' : g === 'moderada' ? 'warning' : 'medium';
  }

  guardarAlergia(): void {
    if (!this.nuevaAlergia.sustancia.trim() || this.guardando) return;
    this.guardando = true;
    this.errorAlergia = '';
    this.hcService.crearAlergia(this.personaId, this.nuevaAlergia).subscribe({
      next: () => { this.nuevaAlergia = this.alergiaVacia(); this.recargarAlergias(); },
      error: err => this.falloGuardado(err, m => this.errorAlergia = m)
    });
  }

  cambiarEstadoAlergia(a: AlergiaPaciente, estado: 'activa' | 'inactiva'): void {
    if (this.guardando) return;
    this.guardando = true;
    this.errorAlergia = '';
    this.hcService.cambiarEstadoAlergia(a.id, estado).subscribe({
      next: () => this.recargarAlergias(),
      error: err => this.falloGuardado(err, m => this.errorAlergia = m)
    });
  }

  private recargarAlergias(): void {
    this.hcService.listarAlergias(this.personaId).subscribe({
      next: lista => { if (this.historia) this.historia.alergias = lista; this.guardando = false; },
      error: err => this.falloGuardado(err, m => this.errorAlergia = m)
    });
  }

  // ── Antecedentes ────────────────────────────────────────────────────

  antecedentesDe(categoria: CategoriaAntecedente): AntecedentePaciente[] {
    return (this.historia?.antecedentes ?? []).filter(a => a.categoria === categoria);
  }

  guardarAntecedente(): void {
    if (!this.nuevoAntecedente.descripcion.trim() || this.guardando) return;
    if (this.nuevoAntecedente.categoria === 'familiar' && !this.nuevoAntecedente.parentesco?.trim()) {
      this.errorAntecedente = 'Indique el parentesco del antecedente familiar.';
      return;
    }
    this.guardando = true;
    this.errorAntecedente = '';
    const datos: NuevoAntecedente = {
      ...this.nuevoAntecedente,
      anioInicio: this.nuevoAntecedente.anioInicio ? Number(this.nuevoAntecedente.anioInicio) : null
    };
    this.hcService.crearAntecedente(this.personaId, datos).subscribe({
      next: () => {
        this.nuevoAntecedente = this.antecedenteVacio(this.nuevoAntecedente.categoria);
        this.recargarAntecedentes();
      },
      error: err => this.falloGuardado(err, m => this.errorAntecedente = m)
    });
  }

  cambiarEstadoAntecedente(a: AntecedentePaciente, estado: 'activo' | 'resuelto'): void {
    if (this.guardando) return;
    this.guardando = true;
    this.errorAntecedente = '';
    this.hcService.cambiarEstadoAntecedente(a.id, estado).subscribe({
      next: () => this.recargarAntecedentes(),
      error: err => this.falloGuardado(err, m => this.errorAntecedente = m)
    });
  }

  private recargarAntecedentes(): void {
    this.hcService.listarAntecedentes(this.personaId).subscribe({
      next: lista => { if (this.historia) this.historia.antecedentes = lista; this.guardando = false; },
      error: err => this.falloGuardado(err, m => this.errorAntecedente = m)
    });
  }

  // ── Comunes ─────────────────────────────────────────────────────────

  /** Si la autorización venció mientras se editaba, se vuelve al flujo de solicitud. */
  private falloGuardado(err: any, mostrar: (mensaje: string) => void): void {
    this.guardando = false;
    if (err?.status === 403) {
      this.historia = null;
      this.sinAutorizacion = true;
      return;
    }
    mostrar(err?.error?.error?.message ?? 'No se pudo guardar. Intente nuevamente.');
  }

  private alergiaVacia(): NuevaAlergia {
    return { tipo: 'medicamento', sustancia: '', reaccion: '', gravedad: 'leve' };
  }

  private antecedenteVacio(categoria: CategoriaAntecedente = 'cronico'): NuevoAntecedente {
    return { categoria, descripcion: '', parentesco: '', anioInicio: null };
  }

  nombreCompleto(): string {
    return this.historia?.asegurado.nombreCompleto ?? '';
  }

  /**
   * Los signos vitales se toman en una pantalla distinta de la nota SOAP, así que
   * una consulta puede no tener ninguno. Se arman sólo los que hay, para no
   * mostrar una fila de guiones.
   */
  signosVitales(c: ConsultaHistoria): string[] {
    const signos: [string, unknown, string][] = [
      ['PA', c.presionArterial, ''],
      ['FC', c.frecuenciaCardiaca, ' lpm'],
      ['FR', c.frecuenciaRespiratoria, ' rpm'],
      ['T°', c.temperatura, ' °C'],
      ['SatO₂', c.saturacion, '%'],
      ['Peso', c.peso, ' kg'],
      ['Talla', c.talla, ' cm'],
      ['PC', c.perimetroCefalico, ' cm']
    ];
    return signos
      .filter(([, valor]) => valor !== null && valor !== undefined && valor !== '')
      .map(([etiqueta, valor, unidad]) => `${etiqueta} ${valor}${unidad}`);
  }

  /** ¿La nota tiene algo escrito, más allá de los signos vitales? */
  tieneSoap(c: ConsultaHistoria): boolean {
    return !!(c.subjetivo || c.objetivo || c.analisis || c.plan);
  }
}
