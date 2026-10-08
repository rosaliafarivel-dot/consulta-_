import { Component, OnInit } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Almacen, ResumenStock, TipoAlmacen } from '../../../core/models/almacen.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';

@Component({
  standalone: false,
  selector: 'app-gestion',
  templateUrl: './gestion.page.html',
  styleUrls: ['./gestion.page.scss']
})
export class GestionPage implements OnInit {
  cargando = true;
  vista: 'listado' | 'nuevo' = 'listado';

  almacenes: Almacen[] = [];
  resumen: ResumenStock | null = null;
  columnas: ColumnaTabla[] = [
    { clave: 'alm_codigo',    titulo: 'Código' },
    { clave: 'alm_nombre',    titulo: 'Nombre' },
    { clave: 'alm_ubicacion', titulo: 'Ubicación' },
    { clave: 'alm_tipo_label', titulo: 'Tipo' },
    { clave: 'alm_estado',    titulo: 'Estado' }
  ];
  filas: Record<string, any>[] = [];

  readonly tiposAlmacen: { valor: TipoAlmacen; label: string }[] = [
    { valor: 'central',      label: 'Central' },
    { valor: 'enfermeria',   label: 'Enfermería' },
    { valor: 'quirofano',    label: 'Quirófano' },
    { valor: 'uti',          label: 'UTI' },
    { valor: 'ala',          label: 'Ala' },
    { valor: 'dispensacion', label: 'Dispensación' },
    { valor: 'publico',      label: 'Público' }
  ];

  form = {
    alm_codigo:    '',
    alm_nombre:    '',
    alm_ubicacion: '',
    alm_tipo:      'central' as TipoAlmacen,
    alm_activo:    true
  };

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService
  ) {}

  /** Lo que requiere atención ahora, con el lugar donde resolverlo. Vacío = todo en orden. */
  get alertas(): { texto: string; detalle: string; tono: 'danger' | 'warning' | 'primary'; icono: string; ruta: string }[] {
    const r = this.resumen;
    if (!r) return [];
    const a: { texto: string; detalle: string; tono: 'danger' | 'warning' | 'primary'; icono: string; ruta: string }[] = [];
    if (r.lotes_vencidos) a.push({ texto: `${r.lotes_vencidos} lote(s) vencido(s) con stock`, detalle: `${r.unidades_vencidas} unidades · valor ${r.valor_vencido.toFixed(2)}. No se pueden despachar: dalos de baja.`, tono: 'danger', icono: 'alert-circle-outline', ruta: '/almacenes/bajas' });
    if (r.lotes_por_vencer) a.push({ texto: `${r.lotes_por_vencer} lote(s) vencen en los próximos 90 días`, detalle: `${r.unidades_por_vencer} unidades · valor ${r.valor_por_vencer.toFixed(2)}`, tono: 'warning', icono: 'time-outline', ruta: '/almacenes/stock' });
    if (r.bajo_minimo) a.push({ texto: `${r.bajo_minimo} medicamento(s) bajo el stock mínimo`, detalle: 'Revisa la reposición sugerida', tono: 'warning', icono: 'trending-down-outline', ruta: '/almacenes/reposicion' });
    if (r.transferencias_en_transito) a.push({ texto: `${r.transferencias_en_transito} transferencia(s) en tránsito`, detalle: 'Pendientes de recibir en el destino', tono: 'primary', icono: 'swap-horizontal-outline', ruta: '/almacenes/transferencias' });
    return a;
  }

  ngOnInit(): void {
    this.almacenService.resumenStock().subscribe({ next: r => (this.resumen = r), error: () => (this.resumen = null) });
    this.almacenService.listarTodos().subscribe(lista => {
      this.almacenes = lista;
      this.filas = lista.map(a => ({
        ...a,
        alm_tipo_label: this.etiquetaTipo(a.alm_tipo),
        alm_estado: a.alm_activo ? 'Activo' : 'Inactivo'
      }));
      this.cargando = false;
    });
  }

  etiquetaTipo(tipo: TipoAlmacen): string {
    return this.tiposAlmacen.find(t => t.valor === tipo)?.label ?? tipo;
  }

  guardando = false;

  private refrescarFilas(): void {
    this.filas = this.almacenes.map(a => ({
      ...a,
      alm_tipo_label: this.etiquetaTipo(a.alm_tipo),
      alm_estado: a.alm_activo ? 'Activo' : 'Inactivo'
    }));
  }

  guardar(): void {
    if (!this.form.alm_codigo || !this.form.alm_nombre || !this.form.alm_ubicacion) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.almacenService.crearAlmacen(this.form).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Almacén registrado correctamente');
        this.almacenService.listarTodos().subscribe(lista => {
          this.almacenes = lista;
          this.refrescarFilas();
        });
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el almacén');
      }
    });
  }

  cancelar(): void {
    this.form = { alm_codigo: '', alm_nombre: '', alm_ubicacion: '', alm_tipo: 'central', alm_activo: true };
    this.vista = 'listado';
  }
}
