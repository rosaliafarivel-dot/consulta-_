import { Component, OnInit } from '@angular/core';
import { FarmadocService } from '../../../core/services/farmadoc.service';
import { ToastService } from '../../../shared/services/toast.service';
import { Dashboard, FarmadocDepartamento } from '../../../core/models/farmadoc.model';
import { aniosDisponibles, descargarBlob, ESTADO_ENVIO, OPCIONES_MES } from '../farmadoc.util';

@Component({
  standalone: false,
  selector: 'app-farmadoc-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardFarmadocPage implements OnInit {
  readonly meses = OPCIONES_MES;
  readonly anios = aniosDisponibles();
  readonly estados = ESTADO_ENVIO;

  cargando = true;
  exportando = false;
  datos: Dashboard | null = null;
  departamentos: FarmadocDepartamento[] = [];

  mes = new Date().getMonth() + 1;
  anio = new Date().getFullYear();
  departamentoId: number | null = null;

  constructor(private farmadoc: FarmadocService, private toast: ToastService) {}

  ngOnInit(): void {
    this.farmadoc.listarDepartamentos().subscribe({ next: d => (this.departamentos = d.filter(x => x.fdd_activo)), error: () => {} });
    this.recargar();
  }

  recargar(): void {
    this.cargando = true;
    this.farmadoc.dashboard({ mes: this.mes, anio: this.anio, departamentoId: this.departamentoId }).subscribe({
      next: d => { this.datos = d; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(FarmadocService.mensajeError(e)); }
    });
  }

  exportar(): void {
    this.exportando = true;
    this.farmadoc.exportarCsv({ mes: this.mes, anio: this.anio, departamentoId: this.departamentoId }).subscribe({
      next: blob => { this.exportando = false; descargarBlob(blob, `reporte_validados_${this.anio}_${this.mes}.csv`); },
      error: e => { this.exportando = false; this.toast.error(FarmadocService.mensajeError(e, 'No se pudo exportar el reporte.')); }
    });
  }
}
