import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoReporteArea, ActivoResumen } from '../../../core/models/activo.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { mensajeError, textoCalidad, textoEstado } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-resumen-activos',
  templateUrl: './resumen.page.html',
  styleUrls: ['./resumen.page.scss']
})
export class ResumenActivosPage implements OnInit {
  cargando = true;
  resumen: ActivoResumen | null = null;
  porArea: ActivoReporteArea[] = [];

  columnasCategoria: ColumnaTabla[] = [
    { clave: 'nombre', titulo: 'Categoría' },
    { clave: 'cantidad', titulo: 'Activos', numerico: true }
  ];
  columnasZona: ColumnaTabla[] = [
    { clave: 'nombre', titulo: 'Zona' },
    { clave: 'cantidad', titulo: 'Activos', numerico: true }
  ];
  columnasArea: ColumnaTabla[] = [
    { clave: 'nombre', titulo: 'Área del custodio' },
    { clave: 'cantidad', titulo: 'Activos', numerico: true }
  ];
  columnasConteo: ColumnaTabla[] = [
    { clave: 'texto', titulo: 'Valor' },
    { clave: 'cantidad', titulo: 'Activos', numerico: true }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private pdf: PdfActivosService) {}

  pdfPorGrupo(): void {
    if (this.resumen) this.pdf.resumenPorGrupo(this.resumen.porCategoria);
  }

  pdfPorArea(): void {
    this.pdf.resumenPorGrupo(this.porArea, 'Ordenado por área del custodio');
  }

  ngOnInit(): void {
    this.activos.obtenerResumen().subscribe({
      next: r => {
        this.resumen = r;
        this.activos.reportePorArea().subscribe({
          next: a => { this.porArea = a; this.cargando = false; },
          error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
        });
      },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el resumen')); }
    });
  }

  get filasEstado() {
    return Object.entries(this.resumen?.porEstado ?? {}).map(([e, cantidad]) => ({ texto: textoEstado(e), cantidad }));
  }

  get filasCalidad() {
    return Object.entries(this.resumen?.porCalidad ?? {}).map(([c, cantidad]) => ({ texto: textoCalidad(c), cantidad }));
  }
}
