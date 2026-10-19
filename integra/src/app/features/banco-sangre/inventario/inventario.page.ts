import { Component, OnInit } from '@angular/core';
import { BancoSangreService, Componente, DonanteSangre, TipoSangre, UnidadSangre } from '../../../core/services/banco-sangre.service';
import { GRUPOS_SANGUINEOS } from '../../../core/utils/sangre.util';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  tipoSangre: 'O+' as TipoSangre,
  componente: 'sangre_total' as Componente,
  donanteId: null as number | null,
  fechaExtraccion: new Date().toISOString().slice(0, 10),
  fechaVencimiento: ''
};

@Component({
  standalone: false,
  selector: 'app-banco-sangre-inventario',
  templateUrl: './inventario.page.html',
  styleUrls: ['./inventario.page.scss']
})
export class InventarioPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';

  readonly tiposSangre = GRUPOS_SANGUINEOS;
  componentes: { valor: Componente; etiqueta: string }[] = [
    { valor: 'sangre_total', etiqueta: 'Sangre total' },
    { valor: 'plasma', etiqueta: 'Plasma' },
    { valor: 'plaquetas', etiqueta: 'Plaquetas' },
    { valor: 'globulos_rojos', etiqueta: 'Glóbulos rojos' }
  ];

  unidades: UnidadSangre[] = [];
  donantes: DonanteSangre[] = [];
  filasFiltradas: UnidadSangre[] = [];
  filtroTipo: TipoSangre | 'todos' = 'todos';
  filtroEstado: UnidadSangre['uds_estado'] | 'todos' = 'todos';

  form = { ...FORM_VACIO };

  constructor(
    private bancoSangreService: BancoSangreService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.bancoSangreService.listarDonantes().subscribe(lista => this.donantes = lista);
  }

  private cargar(): void {
    this.cargando = true;
    this.bancoSangreService.listarUnidades().subscribe({
      next: lista => {
        this.unidades = lista;
        this.aplicarFiltro();
        this.cargando = false;
      },
      error: () => {
        this.toastService.error('No se pudo cargar el inventario de unidades');
        this.cargando = false;
      }
    });
  }

  aplicarFiltro(): void {
    this.filasFiltradas = this.unidades.filter(u => {
      const coincideTipo = this.filtroTipo === 'todos' || u.uds_tipo_sangre === this.filtroTipo;
      const coincideEstado = this.filtroEstado === 'todos' || u.uds_estado === this.filtroEstado;
      return coincideTipo && coincideEstado;
    });
  }

  nombreDonante(id: number | null): string {
    if (!id) { return '—'; }
    return this.donantes.find(d => d.dsg_id === id)?.dsg_nombre ?? '—';
  }

  etiquetaComponente(valor: Componente): string {
    return this.componentes.find(c => c.valor === valor)?.etiqueta ?? valor;
  }

  claseEstado(estado: UnidadSangre['uds_estado']): string {
    switch (estado) {
      case 'disponible': return 'estado-success';
      case 'reservada': return 'estado-warning';
      case 'transfundida': return 'estado-primary';
      case 'descartada': return 'estado-danger';
      default: return '';
    }
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO, fechaExtraccion: new Date().toISOString().slice(0, 10), fechaVencimiento: '' };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.tipoSangre || !this.form.componente || !this.form.fechaExtraccion || !this.form.fechaVencimiento) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.bancoSangreService.ingresarUnidad({
      tipoSangre: this.form.tipoSangre,
      componente: this.form.componente,
      donanteId: this.form.donanteId,
      fechaExtraccion: this.form.fechaExtraccion,
      fechaVencimiento: this.form.fechaVencimiento
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Unidad ingresada correctamente');
        this.cargar();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo ingresar la unidad');
      }
    });
  }

  descartar(u: UnidadSangre): void {
    if (u.uds_estado === 'transfundida' || u.uds_estado === 'descartada') {
      return;
    }
    this.bancoSangreService.descartarUnidad(u.uds_id, 'Descarte manual desde inventario').subscribe({
      next: () => {
        this.toastService.exito('Unidad descartada');
        this.cargar();
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo descartar la unidad')
    });
  }

  cancelar(): void {
    this.vista = 'listado';
  }
}
