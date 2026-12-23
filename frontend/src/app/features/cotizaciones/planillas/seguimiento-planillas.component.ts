import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { alertCircleOutline, checkmarkDoneOutline, chevronDownOutline, documentTextOutline, hourglassOutline, listOutline, optionsOutline, timeOutline } from 'ionicons/icons';
import { GestionPlanillasService } from './gestion-planillas.service';
import { formatoImporte } from './formato-importe';
import { BloqueoPeriodo, ConsultaGestion, DeclaracionGestion, EmpresaGestion, FiltrosGestion, SeleccionGestion } from './gestion-planillas.model';

@Component({ standalone: false, selector: 'app-seguimiento-planillas', templateUrl: './seguimiento-planillas.component.html', styleUrls: ['./seguimiento-planillas.component.scss'] })
export class SeguimientoPlanillasComponent implements OnInit, OnChanges, OnDestroy {
  @Input() historial = false;
  @Input() seleccionDocumental = false;
  @Input() consultaRevision = false;
  @Input() empresa: EmpresaGestion | null = null;
  @Input() contexto: { id: number; nombre: string } | null = null;
  @Input() actualizacion = 0;
  @Output() abrir = new EventEmitter<string>();
  @Output() abrirOperacion = new EventEmitter<string>();
  private readonly api = inject(GestionPlanillasService);
  private readonly destruir = new Subject<void>();
  private readonly busquedas = new Subject<void>();
  private peticion?: Subscription;
  private peticionSeleccion?: Subscription;
  private iniciado = false;
  datos: ConsultaGestion | null = null;
  cargando = false;
  error = '';
  seleccion: SeleccionGestion | null = null;
  empresaSeleccion: { id: number; nombre: string } | null = null;
  seleccionando = false;
  errorSeleccion = '';
  bloqueoSeleccion: BloqueoPeriodo | null = null;
  filtrosAvanzados = false;
  readonly iconos = { filtros: optionsOutline, desplegar: chevronDownOutline, total: listOutline, pendientes: documentTextOutline,
    revision: hourglassOutline, aprobadas: checkmarkDoneOutline, observadas: alertCircleOutline, mora: timeOutline };
  readonly bs = formatoImporte;
  private readonly mensajeEmpresa = 'Solo puede seleccionar planillas pertenecientes a una misma institución. Finalice la revisión actual o limpie la selección para continuar con otra institución';
  filtros = this.filtrosIniciales();
  grupos: { empresa: DeclaracionGestion | null; registros: DeclaracionGestion[] }[] = [];
  instituciones: { id: number; nombre: string }[] = [];
  ngOnInit() {
    this.iniciado = true;
    this.filtros = this.filtrosIniciales();
    this.aplicarContexto();
    this.busquedas.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargar());
    this.cargar();
  }
  ngOnChanges(cambios: SimpleChanges) {
    if (!this.iniciado) return;
    if (cambios['empresa']) { this.limpiar(); return; }
    if (cambios['contexto'] && this.aplicarContexto()) { this.cambiar(); return; }
    this.cargar();
    if (cambios['actualizacion'] && this.empresaSeleccion && this.elegidos.length && !this.seleccionando) {
      this.consultarSeleccion(this.empresaSeleccion, this.idsElegidos);
    }
  }
  ngOnDestroy() { this.peticion?.unsubscribe(); this.peticionSeleccion?.unsubscribe(); this.destruir.next(); this.destruir.complete(); }
  buscar() { this.filtros.pagina = 1; this.peticion?.unsubscribe(); this.busquedas.next(); }
  cambiar() { this.filtros.pagina = 1; this.cargar(); }
  categoria(valor: string, estado = 'PENDIENTE') { this.filtros.categoria = valor; this.filtros.estado = estado; this.cambiar(); }
  cambiarEstado() { this.filtros.categoria = 'todos'; this.cambiar(); }
  get cantidadFiltrosAvanzados() {
    const f = this.filtros;
    return [f.empresaId, /^\d{4}$/.test(f.gestion || ''), f.fechas !== 'todas', f.fechas === 'rango' && f.desde, f.fechas === 'rango' && f.hasta,
      f.categoria === 'dentro' || f.categoria === 'mora'].filter(Boolean).length;
  }
  private filtrosIniciales(): FiltrosGestion {
    return { q: '', categoria: 'todos', fechas: 'todas', desde: '', hasta: '', periodo: '', gestion: '',
      pagina: 1, orden: this.historial ? 'desc' : 'institucion-asc', estado: this.historial ? '' : 'PENDIENTE' };
  }
  limpiar() { this.filtros = this.filtrosIniciales(); this.cargar(); }
  private aplicarContexto() {
    if (!this.contexto || this.filtros.empresaId === this.contexto.id) return false;
    this.filtros.empresaId = this.contexto.id;
    this.filtros.q = '';
    return true;
  }
  filtrarInstitucion(id: number | undefined, nombre?: string) {
    if (id && nombre) {
      if (!this.instituciones.some(e => e.id === id)) this.instituciones = [...this.instituciones, { id, nombre }];
      this.filtros.q = '';
    }
    this.filtros.empresaId = id;
    this.cambiar();
  }
  pagina(salto: number) { this.filtros.pagina += salto; this.cargar(); }
  cargar() {
    this.peticion?.unsubscribe();
    if (this.historial && !this.empresa) { this.datos = null; return; }
    this.error = ''; this.cargando = true;
    const filtros: FiltrosGestion = { ...this.filtros, empresaId: this.historial ? this.empresa?.id : this.filtros.empresaId,
      ambito: this.historial ? undefined : this.consultaRevision ? 'revision' : 'seguimiento' };
    if (!/^\d{4}$/.test(filtros.gestion || '')) filtros.gestion = '';
    if (filtros.fechas !== 'rango') { filtros.desde = ''; filtros.hasta = ''; }
    this.peticion = this.api.listar(filtros).subscribe({ next: datos => {
      this.datos = datos; this.filtros.pagina = datos.pagina; this.cargando = false;
      this.organizar(datos.registros, filtros.orden);
    },
      error: e => { this.datos = null; this.cargando = false; this.error = e.error?.error?.message || 'No se pudo consultar el servidor. Reintente la consulta.'; } });
  }
  private organizar(registros: DeclaracionGestion[], orden: string) {
    const grupos = new Map<number, DeclaracionGestion[]>();
    for (const d of registros) {
      const grupo = grupos.get(d.empresaId);
      if (grupo) grupo.push(d);
      else grupos.set(d.empresaId, [d]);
    }
    const actuales = [...grupos.values()].map(([d]) => ({ id: d.empresaId, nombre: d.datos.razonSocial }));
    const activa = this.instituciones.find(e => e.id === this.filtros.empresaId) || this.contexto;
    this.instituciones = activa && activa.id === this.filtros.empresaId && !actuales.some(e => e.id === activa.id) ? [...actuales, activa] : actuales;
    this.grupos = orden.startsWith('institucion-') && !this.historial
      ? [...grupos.values()].map(filas => ({ empresa: filas[0], registros: filas }))
      : [{ empresa: null, registros }];
  }
  estado(d: DeclaracionGestion) {
    return { PENDIENTE: 'Pendiente de aprobación', APROBADA: 'Aprobada', RECHAZADA: 'Rechazada',
      BORRADOR: 'En preparación', OBSERVADA: 'Observada', PRESENTADA: 'Presentada · Registro de origen' }[d.estado];
  }
  disponibilidad(d: DeclaracionGestion) {
    if (d.estado !== 'PENDIENTE') return 'Solo consulta';
    if (this.seleccionDocumental && this.seleccionado(d.id)) return 'Seleccionada';
    const bloqueo = this.bloqueoDe(d);
    if (bloqueo) return `Condicionada por ${bloqueo.anterior.periodo}`;
    if (d.seleccionable === false) return 'Requiere regularización';
    if (this.seleccionDocumental && this.motivoBloqueo(d)) return 'Otra institución seleccionada';
    return this.datos?.puedeRevisar ? 'Disponible para revisión' : 'Solo consulta';
  }
  identificarGrupo(_: number, g: { empresa: DeclaracionGestion | null }) { return g.empresa?.empresaId ?? null; }
  identidad(_i: number, d: DeclaracionGestion) { return d.id; }
  get elegidos() { return this.seleccion?.periodos || []; }
  private get idsElegidos() { return this.elegidos.map(p => p.declaracionId).filter((id): id is string => !!id); }
  get seleccionOculta() {
    const visibles = new Set(this.datos?.registros.map(d => d.id));
    return this.idsElegidos.filter(id => !visibles.has(id)).length;
  }
  get otraRevision() {
    const activa = this.seleccion?.operacion;
    const ids = this.idsElegidos;
    return activa && (activa.ids.length !== ids.length || activa.ids.some((id, i) => id !== ids[i])) ? activa : null;
  }
  seleccionado(id: string) { return this.elegidos.some(p => p.declaracionId === id); }
  motivoBloqueo(d: DeclaracionGestion) {
    if (this.seleccionado(d.id)) return '';
    if (d.estado !== 'PENDIENTE') return 'La planilla está disponible solo para consulta.';
    if (this.empresaSeleccion && d.empresaId !== this.empresaSeleccion.id) return this.mensajeEmpresa;
    if (d.seleccionable === false) return 'La planilla requiere subsanación o ya no está disponible.';
    const anterior = this.bloqueoDe(d)?.anterior;
    return anterior ? `Seleccione o regularice primero ${anterior.periodo}.` : '';
  }
  private bloqueoDe(d: DeclaracionGestion) {
    if (!this.seleccion || this.empresaSeleccion?.id !== d.empresaId) return d.bloqueo;
    const anteriores = this.seleccion.filas.filter(f => f.periodo < d.periodo && !this.seleccionado(f.declaracionId || ''));
    return anteriores.length ? { periodoSolicitado: d.periodo, anterior: anteriores[0], cantidad: anteriores.length } : null;
  }
  impedirSeleccion(d: DeclaracionGestion, evento: MouseEvent) {
    if (!this.motivoBloqueo(d)) return;
    evento.preventDefault();
    this.consultarBloqueo(d);
  }
  private consultarBloqueo(d: DeclaracionGestion) {
    this.bloqueoSeleccion = !this.empresaSeleccion || this.empresaSeleccion.id === d.empresaId ? this.bloqueoDe(d) || null : null;
    this.errorSeleccion = this.bloqueoSeleccion ? '' : this.motivoBloqueo(d);
  }
  alternar(d: DeclaracionGestion, evento: Event) {
    const control = evento.target as HTMLInputElement;
    const ids = this.idsElegidos;
    const indice = ids.indexOf(d.id);
    control.checked = indice >= 0;
    if (!this.seleccionDocumental || !this.datos?.puedeRevisar || this.seleccionando) return;
    if (this.motivoBloqueo(d)) { this.consultarBloqueo(d); return; }
    if (indice >= 0 && indice < ids.length - 1 &&
        !window.confirm(`¿Retirar ${d.periodo} y los ${ids.length - indice - 1} periodos posteriores?`)) return;
    const siguientes = indice >= 0 ? ids.slice(0, indice) : [...ids, d.id];
    if (!siguientes.length) { this.limpiarSeleccion(); return; }
    this.consultarSeleccion({ id: d.empresaId, nombre: d.datos.razonSocial }, siguientes);
  }
  private consultarSeleccion(empresa: { id: number; nombre: string }, ids: string[]) {
    this.peticionSeleccion?.unsubscribe();
    this.seleccionando = true;
    this.errorSeleccion = '';
    this.bloqueoSeleccion = null;
    this.peticionSeleccion = this.api.seleccion(empresa.id, ids).pipe(takeUntil(this.destruir)).subscribe({
      next: seleccion => {
        this.empresaSeleccion = empresa;
        this.seleccion = seleccion;
        this.seleccionando = false;
      },
      error: e => { this.errorAlSeleccionar(e); this.cargar(); },
    });
  }
  limpiarSeleccion() {
    this.peticionSeleccion?.unsubscribe();
    this.seleccionando = false;
    this.seleccion = null;
    this.empresaSeleccion = null;
    this.errorSeleccion = '';
    this.bloqueoSeleccion = null;
  }
  iniciarRevision(recuperar = false) {
    const anterior = recuperar ? this.otraRevision : null;
    if (!this.seleccionDocumental || !this.datos?.puedeRevisar || this.seleccionando || !this.elegidos.length) return;
    if (recuperar ? !anterior : this.otraRevision) return;
    this.seleccionando = true;
    this.errorSeleccion = '';
    this.bloqueoSeleccion = null;
    this.peticionSeleccion = this.api.iniciarOperacion(anterior?.ids || this.idsElegidos).pipe(takeUntil(this.destruir)).subscribe({
      next: op => {
        this.seleccionando = false;
        if (!recuperar) this.limpiarSeleccion();
        this.abrirOperacion.emit(op.id);
      },
      error: e => {
        this.errorAlSeleccionar(e);
        this.cargar();
        if (e.error?.error?.code === 'revision_abierta' && this.empresaSeleccion) {
          this.consultarSeleccion(this.empresaSeleccion, this.idsElegidos);
        }
      },
    });
  }
  irADeclaracion(d: DeclaracionGestion) {
    if (this.consultaRevision || d.estado !== 'PENDIENTE' || !this.datos?.puedeRevisar || this.motivoBloqueo(d)) {
      this.abrir.emit(d.id);
      return;
    }
    if (this.seleccionando) return;
    this.seleccionando = true;
    this.errorSeleccion = '';
    this.bloqueoSeleccion = null;
    this.peticionSeleccion = this.api.iniciarOperacion([d.id]).pipe(takeUntil(this.destruir)).subscribe({
      next: op => {
        this.seleccionando = false;
        this.abrirOperacion.emit(op.id);
      },
      error: () => {
        this.seleccionando = false;
        this.abrir.emit(d.id);
      },
    });
  }
  irAlPendiente(b: BloqueoPeriodo) {
    this.bloqueoSeleccion = null;
    if (b.anterior.declaracionId) this.abrir.emit(b.anterior.declaracionId);
  }
  private errorAlSeleccionar(e: { error?: { error?: { message?: string; detalles?: BloqueoPeriodo } } }) {
    this.bloqueoSeleccion = e.error?.error?.detalles || null;
    this.errorSeleccion = this.bloqueoSeleccion ? '' : e.error?.error?.message || 'No se pudo validar la selección. Intente nuevamente.';
    this.seleccionando = false;
  }
}
