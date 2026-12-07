import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, firstValueFrom, from, of } from 'rxjs';
import { catchError, map, mergeMap, switchMap } from 'rxjs/operators';
import { ActivoService } from '../../../core/services/activo.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  ActivoAsignacion, ActivoCatalogo, ActivoDetalle, ActivoFoto, ActivoFijo, ActivoFiltros, ActivoNuevo, CalidadActivo,
  MotivoSalida, MOTIVO_SALIDA_UI, TipoAsignacion
} from '../../../core/models/activo.model';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { ActivoParaActa, PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { PdfInventarioInstitucionalService } from '../../../shared/services/pdf-inventario-institucional.service';
import { AccionTabla } from '../../../shared/components/data-table/data-table.component';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { ToastService } from '../../../shared/services/toast.service';
import { formatearFecha, mensajeError, textoCalidad, textoEstado, tonoCalidad, tonoEstado, actasDeDevolucion } from '../activos.util';

type Vista = 'listado' | 'formulario' | 'ficha';
type Accion = null | 'asignar' | 'salida' | 'baja';
type AccionInventario = Omit<AccionTabla, 'visible'> & { visible?: (activo: ActivoFijo) => boolean };
const ACTIVOS_POR_PAGINA = 25;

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
export class InventarioPage implements OnDestroy {
  vista: Vista = 'listado';
  accion: Accion = null;
  cargando = true;
  errorListado = false;
  guardando = false;

  catalogo: ActivoCatalogo | null = null;
  filtros: ActivoFiltros = this.filtrosVacios();
  borrador: ActivoFiltros = {};
  seleccion = new Map<number, ActivoFijo>();
  exportando = false;
  items: ActivoFijo[] = [];
  total = 0;

  form: ActivoNuevo = FORM_VACIO();
  editandoId: number | null = null;
  filtrosAbiertos = false;
  accionesAbiertas = false;
  /** Actas del último movimiento hecho desde esta pantalla, para volver a abrirlas sin repetirlo. */
  ultimoMovimiento: { activoId: number; abrir: () => void } | null = null;
  /** Custodios como opciones del desplegable con buscador (se arma una vez al cargar el catálogo). */
  custodiosOpc: OpcionBuscable[] = [];
  readonly porPagina = ACTIVOS_POR_PAGINA;
  activoMenu: ActivoFijo | null = null;
  eventoMenu?: Event;
  private esperaBusqueda?: ReturnType<typeof setTimeout>;
  private cargaListado?: Subscription;
  private cargaFicha?: Subscription;
  private cargaCatalogo?: Subscription;
  private cargaFotos?: Subscription;
  archivoFormulario: File | null = null;
  vistaPrevia = '';
  errorFotos = false;
  cargandoFotos = false;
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

  @ViewChild('panelAsignacion')
  set panelAsignacion(panel: ElementRef<HTMLElement> | undefined) {
    const elemento = panel?.nativeElement;
    if (!elemento) return;
    elemento.focus({ preventScroll: true });
    elemento.scrollIntoView({ block: 'nearest' });
  }

  readonly motivos = Object.entries(MOTIVO_SALIDA_UI).map(([valor, label]) => ({ valor: valor as MotivoSalida, label }));
  readonly formatearFecha = formatearFecha;
  readonly textoEstado = textoEstado;
  readonly tonoEstado = tonoEstado;
  readonly textoCalidad = textoCalidad;
  readonly tonoCalidad = tonoCalidad;

  readonly acciones: AccionInventario[] = [
    { id: 'editar', icono: 'create-outline', titulo: 'Editar', tono: 'primary', visible: a => a.estado !== 'BAJA' },
    { id: 'historial', icono: 'time-outline', titulo: 'Históricos del activo (PDF)', tono: 'medium' },
    { id: 'transferir', icono: 'swap-horizontal-outline', titulo: 'Asignar / transferir', tono: 'success', visible: a => this.puedeAsignarActivo(a) },
    { id: 'devolver', icono: 'return-down-back-outline', titulo: 'Devolver a Activos Fijos', tono: 'warning',
      visible: a => this.puedeAsignarActivo(a) && !!a.custodio && (a.custodio.area ?? '').trim().toUpperCase() !== 'ACTIVOS FIJOS' },
    { id: 'salida', icono: 'exit-outline', titulo: 'Registrar salida', tono: 'medium', visible: a => this.puedeAsignarActivo(a) },
    { id: 'qr', icono: 'qr-code-outline', titulo: 'Etiqueta QR (solo código)', tono: 'primary' },
    { id: 'barras', icono: 'barcode-outline', titulo: 'Código de barras', tono: 'primary' },
    { id: 'baja', icono: 'trash-outline', titulo: 'Dar de baja', tono: 'danger', visible: a => this.esAdmin && this.puedeAsignarActivo(a) }
  ];

  constructor(
    private activos: ActivoService,
    private auth: AuthService,
    private toast: ToastService,
    private confirmService: ConfirmService,
    private pdf: PdfActivosService,
    private planilla: PdfInventarioInstitucionalService,
    private route: ActivatedRoute,
    private router: Router
  ) {}

  get esAdmin(): boolean {
    return this.auth.obtenerRolActual()?.rls_codigo === 'admin';
  }

  ionViewWillEnter(): void {
    this.vista = 'listado';
    this.seleccion.clear();
    this.cargarCatalogo();
  }

  cargarCatalogo(): void {
    this.cargando = true;
    this.errorListado = false;
    this.cargaCatalogo?.unsubscribe();
    this.cargaCatalogo = this.activos.obtenerCatalogo().subscribe({
      next: c => {
        this.catalogo = c;
        this.custodiosOpc = c.custodios.map(x => ({
          valor: x.id, etiqueta: x.nombreCompleto, detalle: [x.area, x.ci ? `CI ${x.ci}` : null].filter(Boolean).join(' · ') || null
        }));
        this.buscar(this.filtros.pagina);
        const params = this.route.snapshot.queryParamMap;
        const id = Number(params.get('activoId'));
        if (params.get('nuevo') === '1') this.nuevo();
        else if (Number.isInteger(id) && id > 0) this.cargarDetalle(id);
      },
      error: () => { this.cargando = false; this.errorListado = true; }
    });
  }

  // ── Listado ──────────────────────────────────────────────────
  buscar(pagina = 1): void {
    clearTimeout(this.esperaBusqueda);
    this.cargaListado?.unsubscribe();
    this.filtros.pagina = pagina;
    this.cargando = true;
    this.errorListado = false;
    this.cargaListado = this.activos.listar({ ...this.filtros }).subscribe({
      next: r => {
        if (!r.items.length && pagina > 1) { this.buscar(1); return; }
        this.items = r.items;
        for (const item of r.items) if (this.seleccion.has(item.id)) this.seleccion.set(item.id, item);
        this.total = r.total;
        this.cargando = false;
        this.cargarMiniaturas();
      },
      error: () => { this.cargando = false; this.errorListado = true; }
    });
  }

  alBuscarTexto(texto: string): void {
    this.filtros.q = texto;
    this.cargando = true;
    this.cargaListado?.unsubscribe();
    clearTimeout(this.esperaBusqueda);
    this.esperaBusqueda = setTimeout(() => this.buscar(1), 300);
  }

  private filtrosVacios(): ActivoFiltros {
    return { q: '', estado: '', calidad: '', categoriaId: null, zonaId: null, areaId: null, custodioId: null,
      sinCustodio: false, fotos: '', tipoFecha: 'alta', pagina: 1, porPagina: ACTIVOS_POR_PAGINA };
  }

  alternarFiltros(): void {
    this.borrador = { ...this.filtros };
    this.filtrosAbiertos = !this.filtrosAbiertos;
  }

  aplicarFiltros(): void {
    const { desde, hasta } = this.borrador;
    if (desde && hasta && desde > hasta) {
      this.toast.advertencia('La fecha inicial debe ser anterior o igual a la final');
      return;
    }
    this.filtros = { ...this.borrador, q: this.filtros.q };
    if (this.filtros.sinCustodio) {
      this.filtros.custodioId = null;
      this.filtros.areaId = null;
    }
    this.filtrosAbiertos = false;
    this.buscar();
  }

  limpiarFiltros(): void {
    this.filtros = this.filtrosVacios();
    this.filtrosAbiertos = false;
    this.buscar();
  }

  get filtrosAplicados(): string[] {
    const f = this.filtros;
    const c = this.catalogo;
    const etiquetas = [
      f.estado && textoEstado(f.estado), f.calidad && textoCalidad(f.calidad),
      f.categoriaId && c?.categorias.find(x => x.id === f.categoriaId)?.nombre,
      f.zonaId && c?.zonas.find(x => x.id === f.zonaId)?.nombre,
      f.areaId && c?.areas.find(x => x.id === f.areaId)?.nombre,
      f.custodioId && c?.custodios.find(x => x.id === f.custodioId)?.nombreCompleto,
      f.sinCustodio && 'Sin custodio', f.fotos && (f.fotos === 'con' ? 'Con fotos' : 'Sin fotos')
    ];
    if (f.desde || f.hasta) {
      etiquetas.push([f.tipoFecha === 'alta' ? 'Alta' : 'Transferencia',
        f.desde && 'desde ' + formatearFecha(f.desde, true),
        f.hasta && 'hasta ' + formatearFecha(f.hasta, true)].filter(Boolean).join(' '));
    }
    return etiquetas.filter((v): v is string => !!v);
  }

  get marcadosEnPagina(): number {
    return this.items.filter(a => this.seleccion.has(a.id)).length;
  }

  seleccionar(items: ActivoFijo[], marcar: boolean): void {
    for (const a of items) {
      if (marcar) this.seleccion.set(a.id, a);
      else this.seleccion.delete(a.id);
    }
  }

  asignarSeleccion(): void {
    const activos = Array.from(this.seleccion.values());
    if (activos.some(a => !this.puedeAsignarActivo(a))) {
      this.toast.advertencia('Desmarque los activos de baja o en salida antes de asignar');
      return;
    }
    if (activos.length > 500) {
      this.toast.advertencia('Seleccione hasta 500 activos por asignación');
      return;
    }
    this.activos.asignablesSeleccionados = activos;
    this.router.navigate(['/activos/asignacion']);
  }

  async exportar(tipo: 'pdf' | 'csv' | 'qr'): Promise<void> {
    if (this.exportando || this.cargando) return;
    const cantidad = this.seleccion.size || this.total;
    if (tipo === 'qr' && cantidad > 500) {
      this.toast.advertencia('Marque o filtre hasta 500 activos para imprimir sus etiquetas');
      return;
    }
    this.exportando = true;
    const contexto = this.seleccion.size ? 'Selección manual' :
      [this.filtros.q, ...this.filtrosAplicados].filter(Boolean).join(' · ');
    try {
      const filas = this.seleccion.size ? Array.from(this.seleccion.values()) :
        await firstValueFrom(this.activos.listarTodos({ ...this.filtros }));
      if (filas.length !== cantidad) {
        this.toast.advertencia('El inventario cambió. Revise los resultados y vuelva a exportar');
        this.buscar();
        return;
      }
      if (tipo === 'qr') await this.pdf.etiquetasQr(filas);
      if (tipo === 'pdf') await this.pdf.informeInventario(filas, contexto);
      if (tipo === 'csv') {
        const cabecera = ['Código', 'Nombre', 'Marca', 'Modelo', 'Serie', 'Categoría', 'Zona', 'Custodio', 'Área',
          'Estado', 'Calidad', 'Alta', 'Última transferencia', 'Baja', 'Motivo de baja', 'Descripción'];
        const datos = filas.map(a => [a.codigo, a.nombre, a.marca, a.modelo, a.serie, a.categoria, a.zona,
          a.custodio?.nombreCompleto, a.custodio?.area, textoEstado(a.estado), textoCalidad(a.calidad),
          formatearFecha(a.fechaAlta), formatearFecha(a.fechaTransferencia), formatearFecha(a.fechaBaja),
          a.motivoBaja, a.descripcion].map(valor => valor && /^\s*[=+@-]/.test(valor) ? "'" + valor : valor ?? ''));
        this.planilla.csv('inventario-activos', cabecera, datos);
      }
    } catch (e) {
      this.toast.error(mensajeError(e, 'No se pudo generar el archivo'));
    } finally {
      this.exportando = false;
    }
  }

  abrirFicha(activo: ActivoFijo): void {
    this.cargarDetalle(activo.id);
  }

  puedeAsignarActivo(activo: ActivoFijo): boolean {
    return activo.estado !== 'BAJA' && activo.estado !== 'EN_SALIDA';
  }

  abrirMenu(evento: Event, activo: ActivoFijo): void {
    this.eventoMenu = evento;
    this.activoMenu = activo;
  }

  accionesDe(activo: ActivoFijo): AccionInventario[] {
    return this.acciones.filter(a => !a.visible || a.visible(activo));
  }

  ejecutarAccion(accion: string, item: ActivoFijo): void {
    this.activoMenu = null;
    const id = item.id;
    switch (accion) {
      case 'qr': this.pdf.etiquetaQr(item, true); break;
      case 'barras': this.codigoBarras(item); break;
      case 'historial':
        this.activos.obtener(id).subscribe({
          next: d => this.pdf.historialActivo(d, d.asignaciones),
          error: e => this.toast.error(mensajeError(e, 'No se pudo cargar el historial'))
        });
        break;
      case 'devolver': this.devolverActivo(item); break;
      case 'editar': this.cargarDetalle(id, () => this.editar()); break;
      case 'transferir':
        if (this.puedeAsignarActivo(item)) this.cargarDetalle(id, () => this.abrirAccion('asignar'));
        break;
      case 'salida': this.cargarDetalle(id, () => this.abrirAccion('salida')); break;
      case 'baja': this.cargarDetalle(id, () => this.abrirAccion('baja')); break;
    }
  }

  private cargarDetalle(id: number, despues?: () => void): void {
    this.cargaFicha?.unsubscribe();
    this.cargaFicha = this.activos.obtener(id).subscribe({
      next: d => {
        if (this.seleccion.has(d.id)) this.seleccion.set(d.id, d);
        this.detalle = d;
        this.accion = null;
        this.accionesAbiertas = false;
        this.vista = 'ficha';
        this.cargarFotos(id);
        despues?.();
      },
      error: e => this.toast.error(mensajeError(e, 'No se pudo abrir la ficha'))
    });
  }

  ngOnDestroy(): void {
    clearTimeout(this.esperaBusqueda);
    this.cargaListado?.unsubscribe();
    this.cargaFicha?.unsubscribe();
    this.cargaCatalogo?.unsubscribe();
    this.quitarArchivo();
    this.liberarFotos();
    this.liberarMiniaturas();
  }

  miniatura(id: number): string | undefined { return this.miniaturas.get(id); }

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

  galeria(): void {
    this.filtros.fotos = this.filtros.fotos === 'con' ? '' : 'con';
    this.filtrosAbiertos = false;
    this.buscar();
  }

  private cargarMiniaturas(): void {
    this.liberarMiniaturas();
    if (this.filtros.fotos === 'sin' || (!this.fotosVisibles && this.filtros.fotos !== 'con')) return;
    this.cargaMiniaturas = from(this.items).pipe(
      mergeMap(a => (a.fotoId ? of(a.fotoId) : this.activos.listarFotos(a.id).pipe(map(fs => fs[0]?.id))).pipe(
        switchMap(id => id ? this.activos.fotoBlob(id) : of(null)),
        catchError(() => of(null)),
        map(blob => ({ id: a.id, blob }))
      ), 4)
    ).subscribe(({ id, blob }) => this.miniaturas.set(id, blob ? URL.createObjectURL(blob) : ''));
  }

  // ── Fotos ────────────────────────────────────────────────────
  private liberarFotos(): void {
    this.cargaFotos?.unsubscribe();
    this.fotos.forEach(f => URL.revokeObjectURL(f.url));
    this.fotos = [];
  }

  cargarFotos(activoId: number): void {
    this.liberarFotos();
    this.cargandoFotos = true;
    this.errorFotos = false;
    this.cargaFotos = this.activos.listarFotos(activoId).pipe(
      switchMap(lista => from(lista)),
      mergeMap(f => this.activos.fotoBlob(f.id).pipe(
        map(blob => ({ ...f, url: URL.createObjectURL(blob) })),
        catchError(() => of(null))
      ), 4)
    ).subscribe({
      next: foto => {
        if (foto) this.fotos = [...this.fotos, foto].sort((a, b) => a.id - b.id);
        else this.errorFotos = true;
      },
      complete: () => { this.cargandoFotos = false; },
      error: () => { this.cargandoFotos = false; this.errorFotos = true; }
    });
  }

  quitarArchivo(): void {
    if (this.vistaPrevia) URL.revokeObjectURL(this.vistaPrevia);
    this.vistaPrevia = '';
    this.archivoFormulario = null;
  }

  elegirFoto(evento: Event): void {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo) return;
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(archivo.type)) { this.toast.advertencia('La foto debe ser JPG, PNG, GIF o WEBP'); return; }
    if (archivo.size > 5 * 1024 * 1024) { this.toast.advertencia('La foto no puede pesar más de 5 MB'); return; }
    if (this.vista === 'formulario') {
      this.quitarArchivo();
      this.archivoFormulario = archivo;
      this.vistaPrevia = URL.createObjectURL(archivo);
      return;
    }
    if (!this.detalle) return;
    const id = this.detalle.id;
    this.subiendoFoto = true;
    this.activos.subirFoto(id, archivo).subscribe({
      next: () => { this.subiendoFoto = false; this.toast.exito('Foto agregada'); if (id === this.detalle?.id) this.cargarFotos(id); },
      error: e => { this.subiendoFoto = false; this.toast.error(mensajeError(e, 'No se pudo subir la foto')); }
    });
  }

  async eliminarFoto(foto: ActivoFoto): Promise<void> {
    const id = this.detalle?.id;
    const ok = await this.confirmService.confirmar({ titulo: 'Eliminar foto', mensaje: `Se eliminará ${foto.nombre}.`, textoConfirmar: 'Eliminar', peligroso: true });
    if (!ok || !id || id !== this.detalle?.id) return;
    this.activos.eliminarFoto(foto.id).subscribe({
      next: () => { this.toast.exito('Foto eliminada'); if (id === this.detalle?.id) this.cargarFotos(id); },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  codigoBarras(activo: ActivoFijo | null = this.detalle): void {
    if (!activo) return;
    if (!this.pdf.etiquetaCodigoBarras(activo)) {
      this.toast.advertencia('Ese código tiene caracteres que Code 39 no admite (por ejemplo la Ñ). Use la etiqueta QR.');
    }
  }

  volverAlListado(): void {
    this.cargaFicha?.unsubscribe();
    this.liberarFotos();
    this.vista = 'listado';
    this.accion = null;
    this.detalle = null;
    this.editandoId = null;
    this.buscar(this.filtros.pagina || 1);
  }

  // ── Alta y edición ───────────────────────────────────────────
  nuevo(): void {
    this.cargaFicha?.unsubscribe();
    this.quitarArchivo();
    this.form = FORM_VACIO();
    this.editandoId = null;
    this.vista = 'formulario';
  }

  editar(): void {
    const d = this.detalle;
    if (!d || this.guardando) return;
    this.quitarArchivo();
    this.form = {
      codigo: d.codigo, nombre: d.nombre, marca: d.marca ?? '', modelo: d.modelo ?? '', serie: d.serie ?? '',
      calidad: d.calidad, descripcion: d.descripcion ?? '', categoriaId: d.categoriaId, zonaId: d.zonaId
    };
    this.editandoId = d.id;
    this.vista = 'formulario';
  }

  cancelarFormulario(): void {
    this.quitarArchivo();
    if (this.editandoId && this.detalle) { this.vista = 'ficha'; } else { this.vista = 'listado'; }
    this.editandoId = null;
  }

  async guardar(): Promise<void> {
    if (this.guardando) return;
    const f = this.form;
    if (!f.codigo?.trim() || !f.nombre?.trim() || !f.categoriaId || !f.zonaId) {
      this.toast.advertencia('Código, nombre, categoría y zona son obligatorios');
      return;
    }
    this.guardando = true;
    const archivo = this.archivoFormulario;
    try {
      const { custodioId, ...datos } = f;
      const r = this.editandoId
        ? { activo: await firstValueFrom(this.activos.actualizar(this.editandoId, datos)), advertencia: null }
        : await firstValueFrom(this.activos.crear(f));
      let aviso = r.advertencia || '';
      if (archivo) {
        try {
          await firstValueFrom(this.activos.subirFoto(r.activo.id, archivo));
        } catch (e) {
          aviso += ' Activo guardado. ' + mensajeError(e, 'No se pudo subir la foto.') + ' Reintente desde la ficha.';
        }
      }
      if (aviso) this.toast.advertencia(aviso);
      else this.toast.exito(this.editandoId ? 'Activo actualizado' : 'Activo registrado');
      this.quitarArchivo();
      this.volverAlListado();
      this.cargarDetalle(r.activo.id);
    } catch (e) {
      this.toast.error(mensajeError(e));
    } finally {
      this.guardando = false;
    }
  }

  async eliminar(): Promise<void> {
    if (!this.detalle || this.guardando) return;
    const id = this.detalle.id;
    const ok = await this.confirmService.confirmar({
      titulo: 'Eliminar activo',
      mensaje: `Se eliminará ${this.detalle.codigo}. Sólo es posible si no tiene historial.`,
      textoConfirmar: 'Eliminar', peligroso: true
    });
    if (!ok || this.guardando) return;
    this.guardando = true;
    this.activos.eliminar(id).subscribe({
      next: () => { this.guardando = false; this.seleccion.delete(id); this.toast.exito('Activo eliminado'); this.volverAlListado(); },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  // ── Acciones sobre la ficha ──────────────────────────────────
  abrirAccion(a: Accion): void {
    if (this.guardando) return;
    if (a === 'salida') this.salida = { motivo: 'MANTENIMIENTO', destino: '', fechaRetornoEstimada: '', observaciones: '' };
    if (a === 'baja') this.motivoBaja = '';
    if (a === 'asignar' && this.accion !== a) {
      if (!this.puedeAsignar) {
        this.toast.advertencia('El estado del activo no permite asignarlo.');
        return;
      }
      this.asignar = { custodioId: null, tipo: 'TRANSFERENCIA', observaciones: '' };
    }
    this.accion = this.accion === a ? null : a;
  }

  confirmarAsignacion(): void {
    const antes = this.detalle;
    if (this.guardando || !antes || !this.puedeAsignarActivo(antes)) return;
    if (!this.asignar.custodioId) { this.toast.advertencia('Elija un custodio'); return; }
    const destino = this.catalogo?.custodios.find(c => c.id === this.asignar.custodioId) ?? null;
    const { tipo, observaciones } = this.asignar;
    this.guardando = true;
    this.activos.asignar(antes.id, { custodioId: this.asignar.custodioId, tipo, observaciones }).subscribe({
      next: r => {
        this.guardando = false;
        this.asignar = { custodioId: null, tipo: 'TRANSFERENCIA', observaciones: '' };
        if (r.advertencia) this.toast.advertencia(r.advertencia);
        this.toast.exito(r.devolucion ? 'Asignación registrada: el activo volvió antes a Activos Fijos' : 'Asignación registrada');
        // Las actas salen al hacer la asignación: devolución del custodio anterior (si la hubo) + asignación al nuevo.
        if (destino) {
          const devoluciones = r.devolucion ? actasDeDevolucion([r.devolucion], new Map([[antes.id, antes]]), { observaciones }) : [];
          const abrir = () => this.pdf.actasDeMovimiento(devoluciones, { custodio: destino, activos: [{ ...antes, fechaAsignacion: null }], opciones: { tipo, observaciones } }, `actas_${antes.codigo}.pdf`);
          this.ultimoMovimiento = { activoId: antes.id, abrir };
          abrir();
        }
        this.cargarDetalle(antes.id);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  /** Devuelve el activo al encargado de Activos Fijos y abre el acta de devolución. */
  async devolverActivo(a: Pick<ActivoFijo, 'id' | 'codigo' | 'estado' | 'custodio'> & ActivoParaActa): Promise<void> {
    const quien = a.custodio?.nombreCompleto ?? 'su custodio actual';
    const ok = await this.confirmService.confirmar({
      titulo: 'Devolver a Activos Fijos',
      mensaje: `${a.codigo} dejará de estar a cargo de ${quien} y pasará al encargado de Activos Fijos. Se generará el acta de devolución.`,
      textoConfirmar: 'Devolver'
    });
    if (!ok) return;
    this.activos.devolver(a.id).subscribe({
      next: r => {
        this.toast.exito('Activo devuelto a Activos Fijos');
        const actas = r.devolucion ? actasDeDevolucion([r.devolucion], new Map([[a.id, a]])) : [];
        const abrir = () => this.pdf.actasDeMovimiento(actas, null, `devolucion_${a.codigo}.pdf`);
        this.ultimoMovimiento = { activoId: a.id, abrir };
        abrir();
        if (this.vista === 'ficha' && this.detalle?.id === a.id) this.cargarDetalle(a.id); else this.buscar(this.filtros.pagina || 1);
      },
      error: e => this.toast.error(mensajeError(e))
    });
  }

  /** Reimprime el acta de UN movimiento del historial (la de ese momento, no una inventada ahora). */
  reimprimirActa(m: ActivoAsignacion): void {
    const d = this.detalle;
    if (!d || !m.custodio) return;
    const activo = { ...d, fechaAsignacion: m.fechaAsignacion };
    if (m.tipo === 'DEVOLUCION') {
      const anterior = m.custodioAnterior ?? '';
      const corte = anterior.lastIndexOf(' - ');
      this.pdf.actaDevolucion({
        activos: [activo], custodioAnterior: corte > 0 ? anterior.slice(0, corte) : anterior || null,
        area: corte > 0 ? anterior.slice(corte + 3) : null, encargado: m.custodio.nombreCompleto,
        tipo: 'ASIGNACION', fecha: m.fechaAsignacion, observaciones: m.observaciones
      });
    } else {
      this.pdf.actaAsignacion(m.custodio, [activo], { tipo: m.tipo, fecha: m.fechaAsignacion, observaciones: m.observaciones });
    }
  }

  confirmarSalida(): void {
    const activo = this.detalle;
    if (!activo || this.guardando) return;
    if (!this.salida.destino.trim()) { this.toast.advertencia('Indique el destino'); return; }
    this.guardando = true;
    this.activos.registrarSalida(activo.id, {
      motivo: this.salida.motivo,
      destino: this.salida.destino,
      fechaRetornoEstimada: this.salida.fechaRetornoEstimada || null,
      observaciones: this.salida.observaciones
    }).subscribe({
      next: salida => {
        this.guardando = false;
        this.toast.exito('Salida registrada');
        this.salida = { motivo: 'MANTENIMIENTO', destino: '', fechaRetornoEstimada: '', observaciones: '' };
        this.cargarDetalle(activo.id);
        this.pdf.comprobanteSalida(salida, activo, activo.custodio);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  registrarRetorno(salidaId: number): void {
    if (!this.detalle || this.guardando) return;
    const id = this.detalle.id;
    this.guardando = true;
    this.activos.registrarRetorno(salidaId).subscribe({
      next: () => { this.guardando = false; this.toast.exito('Retorno registrado'); this.cargarDetalle(id); },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  async confirmarBaja(): Promise<void> {
    if (!this.detalle || this.guardando) return;
    const id = this.detalle.id;
    const ok = await this.confirmService.confirmar({
      titulo: 'Dar de baja',
      mensaje: `${this.detalle.codigo} pasará a estado BAJA y ya no podrá asignarse ni editarse.`,
      textoConfirmar: 'Dar de baja', peligroso: true
    });
    if (!ok || this.guardando) return;
    this.guardando = true;
    this.activos.darDeBaja(id, this.motivoBaja).subscribe({
      next: activo => {
        this.guardando = false;
        this.toast.exito('Activo dado de baja');
        this.motivoBaja = '';
        this.cargarDetalle(id);
        this.pdf.actaBaja(activo);
      },
      error: e => { this.guardando = false; this.toast.error(mensajeError(e)); }
    });
  }

  etiquetaQr(soloCodigo = true): void {
    if (this.detalle) this.pdf.etiquetaQr(this.detalle, soloCodigo);
  }

  actaBaja(): void {
    if (this.detalle) this.pdf.actaBaja(this.detalle);
  }

  historialPdf(): void {
    if (this.detalle) this.pdf.historialActivo(this.detalle, this.detalle.asignaciones);
  }

  comprobanteSalida(s: ActivoDetalle['salidas'][number]): void {
    if (this.detalle) this.pdf.comprobanteSalida(s, this.detalle, s.activo?.custodio ?? null);
  }

  get puedeAsignar(): boolean { return !!this.detalle && this.puedeAsignarActivo(this.detalle); }
  get puedeSalir(): boolean { return this.puedeAsignar; }
  /** Se puede devolver si tiene custodio vigente que no sea ya de Activos Fijos. */
  get puedeDevolver(): boolean {
    return this.puedeAsignar && !!this.detalle?.custodio && (this.detalle.custodio.area ?? '').trim().toUpperCase() !== 'ACTIVOS FIJOS';
  }
  get puedeEditar(): boolean { return !!this.detalle && this.detalle.estado !== 'BAJA'; }
  get salidaAbierta() { return this.detalle?.salidas.find(s => s.abierta) ?? null; }
  calidades: CalidadActivo[] = ['BUENO', 'REGULAR', 'MALO'];
}
