import { Component, OnInit } from '@angular/core';
import { ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedMovimientoKardex } from '../../../../core/models/almacen-medicamentos.model';

@Component({
  standalone: false,
  selector: 'app-alm-med-kardex',
  templateUrl: './kardex.page.html',
  styleUrls: ['./kardex.page.scss'],
})
export class KardexPage implements OnInit {
  buscar = '';
  procedencia = '';
  tipo = '';
  fechaDesde = '';
  fechaHasta = '';
  movimientos: AlmMedMovimientoKardex[] = [];
  cargando = false;

  columnas: ColumnaTabla[] = [
    { clave: 'fecha', titulo: 'Fecha' },
    { clave: 'tipo', titulo: 'Tipo' },
    { clave: 'referencia', titulo: 'Referencia' },
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'producto', titulo: 'Producto' },
    { clave: 'procedencia', titulo: 'Proveedor / Destino' },
    { clave: 'lote', titulo: 'Lote' },
    { clave: 'cantidad', titulo: 'Cant.', alineacion: 'end', numerico: true },
    { clave: 'precioFmt', titulo: 'P. Unit.', alineacion: 'end', numerico: true },
    { clave: 'totalFmt', titulo: 'Total (Bs.)', alineacion: 'end', numerico: true },
  ];

  constructor(private almService: AlmacenMedicamentosService) {}

  ngOnInit(): void {
    this.cargar();
  }

  get filas(): Record<string, any>[] {
    return this.movimientos.map((m) => ({
      ...m,
      fecha: m.fecha || '—',
      procedencia: m.procedencia || '—',
      lote: m.lote || '—',
      precioFmt: Number(m.precioUnitario).toFixed(4),
      totalFmt: Number(m.total).toFixed(2),
    }));
  }

  cargar(): void {
    this.cargando = true;
    this.almService
      .listarKardex({
        buscar: this.buscar,
        procedencia: this.procedencia,
        tipo: this.tipo,
        fecha_desde: this.fechaDesde,
        fecha_hasta: this.fechaHasta,
      })
      .subscribe({
        next: (data) => {
          this.movimientos = data;
          this.cargando = false;
        },
        error: () => (this.cargando = false),
      });
  }

  exportarPdf(): void {
    this.almService
      .descargarArchivo('/reportes/kardex/pdf', {
        buscar: this.buscar,
        procedencia: this.procedencia,
        tipo: this.tipo,
        fecha_desde: this.fechaDesde,
        fecha_hasta: this.fechaHasta,
      })
      .subscribe((blob) => this.almService.guardarBlob(blob, 'kardex-almacen-medicamentos.pdf'));
  }
}
