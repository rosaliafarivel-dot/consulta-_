import { CommonModule } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { firstValueFrom } from 'rxjs';
import { Empresa } from '../../../core/models/persona.model';
import { environment } from '../../../../environments/environment';
import { CAMPOS_PLANILLA } from './planilla-campos';
import { FilaAfiliadoExcel, FilaAfiliadoRevisada, crearExcelAfiliacion, revisarExcelAfiliacion } from './planilla-afiliacion-excel';

@Component({
  selector: 'app-planilla-afiliacion',
  imports: [CommonModule, IonicModule],
  templateUrl: './planilla-afiliacion.component.html',
  styleUrls: ['./planilla-afiliacion.component.scss'],
})
export class PlanillaAfiliacionComponent implements OnInit {
  @Input({ required: true }) empresa!: Empresa;
  @Output() readonly volver = new EventEmitter<void>();

  readonly columnas = CAMPOS_PLANILLA;
  ocupado = false;
  leyendoGuardada = false;
  mostrandoGuardada = false;
  archivo = '';
  error = '';
  aviso = '';
  revisadas: FilaAfiliadoRevisada[] | null = null;
  validas: FilaAfiliadoRevisada[] = [];
  conErrores: FilaAfiliadoRevisada[] = [];
  soloErrores = false;
  pagina = 1;
  readonly porPagina = 30;
  padron: FilaAfiliadoExcel[] | null = null;
  cargandoPadron = false;
  errorPadron = '';
  paginaPadron = 1;

  constructor(private http: HttpClient) {}

  ngOnInit(): void {
    void this.recuperarGuardada();
    void this.cargarPadron();
  }

  async cargarPadron(): Promise<void> {
    if (this.cargandoPadron) return;
    this.cargandoPadron = true;
    this.errorPadron = '';
    try {
      const ruta = `${environment.apiUrl}/empresas/${this.empresa.mpr_id}/planilla-afiliacion`;
      const { data } = await firstValueFrom(this.http.get<{ data: FilaAfiliadoExcel[] }>(ruta));
      this.padron = data;
      this.paginaPadron = 1;
    } catch (error) {
      this.errorPadron = error instanceof HttpErrorResponse
        ? error.error?.error?.message ?? 'No se pudo cargar el padrón de la empresa.'
        : 'No se pudo cargar el padrón de la empresa.';
    } finally {
      this.cargandoPadron = false;
    }
  }

  get totalPaginasPadron(): number {
    return Math.max(1, Math.ceil((this.padron?.length ?? 0) / this.porPagina));
  }

  get padronVisible(): FilaAfiliadoExcel[] {
    const inicio = (this.paginaPadron - 1) * this.porPagina;
    return this.padron?.slice(inicio, inicio + this.porPagina) ?? [];
  }

  async recuperarGuardada(): Promise<void> {
    this.leyendoGuardada = true;
    await this.ejecutar(async () => {
      const ruta = `${environment.apiUrl}/empresas/${this.empresa.mpr_id}/planilla-afiliacion/guardada?vista=carga`;
      const { data: carga } = await firstValueFrom(this.http.get<{ data: { archivo: string; filas: FilaAfiliadoExcel[] } }>(ruta));
      const data = carga.filas;
      this.mostrandoGuardada = true;
      this.archivo = carga.archivo;
      this.guardadas = data.length;
      this.revisadas = data.map((fila, i) => ({ ...fila, fila: i + 1, errores: [] }));
      this.validas = this.revisadas;
      this.conErrores = [];
      this.filtrarErrores(false);
      if (!data.length) this.aviso = 'Todavía no hay filas de planilla guardadas para esta empresa.';
    }, 'No se pudo recuperar la planilla guardada.');
    this.leyendoGuardada = false;
  }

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

    this.mostrandoGuardada = false;
    this.archivo = archivo.name;
    this.guardadas = 0;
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
    if (this.validas.length) await this.guardarParaAltas();
  }

  guardadas = 0;

  guardarParaAltas(): Promise<void> {
    return this.ejecutar(async () => {
      const ruta = `${environment.apiUrl}/empresas/${this.empresa.mpr_id}/planilla-afiliacion`;
      const filas = this.validas.map(({ id, nombre, documento, campos }) => ({ id, nombre, documento, campos }));
      const { data } = await firstValueFrom(this.http.post<{ data: { guardadas: number } }>(ruta, { filas, archivo: this.archivo }));
      this.guardadas = data.guardadas;
      this.aviso = `${data.guardadas} filas guardadas para esta empresa.`;
    }, 'No se pudieron guardar las filas para el alta.');
  }

  plantilla(): Promise<void> {
    return this.ejecutar(() => this.descargar([], 'plantilla'), 'No se pudo descargar la plantilla');
  }

  validados(): Promise<void> {
    return this.ejecutar(() => this.descargar(this.validas, this.mostrandoGuardada ? 'guardada' : 'depurada'), 'No se pudo descargar la planilla');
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
