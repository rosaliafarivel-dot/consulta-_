import { Component, HostListener, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { EnfermeriaService, PacienteEnfermeria } from './enfermeria.service';
import { ToastService } from '../../shared/services/toast.service';

interface SeccionEnfermeria { id: string; titulo: string; recurso: string; }

@Component({ standalone: false, selector: 'app-enfermeria', templateUrl: './enfermeria.page.html', styleUrls: ['./enfermeria.page.scss'] })
export class EnfermeriaPage implements OnInit {
  seccion = 'notas';
  pacienteId: number | null = null;
  pacientes: PacienteEnfermeria[] = [];
  pacienteSeleccionado: PacienteEnfermeria | null = null;
  mostrarResultadosPaciente = false;
  textoPaciente = '';
  textoMedicamento = '';
  textoTabla = '';
  registros: any[] = [];
  prescripciones: any[] = [];
  usuarios: any[] = [];
  usuariosFiltrados: any[] = [];
  coincidenciasUsuario = 0;
  usuarioSeleccionado: any = null;
  selectorPersonalAbierto = false;
  textoUsuario = '';
  cargando = false;
  enviando = false;
  formularioAbierto = false;
  form: any = { verificacion: {} };
  private pacienteBusquedaId = 0;

  private readonly secciones: Record<string, SeccionEnfermeria> = {
    notas: { id: 'notas', titulo: 'Notas de enfermería', recurso: 'notas' },
    cuidados: { id: 'cuidados', titulo: 'Planes de cuidados', recurso: 'planes' },
    'signos-vitales': { id: 'signos-vitales', titulo: 'Signos vitales', recurso: 'signos-vitales' },
    balance: { id: 'balance', titulo: 'Balance hídrico', recurso: 'balances' },
    valoraciones: { id: 'valoraciones', titulo: 'Valoraciones', recurso: 'valoraciones' },
    medicacion: { id: 'medicacion', titulo: 'Administración de medicamentos', recurso: 'administraciones' },
    alertas: { id: 'alertas', titulo: 'Alertas clínicas', recurso: 'alertas' },
    turnos: { id: 'turnos', titulo: 'Turnos', recurso: 'turnos' }
  };

  get titulo(): string { return this.secciones[this.seccion]?.titulo || 'Enfermería'; }
  get permiteCrear(): boolean { return this.seccion !== 'alertas'; }
  get requierePaciente(): boolean { return this.seccion !== 'turnos'; }
  get puedeMostrarFormulario(): boolean { return this.permiteCrear && (!this.requierePaciente || this.pacienteId !== null); }

  constructor(private api: EnfermeriaService, private route: ActivatedRoute, private toast: ToastService) {}

  ngOnInit(): void {
    // Cada opción del menú tiene su propia ruta de sección y vista contextual.
    this.route.data.subscribe(data => {
      this.seccion = data['seccion'] || 'notas';
      this.formularioAbierto = false;
      this.form = { verificacion: {} };
      this.textoTabla = '';
      this.usuarioSeleccionado = null;
      this.textoUsuario = '';
      this.usuariosFiltrados = [];
      this.selectorPersonalAbierto = false;
      this.cargar();
    });
    this.api.pacientes().subscribe({ next: p => this.pacientes = p, error: () => this.toast.error('No se pudo cargar el padrón de pacientes') });
  }

  cambiarPaciente(): void { this.form = { verificacion: {} }; this.formularioAbierto = false; this.textoMedicamento = ''; this.cargar(); }
  alternarFormulario(): void {
    this.formularioAbierto = !this.formularioAbierto;
    if (!this.formularioAbierto) {
      this.form = { verificacion: {} };
      this.usuarioSeleccionado = null;
      this.textoUsuario = '';
      this.usuariosFiltrados = [];
      this.selectorPersonalAbierto = false;
    }
  }
  buscarPaciente(event: any): void {
    const query = String(event?.detail?.value || '').trim();
    this.textoPaciente = query;
    const requestId = ++this.pacienteBusquedaId;
    if (!query) { this.pacientes = []; this.mostrarResultadosPaciente = false; return; }
    this.api.pacientes(query).subscribe({ next: rows => {
      if (requestId !== this.pacienteBusquedaId) return;
      this.pacientes = rows;
      this.mostrarResultadosPaciente = true;
    }, error: () => { if (requestId === this.pacienteBusquedaId) { this.pacientes = []; this.mostrarResultadosPaciente = true; } } });
  }
  seleccionarPaciente(p: PacienteEnfermeria): void {
    this.pacienteId = p.id;
    this.pacienteSeleccionado = p;
    this.textoPaciente = '';
    this.pacientes = [];
    this.mostrarResultadosPaciente = false;
    this.cambiarPaciente();
  }
  limpiarPaciente(): void {
    this.pacienteId = null;
    this.pacienteSeleccionado = null;
    this.textoPaciente = '';
    this.pacientes = [];
    this.mostrarResultadosPaciente = false;
    this.cambiarPaciente();
  }
  buscarMedicamento(event: any): void { this.textoMedicamento = String(event?.detail?.value || '').trim(); }
  buscarEnTabla(event: any): void { this.textoTabla = String(event?.detail?.value || '').trim(); }
  buscarUsuario(event: any): void {
    this.textoUsuario = String(event?.detail?.value || '').trim();
    const query = this.normalizar(this.textoUsuario);
    const coincidencias = query ? this.usuarios.filter(user =>
      this.normalizar([user.srs_nombre, user.srs_apellido, user.srs_usuario, user.srs_email].join(' ')).includes(query)
    ) : [];
    this.coincidenciasUsuario = coincidencias.length;
    this.usuariosFiltrados = coincidencias.slice(0, 50);
  }
  seleccionarUsuario(user: any): void {
    this.form.usuarioId = user.srs_id;
    this.usuarioSeleccionado = user;
    this.textoUsuario = '';
    this.usuariosFiltrados = [];
    this.coincidenciasUsuario = 0;
    this.selectorPersonalAbierto = false;
  }
  alternarSelectorPersonal(event: MouseEvent): void {
    event.stopPropagation();
    this.selectorPersonalAbierto = !this.selectorPersonalAbierto;
    if (this.selectorPersonalAbierto) this.textoUsuario = '';
  }
  @HostListener('document:click', ['$event'])
  cerrarSelectorPersonalAlHacerClickFuera(event: MouseEvent): void {
    const target = event.target as HTMLElement | null;
    if (!target?.closest('.staff-select')) this.selectorPersonalAbierto = false;
  }
  cargar(): void {
    const cfg = this.secciones[this.seccion];
    if (!cfg) return;
    this.cargando = true;
    this.registros = [];
    if (this.seccion === 'medicacion') {
      this.api.prescripciones(this.pacienteId || undefined).subscribe({
        next: p => {
          this.prescripciones = p;
          this.api.listar<any>('administraciones', this.pacienteId || undefined).subscribe({ next: x => { this.registros = x; this.cargando = false; }, error: () => this.errorCarga() });
        }, error: () => this.errorCarga()
      });
      return;
    }
    this.api.listar<any>(cfg.recurso, this.requierePaciente ? (this.pacienteId || undefined) : undefined)
      .subscribe({ next: x => { this.registros = x; this.cargando = false; }, error: () => this.errorCarga() });
    if (this.seccion === 'turnos') this.cargarUsuarios();
  }

  guardar(): void {
    if (this.enviando) return;
    if (this.requierePaciente && !this.pacienteId) { this.toast.advertencia('Selecciona un paciente antes de guardar'); return; }
    const payload: any = { ...this.form, ...(this.pacienteId ? { personaId: this.pacienteId } : {}) };
    const recurso = this.secciones[this.seccion].recurso;
    if (this.seccion === 'cuidados') { payload.resultadosNoc = this.listado(payload.resultadosNoc); payload.intervencionesNic = this.listado(payload.intervencionesNic); }
    if (this.seccion === 'valoraciones') payload.respuestas = { observacion: payload.observacion || '' };
    if (this.seccion === 'medicacion' && !payload.itemPrescripcionId) { this.toast.error('Selecciona un medicamento prescrito'); return; }
    if (this.seccion === 'medicacion' && ['paciente', 'medicamento', 'dosis', 'via', 'hora'].some(k => payload.verificacion?.[k] !== true)) { this.toast.error('Confirma los cinco correctos antes de programar'); return; }
    this.enviando = true;
    this.api.crear<any>(recurso, payload).subscribe({
      next: () => { this.toast.exito('Registro guardado'); this.form = { verificacion: {} }; this.formularioAbierto = false; this.usuarioSeleccionado = null; this.textoUsuario = ''; this.usuariosFiltrados = []; this.coincidenciasUsuario = 0; this.selectorPersonalAbierto = false; this.enviando = false; this.cargar(); },
      error: e => { this.enviando = false; this.toast.error(e?.error?.error?.message || 'No se pudo guardar el registro'); }
    });
  }

  administrar(item: any, estado: string): void {
    this.api.actualizar<any>('administraciones', item.id, { estado }).subscribe({ next: () => this.cargar(), error: e => this.toast.error(e?.error?.error?.message || 'No se pudo actualizar') });
  }
  itemsReceta(): any[] { return this.prescripciones.reduce((items: any[], p: any) => items.concat((p.items || []).map((i: any) => ({ ...i, codigoReceta: p.codigo }))), []); }
  get itemsRecetaFiltrados(): any[] {
    const query = this.normalizar(this.textoMedicamento);
    return this.itemsReceta().filter(item => !query || this.normalizar([item.codigoReceta, item.medicamentoNombre, item.dosis, item.via, item.frecuencia].join(' ')).includes(query));
  }
  get registrosFiltrados(): any[] {
    let rows = this.pacienteId
      ? this.registros.filter(row => row.persona?.id === this.pacienteId || row.pacienteId === this.pacienteId || row.personaId === this.pacienteId)
      : this.registros;
    const query = this.normalizar(this.textoTabla);
    if (!query) return rows;
    return rows.filter(row => this.normalizar([
      this.nombrePersona(row), row.persona?.numeroDocumento, row.paciente, row.origen,
      row.tipo, row.turno, row.contenido, row.diagnostico, row.factores, row.evaluacion,
      row.estado, row.escala, row.puntaje, row.nivel, row.observacion, row.area,
      row.presionArterial, row.frecuenciaCardiaca, row.frecuenciaRespiratoria,
      row.temperatura, row.saturacion, row.peso, row.talla, row.volumenMl, row.via,
      row.fecha, row.creadoEn, row.actualizadoEn, row.registradoEn, row.programadaPara,
      row.alertas?.join(' '), row.itemPrescripcion?.prescripcion?.codigo,
      row.itemPrescripcion?.medicamentoNombre, row.itemPrescripcion?.dosis,
      row.itemPrescripcion?.via, row.usuario?.nombre, row.usuario?.apellido,
      row.usuario?.usuario
    ].filter(value => value !== null && value !== undefined).join(' ')).includes(query));
  }
  seleccionarMedicamento(item: any): void { this.form.itemPrescripcionId = item.id; }
  private normalizar(value: unknown): string { return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  nombrePersona(row: any): string { if (row.persona) return [row.persona.nombres, row.persona.primerApellido, row.persona.segundoApellido].filter(Boolean).join(' '); return row.paciente || ''; }
  listado(v: string): string[] { return String(v || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean); }
  private cargarUsuarios(): void { this.api.usuarios().subscribe({ next: u => { this.usuarios = u.filter(x => x.srs_estado === 'activo'); if (this.textoUsuario) this.buscarUsuario({ detail: { value: this.textoUsuario } }); }, error: () => { this.usuarios = []; this.usuariosFiltrados = []; } }); }
  private errorCarga(): void { this.cargando = false; this.toast.error(`No se pudieron cargar ${this.titulo.toLowerCase()}`); }
}
