import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { Empresa } from '../../../core/models/persona.model';
import { environment } from '../../../../environments/environment';
import { FilaAfiliadoExcel, FilaAfiliadoRevisada, crearExcelAfiliacion, revisarExcelAfiliacion } from './planilla-afiliacion-excel';

@Component({
  selector: 'app-planilla-afiliacion',
  imports: [CommonModule, IonicModule],
  templateUrl: './planilla-afiliacion.component.html',
  styleUrls: ['./planilla-afiliacion.component.scss'],
})
export class PlanillaAfiliacionComponent {
  @Input({ required: true }) empresa!: Empresa;
  @Output() readonly volver = new EventEmitter<void>();

  ocupado = false;
  archivo = '';
  error = '';
  aviso = '';
  revisadas: FilaAfiliadoRevisada[] | null = null;
  validas: FilaAfiliadoRevisada[] = [];
  conErrores: FilaAfiliadoRevisada[] = [];
  soloErrores = false;
  pagina = 1;
  readonly porPagina = 30;

  constructor(private http: HttpClient) {}

  get totalPaginas(): number {
    return Math.max(1, Math.ceil((this.filas?.length ?? 0) / this.porPagina));
  }

  get filasVisibles(): FilaAfiliadoRevisada[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filas?.slice(inicio, inicio + this.porPagina) ?? [];
  }

  private get filas(): FilaAfiliadoRevisada[] | null {
    return this.soloErrores ? this.conErrores : this.revisadas;
  }

  filtrarErrores(soloErrores: boolean): void {
    this.soloErrores = soloErrores;
    this.pagina = 1;
  }

  async cargar(evento: Event): Promise<void> {
    const entrada = evento.target as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo || this.ocupado) return;

    this.archivo = archivo.name;
    this.revisadas = null;
    this.validas = [];
    this.conErrores = [];
    this.filtrarErrores(false);
    await this.ejecutar(async () => {
      if (!/\.xlsx$/i.test(archivo.name)) throw new Error('Guarda el archivo en formato Excel (.xlsx)');
      const filas = await revisarExcelAfiliacion(archivo);
      this.revisadas = filas;
      this.validas = filas.filter(fila => !fila.errores.length);
      this.conErrores = filas.filter(fila => !!fila.errores.length);
      this.filtrarErrores(!!this.conErrores.length);
      if (!filas.length) this.aviso = 'El archivo contiene solo los encabezados.';
    }, 'No se pudo leer el archivo de Excel');
  }

  plantilla(): Promise<void> {
    return this.ejecutar(() => this.descargar([], 'plantilla'), 'No se pudo descargar la plantilla');
  }

  validados(): Promise<void> {
    return this.ejecutar(() => this.descargar(this.validas, 'depurada'), 'No se pudo descargar la planilla depurada');
  }

  padronActual(): Promise<void> {
    return this.ejecutar(async () => {
      const ruta = `${environment.apiUrl}/empresas/${this.empresa.mpr_id}/planilla-afiliacion`;
      const { data } = await firstValueFrom(this.http.get<{ data: FilaAfiliadoExcel[] }>(ruta));
      if (!data.length) {
        this.aviso = 'La empresa no tiene titulares con afiliación activa en el padrón.';
        return;
      }
      await this.descargar(data, 'padron');
    }, 'No se pudo descargar el padrón de la empresa');
  }

  private async descargar(filas: FilaAfiliadoExcel[], tipo: string): Promise<void> {
    const url = URL.createObjectURL(await crearExcelAfiliacion(filas));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = `afiliacion-${this.empresa.mpr_id}-${tipo}.xlsx`;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  private async ejecutar(accion: () => Promise<void>, mensaje: string): Promise<void> {
    if (this.ocupado) return;
    this.ocupado = true;
    this.error = '';
    this.aviso = '';
    try {
      await accion();
    } catch (error) {
      this.error = error instanceof HttpErrorResponse
        ? error.error?.error?.message ?? mensaje
        : error instanceof Error && !('code' in error) ? error.message : mensaje;
    } finally {
      this.ocupado = false;
    }
  }
}
