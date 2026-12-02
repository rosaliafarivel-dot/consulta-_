import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AccionTabla, ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedReporteIngreso, AlmMedReporteSalida } from '../../../../core/models/almacen-medicamentos.model';

@Component({
  standalone: false,
  selector: 'app-alm-med-reportes',
  templateUrl: './reportes.page.html',
  styleUrls: ['./reportes.page.scss'],
})
export class ReportesPage implements OnInit {
  pestana: 'ingresos' | 'salidas' = 'ingresos';
  buscar = '';
  ingresos: AlmMedReporteIngreso[] = [];
  salidas: AlmMedReporteSalida[] = [];

  columnasIngresos: ColumnaTabla[] = [
    { clave: 'numeroNota', titulo: 'N.º Nota' },
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'proveedor', titulo: 'Proveedor' },
    { clave: 'tipoIngreso', titulo: 'Tipo' },
    { clave: 'estadoTexto', titulo: 'Estado' },
  ];

  columnasSalidas: ColumnaTabla[] = [
    { clave: 'numeroSalidaFmt', titulo: 'N.º Salida' },
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'destino', titulo: 'Unidad Destino' },
    { clave: 'numeroPedido', titulo: 'Pedido' },
    { clave: 'estadoTexto', titulo: 'Estado' },
  ];

  accionesNota: AccionTabla[] = [
    { id: 'pdf', icono: 'document-outline', titulo: 'Descargar PDF', tono: 'primary' },
    { id: 'excel', icono: 'grid-outline', titulo: 'Descargar Excel', tono: 'success' },
    {
      id: 'editar',
      icono: 'create-outline',
      titulo: 'Editar nota',
      tono: 'warning',
      visible: (fila) => Boolean(fila['puedeEditar']),
    },
  ];

  constructor(
    private almService: AlmacenMedicamentosService,
    private router: Router,
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  get filasIngresos(): Record<string, any>[] {
    return this.ingresos.map((i) => ({
      ...i,
      estadoTexto: i.periodoCerrado ? 'Cerrado' : i.editado ? 'Editado' : 'Abierto',
    }));
  }

  get filasSalidas(): Record<string, any>[] {
    return this.salidas.map((s) => ({
      ...s,
      numeroSalidaFmt: `N.º ${s.numeroSalida}`,
      numeroPedido: s.numeroPedido || '—',
      estadoTexto: s.periodoCerrado ? 'Cerrado' : s.editado ? 'Editado' : 'Abierto',
    }));
  }

  cargar(): void {
    if (this.pestana === 'ingresos') {
      this.almService.listarReporteIngresos(this.buscar).subscribe((d) => (this.ingresos = d));
    } else {
      this.almService.listarReporteSalidas(this.buscar).subscribe((d) => (this.salidas = d));
    }
  }

  onAccionIngreso(ev: { accion: string; fila: Record<string, any> }): void {
    const id = Number(ev.fila['id']);
    if (ev.accion === 'pdf') {
      this.almService
        .descargarArchivo(`/reportes/ingresos/${id}/pdf`)
        .subscribe((b) => this.almService.guardarBlob(b, `nota-ingreso-${id}.pdf`));
    } else if (ev.accion === 'excel') {
      this.almService
        .descargarArchivo(`/reportes/ingresos/${id}/excel`)
        .subscribe((b) => this.almService.guardarBlob(b, `nota-ingreso-${id}.xlsx`));
    } else if (ev.accion === 'editar') {
      this.router.navigate(['/almacen-medicamentos/ingresos'], { queryParams: { editar: id } });
    }
  }

  onAccionSalida(ev: { accion: string; fila: Record<string, any> }): void {
    const id = Number(ev.fila['id']);
    if (ev.accion === 'pdf') {
      this.almService
        .descargarArchivo(`/reportes/salidas/${id}/pdf`)
        .subscribe((b) => this.almService.guardarBlob(b, `nota-salida-${id}.pdf`));
    } else if (ev.accion === 'excel') {
      this.almService
        .descargarArchivo(`/reportes/salidas/${id}/excel`)
        .subscribe((b) => this.almService.guardarBlob(b, `nota-salida-${id}.xlsx`));
    } else if (ev.accion === 'editar') {
      this.router.navigate(['/almacen-medicamentos/salidas'], { queryParams: { editar: id } });
    }
  }
}
