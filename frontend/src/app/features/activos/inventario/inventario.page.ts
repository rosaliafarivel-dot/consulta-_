import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription, from, of } from 'rxjs';
import { catchError, map, mergeMap, switchMap } from 'rxjs/operators';
import { ActivoService } from '../../../core/services/activo.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  ActivoCatalogo, ActivoDetalle, ActivoFoto, ActivoFijo, ActivoFiltros, ActivoNuevo, CalidadActivo,
  MotivoSalida, MOTIVO_SALIDA_UI, TipoAsignacion
} from '../../../core/models/activo.model';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { formatearFecha, mensajeError, textoCalidad, textoEstado, tonoCalidad, tonoEstado } from '../activos.util';

type Vista = 'listado' | 'formulario' | 'ficha';
type Accion = null | 'asignar' | 'salida' | 'baja';

const FORM_VACIO = (): ActivoNuevo => ({
  codigo: '', nombre: '', marca: '', modelo: '', serie: '', calidad: 'REGULAR',
  descripcion: '', categoriaId: null, zonaId: null, custodioId: null
});

@Component({
  standalone: false,
  selector: 'app-inventario',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioPage implements OnInit, OnDestroy {
  vista: Vista = 'listado';
  accion: Accion = null;
  cargando = true;
  guardando = false;

  catalogo: ActivoCatalogo | null = null;
  filtros: ActivoFiltros = this.filtrosVacios();
  items: ActivoFijo[] = [];
  total = 0;

  form: ActivoNuevo = FORM_VACIO();
  editandoId: number | null = null;
  filtrosAbiertos = false;
  accionesAbiertas = false;
  /** Custodios como opciones del desplegable con buscador (se arma una vez al cargar el catálogo). */
  custodiosOpc: OpcionBuscable[] = [];
  readonly porPagina = 50;
  /** Miniaturas en el listado: opcionales porque cada una es una petición (la foto se pide con sesión). */
  fotosVisibles = false;
  private miniaturas = new Map<number, string>();
  private cargaMiniaturas?: Subscription;

  detalle: ActivoDetalle | null = null;
  fotos: (ActivoFoto & { url: string })[] = [];
  subiendoFoto = false;
  asignar = { custodioId: null as number | null, tipo: 'TRANSFERENCIA' as TipoAsignacion, observaciones: '' };
  salida = { motivo: 'MANTENIMIENTO' as MotivoSalida, destino: '', fechaRetornoEstimada: '', observaciones: '' };
  motivoBaja = '';

  readonly motivos = Object.entries(MOTIVO_SALIDA_UI).map(([valor, label]) => ({ valor: valor as MotivoSalida, label }));
  readonly formatearFecha = formatearFecha;
  readonly textoEstado = textoEstado;
  readonly tonoEstado = tonoEstado;
  readonly textoCalidad = textoCalidad;
  readonly tonoCalidad = tonoCalidad;

  private readonly columnasBase: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'nombre', titulo: 'Activo' },
    { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'zona', titulo: 'Zona' },
    { clave: 'custodio', titulo: 'Custodio' },
    { clave: 'area', titulo: 'Área' },
    { clave: 'calidad', titulo: 'Calidad' },
    { clave: 'estado', titulo: 'Estado' }
  ];
  private readonly columnasConFoto: ColumnaTabla[] = [{ clave: 'foto', titulo: 'Foto', imagen: true }, ...this.columnasBase];

  get columnas(): ColumnaTabla[] { return this.fotosVisibles ? this.columnasConFoto : this.columnasBase; }

  /** Botones de icono de cada fila, como en la lista de activos de SIACFI. */
  readonly acciones: AccionTabla[] = [
    { id: 'editar', icono: 'create-outline', titulo: 'Editar', tono: 'primary', visible: f => f['_estado'] !== 'BAJA' },
    { id: 'historial', icono: 'time-outline', titulo: 'Históricos del activo (PDF)', tono: 'medium' },
    { id: 'transferir', icono: 'swap-horizontal-outline', titulo: 'Asignar / transferir', tono: 'success', visible: f => this.libre(f) },
    { id: 'devolver', icono: 'return-down-back-outline', titulo: 'Acta de devolución', tono: 'warning', visible: f => f['_estado'] !== 'BAJA' },
    { id: 'salida', icono: 'exit-outline', titulo: 'Registrar salida', tono: 'medium', visible: f => this.libre(f) },
    { id: 'qr', icono: 'qr-code-outline', titulo: 'Sacar código QR', tono: 'primary' },
    { id: 'baja', icono: 'trash-outline', titulo: 'Dar de baja', tono: 'danger', visible: f => this.esAdmin && this.libre(f) }
  ];

  constructor(
    private activos: ActivoService,
    private auth: AuthService,
    private toast: ToastService,
    private confirmService: ConfirmService,
    private pdf: PdfActivosService
  ) {}

  get esAdmin(): boolean {
    return this.auth.obtenerRolActual()?.rls_codigo === 'admin';
  }

  get filas() {
    return this.items.map(a => ({
      id: a.id,
      foto: this.miniaturas.get(a.id) ?? '',
      codigo: a.codigo,
      nombre: a.nombre,
      categoria: a.categoria ?? '—',
      zona: a.zona ?? '—',
      custodio: a.custodio?.nombreCompleto ?? 'Sin custodio',
      area: a.custodio?.area ?? '—',
      calidad: textoCalidad(a.calidad),
      estado: textoEstado(a.estado),
      _estado: a.estado
    }));
  }

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.total / (this.filtros.porPagina || 50)));
  }

  ngOnInit(): void {
    this.activos.obtenerCatalogo().subscribe({
      next: c => {
        this.catalogo = c;
        this.custodiosOpc = c.custodios.map(x => ({
          valor: x.id, etiqueta: x.nombreCompleto, detalle: [x.area, x.ci ? `CI ${x.ci}` : null].filter(Boolean).join(' · ') || null
        }));
        this.buscar();
      },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el catálogo')); }
    });
  }

  // ── Listado ──────────────────────────────────────────────────
  buscar(pagina = 1): void {
    this.filtros.pagina = pagina;
    this.cargando = true;
    this.activos.listar(this.filtros).subscribe({
      next: r => { this.items = r.items; this.total = r.total; this.cargando = false; this.cargarMiniaturas(); },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el inventario')); }
    });
  }

  /** El buscador de la tabla emite (con retraso) lo escrito: se vuelve a la página 1. */
  alBuscarTexto(texto: string): void {
    this.filtros.q = texto;
    this.buscar(1);
  }

  cambiarPagina(delta: number): void {
    const nueva = (this.filtros.pagina || 1) + delta;
    if (nueva >= 1 && nueva <= this.totalPaginas) this.buscar(nueva);
  }

  private filtrosVacios(): ActivoFiltros {
    return { q: '', estado: '', calidad: '', categoriaId: null, zonaId: null, areaId: null, custodioId: null, sinCustodio: false, pagina: 1, porPagina: 50 };
  }

  limpiarFiltros(): void {
    this.filtros = this.filtrosVacios();
    this.buscar();
  }

  /** Cuántos filtros (sin contar el texto) están activos, para mostrarlo junto al botón. */
  get filtrosActivos(): number {
    const f = this.filtros;
    return [f.estado, f.calidad, f.categoriaId, f.zonaId, f.areaId, f.custodioId, f.sinCustodio].filter(v => !!v).length;
  }

  abrirFicha(fila: Record<string, any>): void {
    this.cargarDetalle(fila['id']);
  }

  /** Ni dado de baja ni fuera de la institución: se puede asignar, sacar o dar de baja. */
  private libre(fila: Record<string, any>): boolean {
    return fila['_estado'] !== 'BAJA' && fila['_estado'] !== 'EN_SALIDA';
  }

  /** Botón de icono de una fila del listado. */
  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const id = ev.fila['id'] as number;
    const item = this.items.find(a => a.id === id);
    if (!item) return;
    switch (ev.accion) {
      case 'qr': this.pdf.etiquetaQr(item); break;
      case 'historial':
        this.activos.obtener(id).subscribe({
          next: d => this.pdf.historialActivo(d, d.asignaciones),
          error: e => this.toast.error(mensajeError(e, 'No se pudo cargar el historial'))
        });
        break;
      case 'devolver':
        this.activos.obtener(id).subscribe({
          next: d => this.actaDevolucion(d),
          error: e => this.toast.error(mensajeError(e, 'No se pudo cargar el activo'))
        });
        break;
      case 'editar': this.cargarDetalle(id, () => this.editar()); break;
      case 'transferir': this.cargarDetalle(id, () => { this.accion = 'asignar'; }); break;
      case 'salida': this.cargarDetalle(id, () => { this.accion = 'salida'; }); break;
      case 'baja': this.cargarDetalle(id, () => { this.accion = 'baja'; }); break;
    }
  }

  private cargarDetalle(id: number, despues?: () => void): void {
    this.activos.obtener(id).subscribe({
      next: d => { this.detalle = d; this.accion = null; this.accionesAbiertas = false; this.vista = 'ficha'; this.cargarFotos(id); despues?.(); },
      error: e => this.toast.error(mensajeError(e, 'No se pudo abrir la ficha'))
    });
  }

  ngOnDestroy(): void { this.liberarFotos(); this.liberarMiniaturas(); }

  // ── Miniaturas del listado ───────────────────────────────────
  alternarFotos(): void {
    this.fotosVisibles = !this.fotosVisibles;
    if (this.fotosVisibles) this.cargarMiniaturas(); else this.liberarMiniaturas();
  }

  private liberarMiniaturas(): void {
    this.cargaMiniaturas?.unsubscribe();
    this.miniaturas.forEach(url => url && URL.revokeObjectURL(url));
    this.miniaturas.clear();
  }

  /** Pide la primera foto de cada activo de la página (4 a la vez) y la muestra al llegar. */
  private cargarMiniaturas(): void {
    this.liberarMiniaturas();
    if (!this.fotosVisibles) return;
    this.cargaMiniaturas = from(this.items).pipe(
      mergeMap(a => this.activos.listarFotos(a.id).pipe(
        switchMap(fs => (fs.length ? this.activos.fotoBlob(fs[0].id) : of(null))),
        catchError(() => of(null)),
        map(blob => ({ id: a.id, blob }))
      ), 4)
    ).subscribe(({ id, blob }) => this.miniaturas.set(id, blob ? URL.createObjectURL(blob) : ''));
  }

  // ── Fotos ────────────────────────────────────────────────────
  private liberarFotos(): void {
    this.fotos.forEach(f => URL.revokeObjectURL(f.url));
    this.fotos = [];
  }

  private cargarFotos(activoId: number): void {
    this.liberarFotos();
    this.activos.listarFotos(activoId).subscribe({
      next: lista => lista.forEach(f => this.activos.fotoBlob(f.id).subscribe({
        next: blob => {
          // Si el usuario ya abrió otra ficha, la imagen que llega tarde se descarta.
          if (this.detalle?.id !== activoId) return;
          this.fotos = [...this.fotos, { ...f, url: URL.createObjectURL(blob) }].sort((a, b) => a.id - b.id);
        },
        error: () => {}
      })),
      error: () => {}
    });
  }

  subirFoto(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo || !this.detalle) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(archivo.type)) { this.toast.advertencia('La foto debe ser JPG, PNG o WEBP'); return; }
    if (archivo.size > 5 * 1024 * 1024) { this.toast.advertencia('La foto no puede pesar más de 5 MB'); return; }
    const id = this.detalle.id;
    this.subiendoFoto = true;
    this.activos.subirFoto(id, archivo).subscribe({
      next: () => { this.subiendoFoto = false; this.toast.exito('Foto agregada'); this.cargarFotos(id); },
      error: e => { this.subiendoFoto = false; this.toast.error(mensajeError(e, 'No se pudo subir la foto')); }
    });
  }

  async eliminarFoto(foto: ActivoFoto): Promise<void> {
    const ok = await this.confirmService.confirmar({ titulo: 'Eliminar foto', mensaje: `Se eliminará ${foto.nombre}.`, textoConfirmar: 'Eliminar', peligroso: true });
    if (!ok || !this.detalle) return;
    this.activos.eliminarFoto(foto.id).subscribe({
      next: () => { this.toast.exito('Foto eliminada'); this.cargarFotos(this.detalle!.id); },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  codigoBarras(): void {
    if (!this.detalle) return;
    if (!this.pdf.etiquetaCodigoBarras(this.detalle)) {
      this.toast.advertencia('Ese código tiene caracteres que Code 39 no admite (por ejemplo la Ñ). Use la etiqueta QR.');
    }
  }

  volverAlListado(): void {
    this.liberarFotos();
    this.vista = 'listado';
    this.accion = null;
    this.detalle = null;
    this.editandoId = null;
    this.buscar(this.filtros.pagina || 1);
  }

  // ── Alta y edición ───────────────────────────────────────────
  nuevo(): void {
    this.form = FORM_VACIO();
    this.editandoId = null;
    this.vista = 'formulario';
  }

  editar(): void {
    const d = this.detalle;
    if (!d) return;
    this.form = {
      codigo: d.codigo, nombre: d.nombre, marca: d.marca ?? '', modelo: d.modelo ?? '', serie: d.serie ?? '',
      calidad: d.calidad, descripcion: d.descripcion ?? '', categoriaId: d.categoriaId, zonaId: d.zonaId
    };
    this.editandoId = d.id;
    this.vista = 'formulario';
  }

  cancelarFormulario(): void {
    if (this.editandoId && this.detalle) { this.vista = 'ficha'; } else { this.vista = 'listado'; }
    this.editandoId = null;
  }

  guardar(): void {
    const f = this.form;
    if (!f.codigo?.trim() || !f.nombre?.trim() || !f.categoriaId || !f.zonaId) {
      this.toast.advertencia('Código, nombre, categoría y zona son obligatorios');
      return;
    }
    this.guardando = true;
    if (this.editandoId) {
      const { custodioId, ...datos } = f;
      this.activos.actualizar(this.editandoId, datos).subscribe({
        next: () => { this.guardando = false; this.toast.exito('Activo actualizado'); this.cargarDetalle(this.editandoId!); this.editandoId = null; },
        error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
      });
    } else {
      this.activos.crear(f).subscribe({
        next: r => {
          this.guardando = false;
          if (r.advertencia) this.toast.advertencia(r.advertencia); else this.toast.exito('Activo registrado');
          this.cargarDetalle(r.activo.id);
        },
        error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
      });
    }
  }

  async eliminar(): Promise<void> {
    if (!this.detalle) return;
    const ok = await this.confirmService.confirmar({
      titulo: 'Eliminar activo',
      mensaje: `Se eliminará ${this.detalle.codigo}. Sólo es posible si no tiene historial.`,
      textoConfirmar: 'Eliminar', peligroso: true
    });
    if (!ok) return;
    this.activos.eliminar(this.detalle.id).subscribe({
      next: () => { this.toast.exito('Activo eliminado'); this.volverAlListado(); },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  // ── Acciones sobre la ficha ──────────────────────────────────
  abrirAccion(a: Accion): void {
    this.accion = this.accion === a ? null : a;
  }

  confirmarAsignacion(): void {
    if (!this.detalle || !this.asignar.custodioId) { this.toast.advertencia('Elija un custodio'); return; }
    this.guardando = true;
    this.activos.asignar(this.detalle.id, {
      custodioId: this.asignar.custodioId, tipo: this.asignar.tipo, observaciones: this.asignar.observaciones
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toast.exito('Asignación registrada');
        this.asignar = { custodioId: null, tipo: 'TRANSFERENCIA', observaciones: '' };
        this.cargarDetalle(this.detalle!.id);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  confirmarSalida(): void {
    if (!this.detalle) return;
    if (!this.salida.destino.trim()) { this.toast.advertencia('Indique el destino'); return; }
    this.guardando = true;
    this.activos.registrarSalida(this.detalle.id, {
      motivo: this.salida.motivo,
      destino: this.salida.destino,
      fechaRetornoEstimada: this.salida.fechaRetornoEstimada || null,
      observaciones: this.salida.observaciones
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toast.exito('Salida registrada');
        this.salida = { motivo: 'MANTENIMIENTO', destino: '', fechaRetornoEstimada: '', observaciones: '' };
        this.cargarDetalle(this.detalle!.id);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  registrarRetorno(salidaId: number): void {
    this.activos.registrarRetorno(salidaId).subscribe({
      next: () => { this.toast.exito('Retorno registrado'); this.cargarDetalle(this.detalle!.id); },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  async confirmarBaja(): Promise<void> {
    if (!this.detalle) return;
    const ok = await this.confirmService.confirmar({
      titulo: 'Dar de baja',
      mensaje: `${this.detalle.codigo} pasará a estado BAJA y ya no podrá asignarse ni editarse.`,
      textoConfirmar: 'Dar de baja', peligroso: true
    });
    if (!ok) return;
    this.activos.darDeBaja(this.detalle.id, this.motivoBaja).subscribe({
      next: () => { this.toast.exito('Activo dado de baja'); this.motivoBaja = ''; this.cargarDetalle(this.detalle!.id); },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  etiquetaQr(): void {
    if (this.detalle) this.pdf.etiquetaQr(this.detalle);
  }

  /** ACTA DE ASIGNACION con la custodia vigente (tipo, fecha y observaciones del último movimiento). */
  actaAsignacion(): void {
    const d = this.detalle;
    if (!d?.custodio) { this.toast.advertencia('El activo no tiene custodio vigente'); return; }
    const vigente = d.asignaciones.find(a => !a.fechaDevolucion);
    this.pdf.actaAsignacion(d.custodio, [{ ...d, fechaAsignacion: vigente?.fechaAsignacion ?? null }], {
      tipo: vigente?.tipo ?? d.estado,
      fecha: vigente?.fechaAsignacion ?? null,
      observaciones: vigente?.observaciones ?? null
    });
  }

  /** ACTA DE DEVOLUCION: el custodio anterior es el de la última custodia ya cerrada. */
  actaDevolucion(d: ActivoDetalle | null = this.detalle): void {
    if (!d) return;
    const vigente = d.asignaciones.find(a => !a.fechaDevolucion);
    const anterior = d.asignaciones.find(a => !!a.fechaDevolucion);
    const nombreAnterior = anterior?.custodio?.nombreCompleto ?? vigente?.custodioAnterior ?? null;
    if (!nombreAnterior) { this.toast.advertencia('Este activo no tiene un custodio anterior'); return; }
    const encargado = this.catalogo?.custodios.find(c => (c.area || '').toUpperCase() === 'ACTIVOS FIJOS')?.nombreCompleto ?? null;
    this.pdf.actaDevolucion({
      activo: d, custodioAnterior: nombreAnterior, encargado, area: d.custodio?.area ?? null,
      tipo: vigente?.tipo ?? d.estado, fecha: vigente?.fechaAsignacion ?? null, observaciones: vigente?.observaciones ?? null
    });
  }

  actaBaja(): void {
    if (this.detalle) this.pdf.actaBaja(this.detalle);
  }

  historialPdf(): void {
    if (this.detalle) this.pdf.historialActivo(this.detalle, this.detalle.asignaciones);
  }

  comprobanteSalida(s: ActivoDetalle['salidas'][number]): void {
    if (this.detalle) this.pdf.comprobanteSalida(s, this.detalle, this.detalle.custodio);
  }

  get puedeAsignar(): boolean { return !!this.detalle && !['BAJA', 'EN_SALIDA'].includes(this.detalle.estado); }
  get puedeSalir(): boolean { return this.puedeAsignar; }
  get puedeEditar(): boolean { return !!this.detalle && this.detalle.estado !== 'BAJA'; }
  get salidaAbierta() { return this.detalle?.salidas.find(s => s.abierta) ?? null; }
  calidades: CalidadActivo[] = ['BUENO', 'REGULAR', 'MALO'];
}
