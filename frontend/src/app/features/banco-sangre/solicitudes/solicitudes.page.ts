import { Component, OnInit } from '@angular/core';
import { BancoSangreService, Componente, SolicitudTransfusion, TipoSangre } from '../../../core/services/banco-sangre.service';
import { GRUPOS_SANGUINEOS } from '../../../core/utils/sangre.util';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  ci: '',
  paciente: '',
  tipoSangreRequerido: 'O+' as TipoSangre,
  componenteRequerido: 'sangre_total' as Componente,
  cantidadUnidades: 1,
  urgente: false
};

const MENSAJES_ERROR: Record<string, string> = {
  sin_unidad_disponible: 'No hay unidades disponibles compatibles con esta solicitud. Ingresa más unidades al inventario e inténtalo de nuevo.',
  estado_invalido: 'La solicitud ya fue procesada por otra operación. Actualiza la lista.',
  sin_unidad_asignada: 'La solicitud no tiene una unidad asignada.'
};

@Component({
  standalone: false,
  selector: 'app-banco-sangre-solicitudes',
  templateUrl: './solicitudes.page.html',
  styleUrls: ['./solicitudes.page.scss']
})
export class SolicitudesPage implements OnInit {
  cargando = true;
  guardando = false;
  procesandoId: number | null = null;
  vista: 'listado' | 'nuevo' = 'listado';

  readonly tiposSangre = GRUPOS_SANGUINEOS;
  componentes: { valor: Componente; etiqueta: string }[] = [
    { valor: 'sangre_total', etiqueta: 'Sangre total' },
    { valor: 'plasma', etiqueta: 'Plasma' },
    { valor: 'plaquetas', etiqueta: 'Plaquetas' },
    { valor: 'globulos_rojos', etiqueta: 'Glóbulos rojos' }
  ];

  solicitudes: SolicitudTransfusion[] = [];
  filasFiltradas: SolicitudTransfusion[] = [];
  filtroEstado: SolicitudTransfusion['sot_estado'] | 'todos' = 'todos';

  form = { ...FORM_VACIO };

  constructor(
    private bancoSangreService: BancoSangreService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.bancoSangreService.listarSolicitudes().subscribe({
      next: lista => {
        this.solicitudes = lista;
        this.aplicarFiltro();
        this.cargando = false;
      },
      error: () => {
        this.toastService.error('No se pudo cargar la lista de solicitudes');
        this.cargando = false;
      }
    });
  }

  aplicarFiltro(): void {
    this.filasFiltradas = this.solicitudes.filter(s =>
      this.filtroEstado === 'todos' || s.sot_estado === this.filtroEstado
    );
  }

  etiquetaComponente(valor: Componente): string {
    return this.componentes.find(c => c.valor === valor)?.etiqueta ?? valor;
  }

  claseEstado(estado: SolicitudTransfusion['sot_estado']): string {
    switch (estado) {
      case 'pendiente': return 'estado-warning';
      case 'autorizada': return 'estado-primary';
      case 'transfundida': return 'estado-success';
      case 'cancelada': return 'estado-danger';
      default: return '';
    }
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.ci.trim() || !this.form.paciente.trim() || !this.form.tipoSangreRequerido || !this.form.componenteRequerido || this.form.cantidadUnidades < 1) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.bancoSangreService.crearSolicitud({
      ci: this.form.ci.trim(),
      paciente: this.form.paciente.trim(),
      tipoSangreRequerido: this.form.tipoSangreRequerido,
      componenteRequerido: this.form.componenteRequerido,
      cantidadUnidades: this.form.cantidadUnidades,
      urgente: this.form.urgente
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Solicitud de transfusión registrada');
        this.cargar();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(this.mensajeError(err));
      }
    });
  }

  autorizar(s: SolicitudTransfusion): void {
    this.procesandoId = s.sot_id;
    this.bancoSangreService.autorizarSolicitud(s.sot_id).subscribe({
      next: () => {
        this.procesandoId = null;
        this.toastService.exito('Solicitud autorizada: unidad reservada');
        this.cargar();
      },
      error: err => {
        this.procesandoId = null;
        this.toastService.error(this.mensajeError(err));
        this.cargar();
      }
    });
  }

  transfundir(s: SolicitudTransfusion): void {
    this.procesandoId = s.sot_id;
    this.bancoSangreService.transfundir(s.sot_id).subscribe({
      next: () => {
        this.procesandoId = null;
        this.toastService.exito('Transfusión registrada correctamente');
        this.cargar();
      },
      error: err => {
        this.procesandoId = null;
        this.toastService.error(this.mensajeError(err));
        this.cargar();
      }
    });
  }

  cancelarSolicitud(s: SolicitudTransfusion): void {
    this.procesandoId = s.sot_id;
    this.bancoSangreService.cancelarSolicitud(s.sot_id).subscribe({
      next: () => {
        this.procesandoId = null;
        this.toastService.exito('Solicitud cancelada');
        this.cargar();
      },
      error: err => {
        this.procesandoId = null;
        this.toastService.error(this.mensajeError(err));
        this.cargar();
      }
    });
  }

  private mensajeError(err: any): string {
    const codigo = err?.error?.error?.code;
    const mensaje = err?.error?.error?.message;
    return (codigo && MENSAJES_ERROR[codigo]) || mensaje || 'No se pudo completar la operación';
  }

  cancelar(): void {
    this.vista = 'listado';
  }
}
