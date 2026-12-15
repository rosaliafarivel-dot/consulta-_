import { Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormBuilder, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { MatrizService } from './matriz.service';
import { ConsultaMatriz, DetalleMatriz, EmpresaMatriz, FiltrosMatriz } from './matriz.model';

@Component({
  standalone: false,
  selector: 'app-matriz-general-matriz',
  templateUrl: './matriz.component.html',
  styleUrls: ['./matriz.component.scss']
})
export class MatrizComponent implements OnInit, OnDestroy {
  private readonly api = inject(MatrizService);
  private readonly fb = inject(FormBuilder);
  private readonly destruir = new Subject<void>();
  private consulta?: Subscription;
  private consultaDetalle?: Subscription;
  private readonly gestionActual = Number(new Intl.DateTimeFormat('en', { timeZone: 'America/La_Paz', year: 'numeric' }).format(new Date()));
  readonly form = this.fb.nonNullable.group({ q: '', gestion: [this.gestionActual, [Validators.required, Validators.min(1900), Validators.max(2200)]], mes: 0, sector: '', estado: 'TODOS', tamano: 20, orden: 'nombre' });
  readonly meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  readonly vistas = [{ clave: 'anual', etiqueta: 'Matriz anual' }, { clave: 'deuda', etiqueta: 'Deuda y mora' }, { clave: 'cronograma', etiqueta: 'Cronograma' }, { clave: 'notificaciones', etiqueta: 'Notificaciones' }, { clave: 'padron', etiqueta: 'Padrón de empresas' }];
  readonly secciones = [{ clave: 'meses', etiqueta: 'Meses y aportes' }, { clave: 'deuda', etiqueta: 'Deuda mensual' }, { clave: 'cronograma', etiqueta: 'Cronograma' }, { clave: 'notificaciones', etiqueta: 'Notificaciones' }, { clave: 'ficha', etiqueta: 'Datos de empresa' }, { clave: 'especiales', etiqueta: 'Devengados y retroactivo' }, { clave: 'referencia', etiqueta: 'Todos los campos' }];
  readonly columnas = [
    { clave: 'nombre', etiqueta: 'Empresa', tipo: 'texto' }, { clave: 'patronal', etiqueta: 'N.º patronal', tipo: 'texto' },
    { clave: 'estado', etiqueta: 'Situación registrada', tipo: 'estado' }, { clave: 'cobrado', etiqueta: 'Cobrado · Bs', tipo: 'dinero' },
    { clave: 'saldo', etiqueta: 'Saldo registrado · Bs', tipo: 'dinero' }, { clave: 'mesesAlDia', etiqueta: 'Meses al día', tipo: 'numero' },
    { clave: 'nit', etiqueta: 'NIT', tipo: 'texto' }, { clave: 'sector', etiqueta: 'Sector', tipo: 'texto' },
    { clave: 'tipo', etiqueta: 'Tipo de empleador', tipo: 'texto' }, { clave: 'liquidado', etiqueta: 'Liquidado · Bs', tipo: 'dinero' },
    { clave: 'recibos', etiqueta: 'Recibos', tipo: 'numero' }, { clave: 'notificaciones', etiqueta: 'Notas emitidas', tipo: 'numero' },
    { clave: 'mesesSinImporte', etiqueta: 'Meses sin importe', tipo: 'numero' },
  ];
  readonly fichaCampos = [['nombre', 'Razón social'], ['patronal', 'N.º patronal'], ['nit', 'NIT'], ['representante', 'Representante legal'], ['direccion', 'Domicilio fiscal'], ['telefono', 'Teléfono'], ['sector', 'Sector'], ['tipo', 'Tipo de empleador'], ['estado', 'Estado en Afiliaciones'], ['observaciones', 'Observaciones generales'], ['zona', 'Zona'], ['correo', 'Correo']] as const;
  visibles = new Set(this.columnas.slice(0, 6).map(c => c.clave));
  resultado: ConsultaMatriz | null = null;
  detalle: DetalleMatriz | null = null;
  empresaAbierta: number | null = null;
  mesAbierto: number | null = null;
  vista = 'anual'; seccion = 'meses'; grupoReferencia = 'identificacion';
  cargando = false; cargandoDetalle = false; imprimiendo = false; masFiltros = false;
  error = ''; errorDetalle = ''; mensaje = '';
  private readonly moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  get columnasVisibles() { return this.columnas.filter(c => this.visibles.has(c.clave)); }
  estados: { clave: string; etiqueta: string }[] = [];
  get filtrosAdicionales(): number { const f = this.form.getRawValue(); return Number(!!f.sector) + Number(f.estado !== 'TODOS') + Number(f.tamano !== 20) + Number(f.orden !== 'nombre'); }
  get gruposReferencia(): string[] { return [...new Set(this.detalle?.camposReferencia.map(c => c.grupo) || [])]; }
  get camposReferencia() { return this.detalle?.camposReferencia.filter(c => c.grupo === this.grupoReferencia) || []; }
  ngOnInit(): void { this.aplicar(); }
  ngOnDestroy(): void { this.consulta?.unsubscribe(); this.consultaDetalle?.unsubscribe(); this.destruir.next(); this.destruir.complete(); }
  aplicar(): void {
    if (this.form.invalid || !Number.isInteger(Number(this.form.controls.gestion.value))) { this.error = 'Indique una gestión válida entre 1900 y 2200.'; this.form.markAllAsTouched(); return; }
    const f = this.form.getRawValue();
    this.cargar({ gestion: Number(f.gestion), q: f.q.trim() || undefined, mes: f.mes ? Number(f.mes) : undefined, sector: f.sector || undefined, estado: f.estado, tamano: Number(f.tamano), orden: f.orden, vista: this.vista, pagina: 1 });
  }
  limpiar(): void { this.form.reset({ q: '', gestion: this.gestionActual, mes: 0, sector: '', estado: 'TODOS', tamano: 20, orden: 'nombre' }); this.aplicar(); }
  cambiarVista(vista: string): void { if (!this.cargando) { this.vista = vista; this.aplicar(); } }
  actualizar(): void { if (this.resultado) this.cargar(this.resultado.filtros); else this.aplicar(); }
  pagina(pagina: number): void { if (this.resultado && !this.cargando) this.cargar({ ...this.resultado.filtros, pagina }); }
  private cargar(filtros: FiltrosMatriz): void {
    this.consulta?.unsubscribe(); this.consultaDetalle?.unsubscribe(); this.cargando = true; this.error = ''; this.mensaje = '';
    this.empresaAbierta = null; this.detalle = null; this.cargandoDetalle = false;
    this.consulta = this.api.listar(filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: r => {
        this.estados = Object.entries(r.estados || {}).map(([clave, etiqueta]) => ({ clave, etiqueta }));
        this.resultado = r; this.vista = r.filtros.vista || 'anual'; this.cargando = false; },
      error: (e: unknown) => { this.cargando = false; this.error = this.mensajeError(e); }
    });
  }
  abrir(e: EmpresaMatriz): void {
    this.consultaDetalle?.unsubscribe(); this.errorDetalle = ''; this.detalle = null; this.mesAbierto = null;
    if (this.empresaAbierta === e.id) { this.empresaAbierta = null; this.cargandoDetalle = false; return; }
    if (!this.resultado) return;
    this.empresaAbierta = e.id; this.cargandoDetalle = true; this.grupoReferencia = 'identificacion';
    this.seccion = this.vista === 'anual' ? 'meses' : this.vista === 'padron' ? 'ficha' : this.vista;
    this.consultaDetalle = this.api.detalle(e.id, this.resultado.filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: d => { this.detalle = d; this.cargandoDetalle = false; },
      error: (error: unknown) => { this.cargandoDetalle = false; this.errorDetalle = this.mensajeError(error); }
    });
  }
  seleccionar(clave: string): void { const v = new Set(this.visibles); if (v.has(clave)) v.delete(clave); else v.add(clave); this.visibles = v; }
  restaurarColumnas(): void { this.visibles = new Set(this.columnas.slice(0, 6).map(c => c.clave)); }
  todasColumnas(): void { this.visibles = new Set(this.columnas.map(c => c.clave)); }
  valor(r: EmpresaMatriz, clave: string): string | number | null {
    const valor = r[clave as keyof EmpresaMatriz];
    return typeof valor === 'string' || typeof valor === 'number' ? valor : null;
  }
  etiquetaEstado(estado: string): string { return this.resultado?.estados[estado] || estado; }
  mostrar(v: string | number | null | undefined, tipo = 'texto'): string {
    if (v === null || v === undefined || v === '') return 'Sin dato';
    if (tipo === 'dinero' && Number.isFinite(Number(v))) return this.moneda.format(Number(v));
    if (tipo === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v).split('-').reverse().join('/');
    return String(v);
  }
  grupoNombre(grupo: string): string {
    const nombres: Record<string, string> = { identificacion: 'Identificación', devengados: 'Devengados anteriores', retroactivo: 'Retroactivo', totalGeneral: 'Total general', resumenDeuda: 'Resumen de deuda' };
    return nombres[grupo] || grupo.charAt(0).toUpperCase() + grupo.slice(1);
  }
  identificar(_i: number, r: EmpresaMatriz): number { return r.id; }
  imprimir(): void {
    if (!this.resultado || this.imprimiendo || this.cargando) return;
    this.imprimiendo = true; this.error = ''; this.mensaje = '';
    this.api.imprimir(this.resultado.filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url;
        a.download = `matriz-${this.resultado?.filtros.gestion}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.imprimiendo = false; this.mensaje = 'PDF generado con todas las empresas del filtro y sus campos organizados por secciones.';
      }, error: (e: unknown) => { void this.errorPdf(e); }
    });
  }
  private async errorPdf(e: unknown): Promise<void> {
    let mensaje = this.mensajeError(e);
    if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
      try { const d: { error?: { message?: string } } = JSON.parse(await e.error.text()); mensaje = d.error?.message || mensaje; } catch { /* Respaldo para errores sin JSON. */ }
    }
    this.error = mensaje; this.imprimiendo = false;
  }
  private mensajeError(e: unknown): string {
    return e instanceof HttpErrorResponse && typeof e.error?.error?.message === 'string' ? e.error.error.message : 'No se pudo consultar Matriz. Revise su conexión o sesión e intente de nuevo.';
  }
}
