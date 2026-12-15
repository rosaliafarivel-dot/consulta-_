import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { EstadoIngresosService } from './estado-ingresos.service';
import { DocumentosEmitidosService } from '../../../../core/services/documentos-emitidos.service';
import { ColumnaIngreso, ConsultaIngresos, DeclaracionComponenteIngreso, FiltrosIngresos, RegistroIngreso, ValorIngreso } from './estado-ingresos.model';

@Component({
  standalone: false,
  selector: 'app-estado-ingresos',
  templateUrl: './estado-ingresos.component.html',
  styleUrls: ['./estado-ingresos.component.scss']
})
export class EstadoIngresosComponent implements OnInit, OnDestroy {
  private readonly api = inject(EstadoIngresosService);
  private readonly documentos = inject(DocumentosEmitidosService);
  private rangoEnVistaPrevia: { desde: string; hasta: string } | null = null;
  private readonly fb = inject(FormBuilder);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly destruir = new Subject<void>();
  private consulta?: Subscription;
  readonly form = this.fb.nonNullable.group({ q: '', rubro: '', desde: '', hasta: '', fecha: 'recibo', periodo: '', tamano: 20, orden: 'desc' });
  resultado: ConsultaIngresos | null = null;
  cargando = false; imprimiendo = false; error = ''; mensaje = '';
  formatoImpresion = 'detalle';
  masFiltros = false;
  visibles = new Set<string>();
  abiertos = new Set<string>();
  subAbiertos = new Set<string>();
  readonly fechaMaxReporte: string = this.diaHoyBolivia();
  desdeReporte: string = this.fechaMaxReporte;
  hastaReporte: string = this.fechaMaxReporte;
  generandoPdf = false;
  modalPdfAbierto = false;
  pdfUrlSegura: SafeResourceUrl | null = null;
  pdfBlobUrl: string | null = null;
  errorPdf = '';
  private columnasConfiguradas = false;
  private readonly moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ngOnInit(): void { this.aplicar(); }
  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.cerrarModalPdf();
    this.destruir.next();
    this.destruir.complete();
  }
  aplicar(): void {
    const f = this.form.getRawValue();
    if (f.desde && f.hasta && f.desde > f.hasta) { this.error = 'La fecha inicial debe ser anterior o igual a la final.'; return; }
    this.cargar({ ...f, pagina: 1 });
  }
  limpiar(): void { this.form.reset(); this.masFiltros = false; this.aplicar(); }
  pagina(numero: number): void {
    if (!this.resultado || this.cargando || numero < 1 || numero > this.resultado.paginas) return;
    this.cargar({ ...this.resultado.filtros, pagina: numero });
  }
  actualizar(): void { if (this.resultado) this.cargar(this.resultado.filtros); else this.aplicar(); }
  private cargar(filtros: FiltrosIngresos): void {
    this.consulta?.unsubscribe(); this.cargando = true; this.error = ''; this.mensaje = ''; this.abiertos.clear(); this.subAbiertos.clear();
    this.consulta = this.api.listar(filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: r => { this.resultado = r; this.cargando = false; if (!this.columnasConfiguradas) this.restaurarColumnas(); },
      error: (e: unknown) => { this.resultado = null; this.cargando = false; this.error = this.mensajeError(e); }
    });
  }
  get columnas(): ColumnaIngreso[] { return this.resultado?.columnas.filter(c => this.visibles.has(c.clave)) || []; }
  get esCompacta(): boolean { return this.columnas.length === 7 && this.columnas.every(c => c.inicial); }
  get todasColumnas(): boolean { return !!this.resultado?.columnas.length && this.columnas.length === this.resultado.columnas.length; }
  get filtrosAdicionalesActivos(): number {
    const f = this.form.getRawValue();
    return [!!f.rubro, f.fecha !== 'recibo', f.orden !== 'desc'].filter(Boolean).length;
  }
  tituloColumna(c: ColumnaIngreso): string {
    return ({ fechaRecibo: 'Fecha recibo', recibo: 'Recibo de caja', trabajadores: 'Trabajadores' } as Record<string, string>)[c.clave] || c.etiqueta;
  }
  get grupos(): string[] { return [...new Set(this.resultado?.columnas.map(c => c.grupo) || [])]; }
  columnasGrupo(grupo: string): ColumnaIngreso[] { return this.resultado?.columnas.filter(c => c.grupo === grupo) || []; }
  restaurarColumnas(): void { this.visibles = new Set(this.resultado?.columnas.filter(c => c.inicial).map(c => c.clave)); this.columnasConfiguradas = true; }
  columnasRelevantes(): void { this.visibles = new Set(this.resultado?.columnas.filter(c => c.azul).map(c => c.clave)); }
  marcarTodas(): void { this.visibles = new Set(this.resultado?.columnas.map(c => c.clave)); this.abiertos.clear(); this.subAbiertos.clear(); }
  desmarcarTodas(): void { this.visibles.clear(); this.abiertos.clear(); this.subAbiertos.clear(); }
  seleccionar(c: ColumnaIngreso): void {
    if (this.visibles.has(c.clave)) this.visibles.delete(c.clave);
    else this.visibles.add(c.clave);
    if (this.todasColumnas || !this.visibles.size) { this.abiertos.clear(); this.subAbiertos.clear(); }
  }
  desplegar(id: string): void { if (this.todasColumnas) return; if (this.abiertos.has(id)) this.abiertos.delete(id); else this.abiertos.add(id); }
  subDesplegar(id: string): void { if (this.subAbiertos.has(id)) this.subAbiertos.delete(id); else this.subAbiertos.add(id); }
  esPeriodoConsultado(periodo: string): boolean {
    const p = this.form.controls.periodo.value;
    return !!p && p === periodo;
  }
  valor(r: RegistroIngreso | DeclaracionComponenteIngreso, c: ColumnaIngreso): ValorIngreso {
    return c.clave === 'cobrado' ? r.cobrado : r.campos[c.clave];
  }
  mostrar(v: ValorIngreso, tipo = 'texto'): string {
    if (v === null || v === undefined || v === '') return 'Sin dato';
    if (tipo === 'dinero') return this.moneda.format(Number(v));
    if (tipo === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v).split('-').reverse().join('/');
    return String(v);
  }
  identificar(_i: number, r: RegistroIngreso): string { return r.id; }
  imprimir(): void {
    if (!this.resultado || this.cargando || this.imprimiendo || !this.resultado.total) return;
    this.imprimiendo = true; this.error = ''; this.mensaje = '';
    this.api.imprimir({ ...this.resultado.filtros, formato: this.formatoImpresion }).pipe(takeUntil(this.destruir)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = 'estado-ingresos.pdf'; a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.imprimiendo = false; this.mensaje = 'PDF generado con todos los resultados filtrados. Ábralo para imprimirlo.';
      }, error: (e: unknown) => { void this.errorImpresion(e); }
    });
  }
  diaHoyBolivia(): string {
    const formatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' });
    return formatter.format(new Date());
  }
  get errorRangoReporte(): string {
    const hoy = this.diaHoyBolivia();
    if ((this.desdeReporte && this.desdeReporte > hoy) || (this.hastaReporte && this.hastaReporte > hoy)) {
      return 'No se puede seleccionar una fecha futura para generar el reporte.';
    }
    if (this.desdeReporte && this.hastaReporte && this.desdeReporte > this.hastaReporte) {
      return 'La fecha «Desde» debe ser anterior o igual a «Hasta».';
    }
    return '';
  }
  get puedeGenerarRango(): boolean {
    return !this.generandoPdf && !!this.desdeReporte && !!this.hastaReporte && !this.errorRangoReporte;
  }
  get subtituloModalPdf(): string {
    if (!this.rangoEnVistaPrevia) return '';
    const { desde, hasta } = this.rangoEnVistaPrevia;
    const fmt = (iso: string) => iso.split('-').reverse().join('/');
    return desde === hasta ? `del ${fmt(desde)}` : `del ${fmt(desde)} al ${fmt(hasta)}`;
  }
  abrirVistaPreviaDiaria(): void {
    this.abrirVistaPreviaRango();
  }
  abrirVistaPreviaRango(): void {
    if (!this.puedeGenerarRango) return;
    this.abrirVistaPreviaConRango(this.desdeReporte, this.hastaReporte);
  }
  abrirVistaPreviaHoy(): void {
    if (this.generandoPdf) return;
    const hoy = this.diaHoyBolivia();
    this.abrirVistaPreviaConRango(hoy, hoy);
  }
  private abrirVistaPreviaConRango(desde: string, hasta: string): void {
    this.generandoPdf = true;
    this.errorPdf = '';
    this.api.vistaPrevia({ fecha: 'recibo', desde, hasta, formato: 'detalle' })
      .pipe(takeUntil(this.destruir))
      .subscribe({
        next: blob => {
          this.generandoPdf = false;
          if (this.pdfBlobUrl) URL.revokeObjectURL(this.pdfBlobUrl);
          this.pdfBlobUrl = URL.createObjectURL(blob);
          this.pdfUrlSegura = this.sanitizer.bypassSecurityTrustResourceUrl(this.pdfBlobUrl + '#toolbar=0');
          this.rangoEnVistaPrevia = { desde, hasta };
          this.modalPdfAbierto = true;
        },
        error: (e: unknown) => {
          this.generandoPdf = false;
          let mensaje = 'No se pudo generar el reporte en PDF para el rango seleccionado.';
          if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
            void e.error.text().then(t => {
              try {
                const d = JSON.parse(t);
                this.errorPdf = d.mensaje || d.error?.mensaje || mensaje;
              } catch { this.errorPdf = mensaje; }
            });
            return;
          }
          this.errorPdf = mensaje;
        }
      });
  }
  cerrarModalPdf(): void {
    this.modalPdfAbierto = false;
    if (this.pdfBlobUrl) {
      URL.revokeObjectURL(this.pdfBlobUrl);
      this.pdfBlobUrl = null;
    }
    this.pdfUrlSegura = null;
  }
  descargarPdf(): void {
    this.emitirDiario(false);
  }
  imprimirDirectoPdf(): void {
    this.emitirDiario(true);
  }

  private emitirDiario(imprimir: boolean): void {
    if (!this.modalPdfAbierto || this.generandoPdf || !this.rangoEnVistaPrevia) return;
    const { desde, hasta } = this.rangoEnVistaPrevia;
    const nombreArchivo = desde === hasta ? `estado-ingresos-${desde}.pdf` : `estado-ingresos-${desde}_al_${hasta}.pdf`;
    this.generandoPdf = true;
    this.api.imprimir({ fecha: 'recibo', desde, hasta, formato: 'detalle' })
      .pipe(takeUntil(this.destruir))
      .subscribe({
        next: blob => {
          this.generandoPdf = false;
          if (imprimir) this.documentos.imprimir(blob, () => { this.errorPdf = 'Descargue el PDF para imprimirlo desde su visor.'; });
          else this.documentos.descargar(blob, nombreArchivo);
        },
        error: () => {
          this.generandoPdf = false;
          this.errorPdf = 'El reporte oficial no pudo inscribirse en el registro documental.';
        }
      });
  }
  private async errorImpresion(e: unknown): Promise<void> {
    let mensaje = this.mensajeError(e);
    if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
      try { const datos: { mensaje?: string; error?: { mensaje?: string; message?: string } | string; message?: string } = JSON.parse(await e.error.text());
        mensaje = datos.mensaje || datos.message || (typeof datos.error === 'string' ? datos.error : datos.error?.mensaje || datos.error?.message) || mensaje;
      } catch { /* Se conserva el mensaje de comunicación. */ }
    }
    this.error = mensaje; this.imprimiendo = false;
  }
  private mensajeError(e: unknown): string {
    if (e instanceof HttpErrorResponse) return e.error?.mensaje || e.error?.error?.message || e.error?.error?.mensaje || 'No se pudo consultar el estado de ingresos. Revise la conexión o su sesión e intente de nuevo.';
    return 'No se pudo completar la consulta. Intente de nuevo.';
  }
}
