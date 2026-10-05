import { Component, OnInit } from '@angular/core';
import { CafeteriaService } from '../../../core/services/cafeteria.service';
import { ToastService } from '../../../shared/services/toast.service';
import { CafArticulo, CafPromocion } from '../../../core/models/cafeteria.model';

@Component({
  standalone: false,
  selector: 'app-promociones-caf',
  templateUrl: './promociones.page.html',
  styleUrls: ['./promociones.page.scss']
})
export class PromocionesCafPage implements OnInit {
  cargando = true;
  promociones: CafPromocion[] = [];
  articulos: CafArticulo[] = [];

  formVisible = false;
  editandoId: number | null = null;
  guardando = false;
  form = this.vacio();

  constructor(private cafService: CafeteriaService, private toast: ToastService) {}

  ngOnInit(): void {
    this.cafService.listarArticulos().subscribe(a => this.articulos = a);
    this.recargar();
  }

  private vacio() {
    return {
      prm_nombre: '', prm_tipo: 'porcentaje' as 'porcentaje' | 'monto_fijo', prm_valor: null as number | null,
      prm_articulo_id: null as number | null, prm_monto_minimo_compra: null as number | null,
      prm_solo_clientes_frecuentes: false, prm_fecha_inicio: '', prm_fecha_fin: ''
    };
  }

  recargar(): void {
    this.cargando = true;
    this.cafService.listarPromociones().subscribe({
      next: p => { this.promociones = p; this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudieron cargar las promociones'); }
    });
  }

  nombreArticulo(id: number | null): string {
    return id === null ? 'Todo el carrito' : (this.articulos.find(a => a.art_id === id)?.art_nombre ?? `#${id}`);
  }

  /** Vigencia respecto a hoy (AAAA-MM-DD en hora local del navegador). */
  estado(p: CafPromocion): { texto: string; tono: 'success' | 'warning' | 'neutral' | 'info' } {
    const hoy = new Date().toLocaleDateString('en-CA');
    if (!p.prm_activo) { return { texto: 'Desactivada', tono: 'neutral' }; }
    if (p.prm_fecha_fin < hoy) { return { texto: 'Vencida', tono: 'warning' }; }
    if (p.prm_fecha_inicio > hoy) { return { texto: 'Programada', tono: 'info' }; }
    return { texto: 'Vigente', tono: 'success' };
  }

  nueva(): void { this.editandoId = null; this.form = this.vacio(); this.formVisible = true; }

  editar(p: CafPromocion): void {
    this.editandoId = p.prm_id;
    this.form = {
      prm_nombre: p.prm_nombre, prm_tipo: p.prm_tipo, prm_valor: Number(p.prm_valor), prm_articulo_id: p.prm_articulo_id,
      prm_monto_minimo_compra: p.prm_monto_minimo_compra ? Number(p.prm_monto_minimo_compra) : null,
      prm_solo_clientes_frecuentes: p.prm_solo_clientes_frecuentes,
      prm_fecha_inicio: p.prm_fecha_inicio, prm_fecha_fin: p.prm_fecha_fin
    };
    this.formVisible = true;
  }

  guardar(): void {
    const f = this.form;
    if (!f.prm_nombre.trim()) { this.toast.advertencia('El nombre es obligatorio'); return; }
    if (f.prm_valor === null || Number(f.prm_valor) <= 0) { this.toast.advertencia('El valor debe ser mayor que 0'); return; }
    if (f.prm_tipo === 'porcentaje' && Number(f.prm_valor) > 100) { this.toast.advertencia('El porcentaje no puede superar 100'); return; }
    if (!f.prm_fecha_inicio || !f.prm_fecha_fin) { this.toast.advertencia('Indica las fechas de vigencia'); return; }
    if (f.prm_fecha_fin < f.prm_fecha_inicio) { this.toast.advertencia('La fecha fin no puede ser anterior al inicio'); return; }

    this.guardando = true;
    const datos = {
      prm_nombre: f.prm_nombre.trim(), prm_tipo: f.prm_tipo, prm_valor: String(f.prm_valor),
      prm_articulo_id: f.prm_articulo_id, prm_monto_minimo_compra: f.prm_monto_minimo_compra ? String(f.prm_monto_minimo_compra) : null,
      prm_solo_clientes_frecuentes: f.prm_solo_clientes_frecuentes,
      prm_fecha_inicio: f.prm_fecha_inicio, prm_fecha_fin: f.prm_fecha_fin
    };
    const peticion = this.editandoId ? this.cafService.editarPromocion(this.editandoId, datos) : this.cafService.crearPromocion(datos);
    peticion.subscribe({
      next: () => { this.guardando = false; this.toast.exito(this.editandoId ? 'Promoción actualizada' : 'Promoción creada'); this.formVisible = false; this.recargar(); },
      error: err => { this.guardando = false; this.toast.error(err?.error?.error?.message ?? 'No se pudo guardar la promoción'); }
    });
  }

  alternar(p: CafPromocion): void {
    this.cafService.alternarPromocion(p.prm_id, !p.prm_activo).subscribe({
      next: () => this.recargar(),
      error: err => this.toast.error(err?.error?.error?.message ?? 'No se pudo actualizar la promoción')
    });
  }
}
