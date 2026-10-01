import { Component, OnInit } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Almacen, TipoAlmacen } from '../../../core/models/almacen.model';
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

  ngOnInit(): void {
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
