import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';
import { EnfermeriaService, PacienteEnfermeria } from './enfermeria.service';
import { DeepseekService } from '../../core/services/deepseek.service';
import { VozService } from '../../core/services/voz.service';
import { ToastService } from '../../shared/services/toast.service';

interface SeccionEnfermeria { id: string; titulo: string; recurso: string; }

@Component({ standalone: false, selector: 'app-enfermeria', templateUrl: './enfermeria.page.html', styleUrls: ['./enfermeria.page.scss'] })
export class EnfermeriaPage implements OnInit, OnDestroy {
  seccion = 'notas';
  pacienteId: number | null = null;
  pacientes: PacienteEnfermeria[] = [];
  pacienteSeleccionado: PacienteEnfermeria | null = null;
  mostrarResultadosPaciente = false;
  textoPaciente = '';
  textoMedicamento = '';
  textoTabla = '';
  readonly pacientesPorPagina = 50;
  paginaActual = 1;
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
  modoDictadoSignos: 'inactivo' | 'escuchando' | 'procesando' = 'inactivo';
  camposFaltantesDictado: string[] = [];
  transcripcionSignos = '';
  formularioAbierto = false;
  form: any = { verificacion: {} };
  private pacienteBusquedaId = 0;
  private dictadoSubscription?: Subscription;
  private interpretacionSubscription?: Subscription;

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

