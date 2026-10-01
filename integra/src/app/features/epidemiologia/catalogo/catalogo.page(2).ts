import { Component, OnInit } from '@angular/core';
import { EnfermedadNotificable, TipoNotificacion } from '../../../core/models/epidemiologia.model';
import { EpidemiologiaService } from '../../../core/services/epidemiologia.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  enn_codigo_cie10: '',
  enn_nombre: '',
  enn_tipo_notificacion: 'inmediata' as TipoNotificacion
};

@Component({
  standalone: false,
  selector: 'app-epidemiologia-catalogo',
  templateUrl: './catalogo.page.html',
  styleUrls: ['./catalogo.page.scss']
})
export class CatalogoEpidemiologiaPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' | 'editar' = 'listado';

  enfermedades: EnfermedadNotificable[] = [];
  terminoBusqueda = '';
  filasFiltradas: EnfermedadNotificable[] = [];
  seleccionada: EnfermedadNotificable | null = null;

  form = { ...FORM_VACIO };

  constructor(
    private epidemiologiaService: EpidemiologiaService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.epidemiologiaService.listarCatalogo().subscribe({
      next: lista => {
        this.enfermedades = lista;
        this.filtrar();
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar el catálogo de enfermedades notificables');
      }
    });
  }

  filtrar(evento?: Event): void {
    if (evento) {
      this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    }
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.enfermedades.filter(e =>
      !t || e.enn_nombre.toLowerCase().includes(t) || e.enn_codigo_cie10.toLowerCase().includes(t)
    );
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.seleccionada = null;
    this.vista = 'nuevo';
  }

  abrirEditar(e: EnfermedadNotificable): void {
    this.seleccionada = e;
    this.form = {
      enn_codigo_cie10: e.enn_codigo_cie10,
      enn_nombre: e.enn_nombre,
      enn_tipo_notificacion: e.enn_tipo_notificacion
    };
    this.vista = 'editar';
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionada = null;
  }

  guardar(): void {
    if (!this.form.enn_codigo_cie10 || !this.form.enn_nombre || !this.form.enn_tipo_notificacion) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    const datos = {
      codigoCie10: this.form.enn_codigo_cie10,
      nombre: this.form.enn_nombre,
      tipoNotificacion: this.form.enn_tipo_notificacion
    };

    const obs = this.vista === 'editar' && this.seleccionada
      ? this.epidemiologiaService.actualizarEnfermedad(this.seleccionada.enn_id, datos)
      : this.epidemiologiaService.crearEnfermedad(datos);

    obs.subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito(this.vista === 'editar' ? 'Enfermedad actualizada correctamente' : 'Enfermedad registrada correctamente');
        this.cargar();
        this.volver();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la enfermedad notificable');
      }
    });
  }

  cambiarActivo(e: EnfermedadNotificable): void {
    this.epidemiologiaService.actualizarEnfermedad(e.enn_id, { activo: !e.enn_activo }).subscribe({
      next: () => {
        this.toastService.exito(e.enn_activo ? 'Enfermedad desactivada' : 'Enfermedad activada');
        this.cargar();
      },
      error: () => this.toastService.error('No se pudo actualizar el estado de la enfermedad')
    });
  }
}
