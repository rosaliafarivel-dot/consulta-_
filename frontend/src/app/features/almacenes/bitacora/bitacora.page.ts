import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import { Almacen, EventoBitacora, FiltrosBitacoraDisponibles } from '../../../core/models/almacen.model';

const ETIQUETAS: Record<string, string> = {
  'ingreso.crear': 'Ingreso creado', 'ingreso.confirmar': 'Ingreso confirmado', 'ingreso.anular': 'Ingreso anulado',
  'ingreso.linea_agregar': 'Línea de ingreso agregada', 'ingreso.linea_eliminar': 'Línea de ingreso eliminada',
  'remision.crear': 'Remisión creada', 'remision.confirmar': 'Remisión confirmada', 'remision.anular': 'Remisión anulada',
  'remision.linea_agregar': 'Línea de remisión agregada', 'remision.linea_eliminar': 'Línea de remisión eliminada',
  'transferencia.crear': 'Transferencia creada', 'transferencia.despachar': 'Transferencia despachada',
  'transferencia.recibir': 'Transferencia recibida', 'transferencia.anular': 'Transferencia anulada',
  'baja.crear': 'Baja de stock', 'inventario.abrir': 'Inventario abierto', 'inventario.conteo': 'Conteo guardado',
  'inventario.cerrar': 'Inventario cerrado', 'inventario.anular': 'Inventario anulado', 'stock.ajuste': 'Ajuste de lote',
  'stock.minimo_guardar': 'Mínimo definido', 'stock.minimo_eliminar': 'Mínimo eliminado',
  'proveedor.crear': 'Proveedor creado', 'proveedor.actualizar': 'Proveedor actualizado', 'almacen.crear': 'Almacén creado',
  'medicamento.crear': 'Medicamento creado', 'medicamento.actualizar': 'Medicamento actualizado', 'medicamento.eliminar': 'Medicamento eliminado',
  'migracion.nsiaf': 'Migración del sistema anterior'
};

@Component({
  standalone: false,
  selector: 'app-bitacora-almacen',
  templateUrl: './bitacora.page.html',
  styleUrls: ['./bitacora.page.scss']
})
export class BitacoraPage implements OnInit {
  cargando = true;
  exportando = false;
  eventos: EventoBitacora[] = [];
  total = 0;
  pagina = 1;
  paginas = 1;
  readonly tamano = 50;

  almacenes: Almacen[] = [];
  disponibles: FiltrosBitacoraDisponibles = { acciones: [], entidades: [], usuarios: [], origenes: [] };
  abierto: number | null = null;

  f = {
    desde: '', hasta: '', q: '', usuario: 'todos', accion: 'todos', entidad: 'todos', origen: 'todos', almacenId: 'todos' as number | 'todos',
    documento: '', entidadId: null as number | null
  };

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private pdf: AlmacenPdfService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    // Llegada desde el «Historial» de un documento: ?entidad=transferencia&entidadId=12 o ?documento=TRF-...
    const q = this.route.snapshot.queryParamMap;
    if (q.get('entidad')) this.f.entidad = q.get('entidad')!;
    if (q.get('entidadId')) this.f.entidadId = Number(q.get('entidadId'));
    if (q.get('documento')) this.f.documento = q.get('documento')!;
    this.almacenService.listarAlmacenes().subscribe(a => (this.almacenes = a));
    this.almacenService.filtrosBitacora().subscribe({ next: d => (this.disponibles = d), error: () => undefined });
    this.consultar(1);
  }

  private filtrosApi(pagina: number, tamano: number) {
    const v = <T>(x: T | 'todos'): T | undefined => (x === 'todos' || x === '' ? undefined : x);
    return {
      desde: this.f.desde || undefined, hasta: this.f.hasta || undefined, q: this.f.q.trim() || undefined,
      usuario: v(this.f.usuario), accion: v(this.f.accion), entidad: v(this.f.entidad), origen: v(this.f.origen),
      almacenId: v(this.f.almacenId), documento: this.f.documento.trim() || undefined, entidadId: this.f.entidadId ?? undefined,
      pagina, tamano
    };
  }

  consultar(pagina = 1): void {
    this.cargando = true;
    this.abierto = null;
    this.almacenService.listarBitacora(this.filtrosApi(pagina, this.tamano)).subscribe({
      next: r => { this.eventos = r.data; this.total = r.total; this.pagina = r.pagina; this.paginas = r.paginas; this.cargando = false; },
      error: err => { this.cargando = false; this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la bitácora'); }
    });
  }

  limpiar(): void {
    this.f = { desde: '', hasta: '', q: '', usuario: 'todos', accion: 'todos', entidad: 'todos', origen: 'todos', almacenId: 'todos', documento: '', entidadId: null };
    this.consultar(1);
  }

  verDocumento(e: EventoBitacora): void {
    if (!e.bta_documento) return;
    this.f.documento = e.bta_documento;
    this.f.entidadId = null;
    this.consultar(1);
  }

  alternar(e: EventoBitacora): void { this.abierto = this.abierto === e.bta_id ? null : e.bta_id; }

  get hayFiltros(): boolean {
    const f = this.f;
    return !!(f.desde || f.hasta || f.q || f.documento || f.entidadId || [f.usuario, f.accion, f.entidad, f.origen, f.almacenId].some(x => x !== 'todos'));
  }

  etiqueta(accion: string): string { return ETIQUETAS[accion] ?? accion; }

  tono(accion: string): 'success' | 'warning' | 'danger' | 'info' | 'neutral' {
    const verbo = accion.split('.').pop() ?? '';
    if (['anular', 'eliminar', 'minimo_eliminar', 'linea_eliminar'].includes(verbo)) return 'danger';
    if (['confirmar', 'cerrar', 'recibir'].includes(verbo)) return 'success';
    if (['crear', 'abrir', 'despachar', 'nsiaf'].includes(verbo)) return 'info';
    if (['ajuste', 'actualizar', 'conteo', 'minimo_guardar', 'linea_agregar', 'baja'].includes(verbo) || accion === 'baja.crear') return 'warning';
    return 'neutral';
  }

  exportarCsv(): void {
    this.exportando = true;
    this.almacenService.listarBitacora(this.filtrosApi(1, 5000)).subscribe({
      next: r => {
        this.exportando = false;
        if (r.total > r.data.length) this.toastService.advertencia(`Se exportaron los ${r.data.length} más recientes de ${r.total}. Acota el rango de fechas para el resto.`);
        this.pdf.descargarCsv('bitacora-almacenes', [
          ['Fecha', 'Usuario', 'Acción', 'Documento', 'Resumen', 'Origen', 'IP', 'Detalle (JSON)'],
          ...r.data.map(e => [new Date(e.bta_fecha).toLocaleString('es-BO'), e.bta_usuario, this.etiqueta(e.bta_accion), e.bta_documento, e.bta_resumen, e.bta_origen === 'nsiaf' ? 'sistema anterior' : 'INTEGRA', e.bta_ip, e.bta_datos ? JSON.stringify(e.bta_datos) : ''])
        ]);
      },
      error: () => { this.exportando = false; this.toastService.error('No se pudo exportar la bitácora'); }
    });
  }
}