  constructor(
    private api: EnfermeriaService,
    private route: ActivatedRoute,
    private deepseek: DeepseekService,
    private voz: VozService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    // Cada opción del menú tiene su propia ruta de sección y vista contextual.
    this.route.data.subscribe(data => {
      this.cancelarDictadoSignos();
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
  }

  ngOnDestroy(): void {
    this.cancelarDictadoSignos();
  }

  alternarDictadoSignos(): void {
    if (this.modoDictadoSignos === 'escuchando') {
      this.modoDictadoSignos = 'procesando';
      this.voz.detener();
      return;
    }
    if (this.modoDictadoSignos === 'procesando') return;
    if (!this.voz.disponible) {
      this.toast.error('Micrófono no disponible en este navegador.');
      return;
    }

    this.camposFaltantesDictado = [];
    this.transcripcionSignos = '';
    this.modoDictadoSignos = 'escuchando';
    this.dictadoSubscription = this.voz.iniciarEscucha('es-ES').subscribe({
      next: texto => {
        this.transcripcionSignos = texto;
        this.modoDictadoSignos = 'procesando';
        this.interpretacionSubscription = this.deepseek.extraerSignosVitales(texto, this.form).subscribe({
          next: extraido => {
            const parche: Record<string, number | string> = {};
            (['peso', 'talla', 'temperatura', 'saturacion', 'frecuenciaCardiaca', 'frecuenciaRespiratoria'] as const)
              .forEach(campo => {
                const valor = extraido[campo];
                if (valor && (this.form[campo] === '' || this.form[campo] == null)) {
                  const numero = Number.parseFloat(String(valor).replace(',', '.'));
                  if (Number.isFinite(numero)) parche[campo] = numero;
                }
              });
            if (extraido.presionArterial && (this.form.presionArterial === '' || this.form.presionArterial == null)) {
              parche['presionArterial'] = extraido.presionArterial;
            }

            Object.assign(this.form, parche);
            this.camposFaltantesDictado = extraido.camposFaltantes ?? [];
            this.modoDictadoSignos = 'inactivo';
            const cantidad = Object.keys(parche).length;
            if (cantidad) this.toast.exito(`${cantidad} dato(s) cargado(s) por dictado. Revisa los valores antes de guardar.`);
            else this.toast.advertencia('No se reconocieron valores nuevos. Revisa el dictado e inténtalo otra vez.');
          },
          error: (err: Error) => {
            this.modoDictadoSignos = 'inactivo';
            this.toast.error(err.message || 'No se pudo interpretar el dictado.');
          }
        });
      },
      error: (err: unknown) => {
        this.modoDictadoSignos = 'inactivo';
        const mensaje = typeof err === 'string' ? err : 'No se pudo transcribir el audio.';
        this.toast.error(mensaje);
      }
    });
  }

  private cancelarDictadoSignos(): void {
    this.dictadoSubscription?.unsubscribe();
    this.dictadoSubscription = undefined;
    this.interpretacionSubscription?.unsubscribe();
    this.interpretacionSubscription = undefined;
    this.modoDictadoSignos = 'inactivo';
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
    }, error: () => {
      if (requestId !== this.pacienteBusquedaId) return;
      this.pacientes = [];
      this.mostrarResultadosPaciente = false;
      this.toast.error('No se pudo consultar el padrón de pacientes');
    } });
  }
  seleccionarPaciente(p: PacienteEnfermeria): void {
    this.pacienteBusquedaId++;
    this.pacienteId = p.id;
    this.pacienteSeleccionado = p;
    this.textoPaciente = '';
    this.pacientes = [];
    this.mostrarResultadosPaciente = false;
    this.cambiarPaciente();
    if (this.seccion === 'signos-vitales') this.formularioAbierto = true;
  }
  registrarSignosDesdeFila(row: any): void {
    const id = Number(row?.pacienteId ?? row?.personaId ?? row?.persona?.id);
    if (Number.isInteger(id) && id > 0) {
      this.abrirFormularioSignos(row, id);
      return;
    }
    const documento = String(row?.numeroDocumento || row?.ci || '').trim();
    if (!documento) {
      this.toast.advertencia('No se encontró el documento del paciente para vincular este registro de UTI.');
      return;
    }
    this.api.pacientes(documento).subscribe({
      next: pacientes => {
        const normalizarCi = (value: unknown) => String(value || '').replace(/[^0-9a-z]/gi, '').toUpperCase();
        const paciente = pacientes.find(p => normalizarCi(p.numeroDocumento) === normalizarCi(documento));
        if (!paciente) { this.toast.error('No se encontró al paciente en el padrón con ese documento.'); return; }
        this.abrirFormularioSignos(row, paciente.id, paciente);
      },
      error: () => this.toast.error('No se pudo buscar al paciente en el padrón.')
    });
  }
  private abrirFormularioSignos(row: any, id: number, paciente?: PacienteEnfermeria): void {
    this.paginaActual = 1;
    this.pacienteId = id;
    this.pacienteSeleccionado = paciente || this.pacientes.find(p => p.id === id) || {
      id,
      nombreCompleto: this.nombrePersona(row) || row.paciente || 'Paciente',
      numeroDocumento: row.persona?.numeroDocumento || row.numeroDocumento || row.ci || null
    };
    this.form = { verificacion: {} };
    this.formularioAbierto = true;
    this.cargar();
  }
  limpiarPaciente(): void {
    this.pacienteBusquedaId++;
    this.pacienteId = null;
    this.pacienteSeleccionado = null;
    this.textoPaciente = '';
    this.pacientes = [];
    this.mostrarResultadosPaciente = false;
    this.cambiarPaciente();
  }
  buscarMedicamento(event: any): void { this.textoMedicamento = String(event?.detail?.value || '').trim(); }
  buscarEnTabla(event: any): void { this.textoTabla = String(event?.detail?.value || '').trim(); this.paginaActual = 1; }
  cambiarPagina(direccion: number): void { this.paginaActual = Math.min(this.totalPaginas, Math.max(1, this.paginaActual + direccion)); }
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
      .subscribe({ next: x => { this.registros = x; this.cargando = false; if (this.paginaActual > this.totalPaginas) this.paginaActual = this.totalPaginas; }, error: () => this.errorCarga() });
    if (this.seccion === 'turnos') this.cargarUsuarios();
  }

  guardar(): void {
    if (this.enviando) return;
    if (this.requierePaciente && !this.pacienteId) { this.toast.advertencia('Selecciona un paciente antes de guardar'); return; }
    const payload: any = { ...this.form, ...(this.pacienteId ? { personaId: this.pacienteId } : {}) };
    const recurso = this.secciones[this.seccion].recurso;
    if (this.seccion === 'cuidados') { payload.resultadosNoc = this.listado(payload.resultadosNoc); payload.intervencionesNic = this.listado(payload.intervencionesNic); }
    if (this.seccion === 'valoraciones') payload.respuestas = { observacion: payload.observacion || '' };
    if (this.seccion === 'signos-vitales') {
      const error = this.validarSignosVitales(payload);
      if (error) { this.toast.advertencia(error); return; }
    }
    if (this.seccion === 'medicacion' && !payload.itemPrescripcionId) { this.toast.error('Selecciona un medicamento prescrito'); return; }
    if (this.seccion === 'medicacion' && ['paciente', 'medicamento', 'dosis', 'via', 'hora'].some(k => payload.verificacion?.[k] !== true)) { this.toast.error('Confirma los cinco correctos antes de programar'); return; }
    this.enviando = true;
    this.api.crear<any>(recurso, payload).subscribe({
      next: (creado: any) => { if (this.seccion === 'signos-vitales' && creado?.alertas?.length) this.toast.advertencia(`Signos vitales guardados con alerta: ${creado.alertas.join(' · ')}`); else this.toast.exito(this.seccion === 'signos-vitales' ? 'Signos vitales registrados' : 'Registro guardado'); this.form = { verificacion: {} }; this.formularioAbierto = false; this.usuarioSeleccionado = null; this.textoUsuario = ''; this.usuariosFiltrados = []; this.coincidenciasUsuario = 0; this.selectorPersonalAbierto = false; this.enviando = false; this.cargar(); },
      error: e => { this.enviando = false; this.toast.error(e?.error?.error?.message || 'No se pudo guardar el registro'); }
    });
  }

  private validarSignosVitales(p: any): string | null {
    const num = (v: unknown) => (v === '' || v == null ? null : Number(String(v).replace(',', '.')));
    const campos: [string, string, number, number][] = [
      ['temperatura', 'Temperatura', 25, 45], ['frecuenciaCardiaca', 'Frecuencia cardiaca', 20, 300],
      ['frecuenciaRespiratoria', 'Frecuencia respiratoria', 4, 80], ['saturacion', 'Saturación', 0, 100],
      ['peso', 'Peso', 0.2, 500], ['talla', 'Talla', 20, 260]
    ];
    const pa = String(p.presionArterial ?? '').trim();
    if (pa && !/^\d{2,3}\/\d{2,3}$/.test(pa)) return 'La presión arterial debe escribirse así: 120/80';
    let hayDato = !!pa;
    for (const [campo, etiqueta, min, max] of campos) {
      const v = num(p[campo]);
      if (v === null) continue;
      hayDato = true;
      if (!Number.isFinite(v) || v < min || v > max) return `${etiqueta}: el valor debe estar entre ${min} y ${max}`;
    }
    return hayDato ? null : 'Escribe al menos un signo vital para registrar';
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
      this.nombrePersona(row), row.persona?.numeroDocumento, row.numeroDocumento, row.ci, row.paciente, row.origen,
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
  get totalPaginas(): number { return Math.max(1, Math.ceil(this.registrosFiltrados.length / this.pacientesPorPagina)); }
  get finPagina(): number { return Math.min(this.paginaActual * this.pacientesPorPagina, this.registrosFiltrados.length); }
  get registrosPagina(): any[] {
    const inicio = (this.paginaActual - 1) * this.pacientesPorPagina;
    return this.registrosFiltrados.slice(inicio, inicio + this.pacientesPorPagina);
  }
  seleccionarMedicamento(item: any): void { this.form.itemPrescripcionId = item.id; }
  private normalizar(value: unknown): string { return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  nombrePersona(row: any): string { if (row.persona) return [row.persona.nombres, row.persona.primerApellido, row.persona.segundoApellido].filter(Boolean).join(' '); return row.paciente || ''; }
  listado(v: string): string[] { return String(v || '').split(/[,\n]/).map(x => x.trim()).filter(Boolean); }
  private cargarUsuarios(): void { this.api.usuarios().subscribe({ next: u => { this.usuarios = u.filter(x => x.srs_estado === 'activo'); if (this.textoUsuario) this.buscarUsuario({ detail: { value: this.textoUsuario } }); }, error: () => { this.usuarios = []; this.usuariosFiltrados = []; } }); }
  private errorCarga(): void { this.cargando = false; this.toast.error(`No se pudieron cargar ${this.titulo.toLowerCase()}`); }
}
