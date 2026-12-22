import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, DestroyRef, ElementRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { environment } from '../../../../environments/environment';
import { SharedModule } from '../../../shared/shared.module';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';

interface FilaBajas {
  regional: string;
  meses: (number | null)[];
  total: number | null;
}

interface ReporteBajas {
  gestion: number;
  mesHasta: number;
  gestionActual: number;
  mesActual: number;
  capturaDesde: string;
  filas: FilaBajas[];
  totales: FilaBajas;
}

const estilosImpresion = `
  .cuadro-bajas { width: 100%; border-collapse: collapse; font-size: 9px; }
  .cuadro-bajas th, .cuadro-bajas td { border: 1px solid #171717; padding: 4px; text-align: center; }
  .cuadro-bajas thead th, .cuadro-bajas tfoot :is(th, td) { background: #416db5; border-color: #fff; color: #fff; font-weight: bold; }
  .cuadro-bajas th[scope="row"] { text-align: left; }
  .cuadro-bajas tbody th { font-weight: normal; }
  .cuadro-bajas .cuadro-titulo span { display: block; margin-bottom: 3px; }
  .cuadro-bajas tr { break-inside: avoid; }
  .cuadro-numero, .cuadro-fuente, .cuadro-cobertura { margin: 4px 0; font-size: 9px; }
`;

@Component({
  selector: 'app-bajas-temporales-reporte',
  standalone: true,
  imports: [SharedModule],
  templateUrl: './bajas-temporales.component.html',
  styleUrls: ['./bajas-temporales.component.scss'],
})
export class BajasTemporalesComponent implements OnInit {
  @ViewChild('cuadro') private cuadro?: ElementRef<HTMLElement>;

  readonly meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
    'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  reporte?: ReporteBajas;
  gestion?: number;
  mesHasta?: number;
  gestiones: number[] = [];
  cargando = false;
  error = false;

  constructor(private http: HttpClient, private destroyRef: DestroyRef) {}

  ngOnInit(): void {
    this.cargar();
  }

  get mesesDisponibles(): string[] {
    const limite = this.gestion === this.reporte?.gestionActual ? this.reporte?.mesActual : 12;
    return this.meses.slice(0, limite);
  }

  cambiarGestion(gestion: number): void {
    this.gestion = gestion;
    this.mesHasta = Math.min(this.mesHasta ?? 12, this.mesesDisponibles.length);
  }

  cargar(): void {
    this.cargando = true;
    this.error = false;
    let params = new HttpParams();
    if (this.gestion && this.mesHasta) {
      params = params.set('gestion', this.gestion).set('mesHasta', this.mesHasta);
    }
    this.http.get<{ data: ReporteBajas }>(`${environment.apiUrl}/empresas/reportes/bajas-temporales`, { params })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ data }) => {
          this.reporte = data;
          this.gestion = data.gestion;
          this.mesHasta = data.mesHasta;
          const inicio = Number(data.capturaDesde.slice(0, 4));
          this.gestiones = Array.from({ length: data.gestionActual - inicio + 1 }, (_, i) => data.gestionActual - i);
          this.cargando = false;
        },
        error: () => {
          this.error = true;
          this.cargando = false;
        },
      });
  }

  imprimir(): void {
    const cuadro = this.cuadro?.nativeElement;
    if (cuadro) imprimirDocumentoAfiliacion('Baja temporal del empleador', cuadro.outerHTML, 'landscape', estilosImpresion);
  }
}
