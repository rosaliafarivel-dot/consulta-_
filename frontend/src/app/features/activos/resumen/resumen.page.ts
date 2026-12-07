import { Component } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoReporteArea, ActivoResumen, CALIDAD_ACTIVO_UI } from '../../../core/models/activo.model';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { mensajeError, textoCalidad, textoEstado, tonoCalidad } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-resumen-activos',
  templateUrl: './resumen.page.html',
  styleUrls: ['./resumen.page.scss']
})
export class ResumenActivosPage {
  resumen: ActivoResumen | null = null;
  porArea: ActivoReporteArea[] = [];
  cargando = false;
  cargandoArea = false;
  error = '';
  errorArea = '';
  readonly vistas = ['Categoría', 'Zona', 'Área'] as const;
  vista: typeof this.vistas[number] = 'Categoría';
  expandido = false;
  estados: { texto: string; cantidad: number }[] = [];
  calidad: { texto: string; cantidad: number; color: string }[] = [];
  grafico = '';
  totalArea = 0;

  constructor(private activos: ActivoService, private pdf: PdfActivosService) {}

  ionViewWillEnter(): void {
    this.actualizar();
  }

  actualizar(): void {
    if (this.cargando || this.cargandoArea) return;
    this.error = '';
    this.cargando = true;
    this.activos.obtenerResumen().subscribe({
      next: r => {
        this.resumen = r;
        this.estados = Object.entries(r.porEstado).map(([e, cantidad]) => ({ texto: textoEstado(e), cantidad }));
        this.prepararCalidad(r);
        this.cargando = false;
      },
      error: e => {
        this.error = mensajeError(e, 'No se pudo cargar el resumen.');
        this.resumen = null;
        this.cargando = false;
      }
    });
    this.cargarArea();
  }

  cargarArea(): void {
    this.cargandoArea = true;
    this.errorArea = '';
    this.activos.reportePorArea().subscribe({
      next: filas => {
        this.porArea = filas;
        this.totalArea = filas.reduce((sum, fila) => sum + fila.cantidad, 0);
        this.cargandoArea = false;
      },
      error: e => {
        this.errorArea = mensajeError(e, 'No se pudo cargar el reporte por área.');
        this.cargandoArea = false;
      }
    });
  }

  private prepararCalidad(r: ActivoResumen): void {
    const claves = new Set([...Object.keys(CALIDAD_ACTIVO_UI), ...Object.keys(r.porCalidad)]);
    this.calidad = Array.from(claves, clave => ({
      texto: textoCalidad(clave),
      cantidad: r.porCalidad[clave] ?? 0,
      color: clave in CALIDAD_ACTIVO_UI ? `var(--status-${tonoCalidad(clave)})` : 'var(--text-tertiary)'
    }));
    let fin = 0;
    const tramos = this.calidad.filter(fila => fila.cantidad > 0).map(fila => {
      const inicio = fin;
      fin += this.porcentaje(fila.cantidad, r.vigentes);
      return `${fila.color} ${inicio}% ${fin}%`;
    });
    this.grafico = tramos.length ? `conic-gradient(${tramos.join(', ')})` : 'var(--border-subtle)';
  }

  porcentaje(cantidad: number, total: number): number {
    return total ? 100 * cantidad / total : 0;
  }

  get distribucion(): { nombre: string; cantidad: number }[] {
    if (this.vista === 'Área') return this.porArea;
    return (this.vista === 'Zona' ? this.resumen?.porZona : this.resumen?.porCategoria) ?? [];
  }

  pdfPorGrupo(): void {
    if (this.resumen) this.pdf.resumenPorGrupo(this.resumen.porCategoria);
  }

  pdfPorArea(): void {
    this.pdf.resumenPorGrupo(this.porArea, 'Ordenado por área del custodio');
  }
}
