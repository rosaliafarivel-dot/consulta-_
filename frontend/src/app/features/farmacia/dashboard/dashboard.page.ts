import { Component, OnDestroy, OnInit } from '@angular/core';
import { Subscription } from 'rxjs';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Dashboard, DashboardDepartamento, DashboardSucursal, EstadoEnvio, FarmadocDepartamento } from '../../../core/models/farmadoc.model';
import { aniosDisponibles, descargarBlob, ESTADO_ENVIO, OPCIONES_MES } from '../farmadoc.util';

@Component({
  standalone: false,
  selector: 'app-farmadoc-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardFarmadocPage implements OnInit, OnDestroy {
  readonly meses = OPCIONES_MES;
  readonly anios = aniosDisponibles();
  readonly estados = ESTADO_ENVIO;
  readonly indicadores: ReadonlyArray<{ estado: EstadoEnvio; etiqueta: string }> = [
    { estado: 'enviado', etiqueta: 'Enviadas' },
    { estado: 'pendiente', etiqueta: 'Pendientes' },
    { estado: 'atrasado', etiqueta: 'Atrasadas' }
  ];
  readonly porPagina = 10;

  cargando = true;
  errorCarga = false;
  exportando = false;
  datos: Dashboard | null = null;
  departamentos: FarmadocDepartamento[] = [];
  resumenDepartamentos: DashboardDepartamento[] = [];
  sucursalesFiltradas: DashboardSucursal[] = [];
  totales: Record<EstadoEnvio, number> = { enviado: 0, pendiente: 0, atrasado: 0 };
  totalSucursales = 0;
  filtroSucursal = '';
  estadoActivo: EstadoEnvio | null = null;
  paginaDepartamentos = 1;
  paginaSucursales = 1;
  private carga?: Subscription;

  mes = new Date().getMonth() + 1;
  anio = new Date().getFullYear();
  departamentoId: number | null = null;

  constructor(private farmadoc: FarmadocService, private toast: ToastService) {}

  ngOnInit(): void {
    this.farmadoc.listarDepartamentos().subscribe({ next: d => (this.departamentos = d.filter(x => x.fdd_activo)), error: () => {} });
    this.recargar();
  }

  ngOnDestroy(): void { this.carga?.unsubscribe(); }

  recargar(): void {
    this.carga?.unsubscribe();
    this.cargando = true;
    this.errorCarga = false;
    const departamentoId = this.departamentoId;
    this.carga = this.farmadoc.dashboard({ mes: this.mes, anio: this.anio, departamentoId }).subscribe({
      next: datos => {
        this.datos = datos;
        this.totales = departamentoId === null ? datos.totales : datos.detalle_departamento;
        this.totalSucursales = this.totales.enviado + this.totales.pendiente + this.totales.atrasado;
        this.resumenDepartamentos = departamentoId === null
          ? datos.departamentos
          : datos.departamentos.filter(d => d.fdd_id === departamentoId);
        this.paginaDepartamentos = 1;
        this.filtrarSucursales();
        this.cargando = false;
      },
      error: e => {
        this.datos = null;
        this.cargando = false;
        this.errorCarga = true;
        this.toast.error(FarmadocService.mensajeError(e));
      }
    });
  }

  cambiarEstado(estado: EstadoEnvio): void {
    this.estadoActivo = this.estadoActivo === estado ? null : estado;
    this.filtrarSucursales();
  }

  buscarSucursal(termino: string): void {
    this.filtroSucursal = termino;
    this.filtrarSucursales();
  }

  private filtrarSucursales(): void {
    const palabras = this.normalizar(this.filtroSucursal).split(/\s+/).filter(Boolean);
    this.paginaSucursales = 1;
    this.sucursalesFiltradas = (this.datos?.sucursales ?? []).filter(s => {
      if (this.estadoActivo && s.estado !== this.estadoActivo) return false;
      const texto = this.normalizar(`${s.fds_nombre} ${s.fdd_nombre ?? ''}`);
      return palabras.every(palabra => texto.includes(palabra));
    });
  }

  private normalizar(texto: string): string {
    return texto.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  }

  exportar(): void {
    if (this.exportando) return;
    const { mes, anio, departamentoId } = this;
    this.exportando = true;
    this.farmadoc.exportarCsv({ mes, anio, departamentoId }).subscribe({
      next: blob => { this.exportando = false; descargarBlob(blob, `reporte_validados_${anio}_${mes}.csv`); },
      error: e => { this.exportando = false; this.toast.error(FarmadocService.mensajeError(e, 'No se pudo exportar el reporte.')); }
    });
  }
}
