import { Component, OnInit } from '@angular/core';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { FarmadocCategoria, FarmadocInsumo } from '../../../core/models/farmadoc.model';

interface FormInsumo { fdi_nombre: string; fdi_categoria_id: number | null; fdi_unidad_medida: string; fdi_stock_minimo: number | null; }
const VACIO: FormInsumo = { fdi_nombre: '', fdi_categoria_id: null, fdi_unidad_medida: '', fdi_stock_minimo: 0 };

@Component({
  standalone: false,
  selector: 'app-farmadoc-insumos',
  templateUrl: './insumos.page.html',
  styleUrls: ['./insumos.page.scss']
})
export class InsumosPage implements OnInit {
  cargando = true;
  guardando = false;
  insumos: FarmadocInsumo[] = [];
  categorias: FarmadocCategoria[] = [];
  editando: FarmadocInsumo | null = null;
  formVisible = false;
  form: FormInsumo = { ...VACIO };
  filtro = '';

  constructor(private farmadoc: FarmadocService, private toast: ToastService) {}

  ngOnInit(): void {
    this.farmadoc.listarCategorias().subscribe({ next: c => (this.categorias = c), error: () => {} });
    this.recargar();
  }

  get visibles(): FarmadocInsumo[] {
    const f = this.filtro.trim().toLowerCase();
    return f ? this.insumos.filter(i => `${i.fdi_nombre} ${i.fdi_categoria_nombre}`.toLowerCase().includes(f)) : this.insumos;
  }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.listarInsumos().subscribe({
      next: i => { this.insumos = i; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  nuevo(): void { this.editando = null; this.form = { ...VACIO }; this.formVisible = true; }
  editar(i: FarmadocInsumo): void {
    this.editando = i;
    this.form = { fdi_nombre: i.fdi_nombre, fdi_categoria_id: i.fdi_categoria_id, fdi_unidad_medida: i.fdi_unidad_medida, fdi_stock_minimo: i.fdi_stock_minimo };
    this.formVisible = true;
  }
  cancelar(): void { this.formVisible = false; }

  guardar(): void {
    this.guardando = true;
    const datos: any = { ...this.form };
    const op = this.editando ? this.farmadoc.editarInsumo(this.editando.fdi_id, datos) : this.farmadoc.crearInsumo(datos);
    op.subscribe({
      next: () => { this.guardando = false; this.formVisible = false; this.toast.exito('Insumo guardado.'); this.recargar(); },
      error: e => { this.guardando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }
}
