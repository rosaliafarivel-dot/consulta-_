import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoCustodio, ActivoFijo } from '../../../core/models/activo.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { formatearFecha, mensajeError, textoCalidad, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-mis-activos',
  templateUrl: './mis-activos.page.html'
})
export class MisActivosPage implements OnInit {
  cargando = true;
  custodio: ActivoCustodio | null = null;
  items: ActivoFijo[] = [];
  total = 0;
  columnas: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'nombre', titulo: 'Activo' },
    { clave: 'categoria', titulo: 'Categoría' },
    { clave: 'calidad', titulo: 'Calidad' },
    { clave: 'estado', titulo: 'Estado' },
    { clave: 'desde', titulo: 'Última transferencia' }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService) {}

  get filas() {
    return this.items.map(a => ({
      codigo: a.codigo, nombre: a.nombre, categoria: a.categoria ?? '—', calidad: textoCalidad(a.calidad),
      estado: textoEstado(a.estado), desde: formatearFecha(a.fechaTransferencia)
    }));
  }

  ngOnInit(): void {
    this.activos.misActivos({ porPagina: 200 }).subscribe({
      next: r => { this.custodio = r.custodio; this.items = r.items; this.total = r.total; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  acta(): void {
    if (this.custodio) this.pdf.informeAsignados(this.custodio, this.items.map(a => ({ ...a, fechaAsignacion: a.fechaTransferencia })));
  }
}
