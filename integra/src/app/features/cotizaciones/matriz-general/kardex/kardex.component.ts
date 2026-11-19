import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FormBuilder, FormControl, Validators } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { KardexService } from './kardex.service';
import { ColumnaKardex, ConsultaKardex, FiltrosKardex, MovimientoKardex, OpcionEmpresaKardex } from './kardex.model';

@Component({
  standalone: false,
  selector: 'app-kardex-cotizaciones',
  templateUrl: './kardex.component.html',
  styleUrls: ['./kardex.component.scss']
})
export class KardexComponent implements OnInit, OnDestroy {
  private readonly api = inject(KardexService);
  private readonly fb = inject(FormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly destruir = new Subject<void>();
  private consulta?: Subscription;
  private busqueda?: Subscription;
  readonly textoEmpresa = new FormControl('', { nonNullable: true });
  readonly form = this.fb.nonNullable.group({ gestion: [Number(new Intl.DateTimeFormat('en', { timeZone: 'America/La_Paz', year: 'numeric' }).format(new Date())), [Validators.min(1900), Validators.max(2200), Validators.required]], mes: 0, tamano: 20 });
  readonly meses = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  readonly camposEmpresa = [
    ['numeroPatronal', 'Número Patronal'], ['nit', 'N I T'], ['representanteLegal', 'Representante Legal'],
    ['nombre', 'Nombre Empresa'], ['direccion', 'Dirección'], ['telefono', 'Teléfono'],
    ['gestion', 'Gestión'], ['zona', 'Zona'], ['correo', 'Correo electronico']
  ] as const;
  readonly clavesCompactas = ['mesConcepto', 'fechaPresentacion', 'reciboCaja', 'trabajadores', 'totalAportes', 'totalGeneral'];
  resultado: ConsultaKardex | null = null;
  opciones: OpcionEmpresaKardex[] = [];
  empresaId: number | null = null;
  cargando = false; buscando = false; imprimiendo = false;
  error = ''; errorBusqueda = ''; mensaje = '';
  busquedaRealizada = false;
  vistaCompleta = false;
  abiertos = new Set<string>();
  private readonly moneda = new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  ngOnInit(): void {
    const id = Number(this.route.snapshot.queryParamMap.get('empresaId'));
    if (Number.isSafeInteger(id) && id > 0) { this.empresaId = id; this.consultar(); }
  }
  ngOnDestroy(): void { this.consulta?.unsubscribe(); this.busqueda?.unsubscribe(); this.destruir.next(); this.destruir.complete(); }
  buscar(): void {
    this.busqueda?.unsubscribe(); this.buscando = false; this.errorBusqueda = ''; this.opciones = []; this.busquedaRealizada = false;
    const q = this.textoEmpresa.value.trim();
    if (q.length < 2) { this.errorBusqueda = 'Escriba al menos dos caracteres del nombre, NIT o número patronal.'; return; }
    this.buscando = true;
    this.busqueda = this.api.empresas(q).pipe(takeUntil(this.destruir)).subscribe({
      next: empresas => { this.opciones = empresas; this.buscando = false; this.busquedaRealizada = true; },
      error: (e: unknown) => { this.buscando = false; this.errorBusqueda = this.mensajeError(e); }
    });
  }
  elegir(e: OpcionEmpresaKardex): void {
    this.empresaId = e.id; this.textoEmpresa.setValue(e.razonSocial);
    this.opciones = []; this.busquedaRealizada = false; this.consultar();
  }
  consultar(): void {
    if (!this.empresaId) { this.error = 'Busque y seleccione una empresa para consultar su Kardex.'; return; }
    if (this.form.invalid || !Number.isInteger(Number(this.form.controls.gestion.value))) { this.form.markAllAsTouched(); this.error = 'Indique una gestión válida entre 1900 y 2200.'; return; }
    const f = this.form.getRawValue();
    this.cargar({ empresaId: this.empresaId, gestion: Number(f.gestion), mes: f.mes ? Number(f.mes) : undefined, tamano: Number(f.tamano), pagina: 1 });
  }
  actualizar(): void { if (this.resultado) this.cargar(this.resultado.filtros); else this.consultar(); }
  private cargar(filtros: FiltrosKardex): void {
    this.consulta?.unsubscribe(); this.cargando = true; this.error = ''; this.mensaje = ''; this.abiertos.clear();
    this.consulta = this.api.listar(filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: r => { this.resultado = r; this.cargando = false; },
      error: (e: unknown) => { this.resultado = null; this.cargando = false; this.error = this.mensajeError(e); }
    });
  }
  pagina(pagina: number): void { if (this.resultado && !this.cargando && pagina >= 1 && pagina <= this.resultado.paginas) this.cargar({ ...this.resultado.filtros, pagina }); }
  cambiarVista(): void { this.vistaCompleta = !this.vistaCompleta; this.abiertos.clear(); }
  desplegar(id: string): void { if (this.abiertos.has(id)) this.abiertos.delete(id); else this.abiertos.add(id); }
  get columnas(): ColumnaKardex[] { return this.resultado?.columnas.filter(c => this.vistaCompleta || this.clavesCompactas.includes(c.clave)) || []; }
  get grupos(): string[] { return [...new Set(this.resultado?.columnas.map(c => c.grupo) || [])]; }
  columnasGrupo(grupo: string): ColumnaKardex[] { return this.resultado?.columnas.filter(c => c.grupo === grupo) || []; }
  encabezado(c: ColumnaKardex): string {
    return this.vistaCompleta ? c.etiqueta : ({ mesConcepto: 'Mes o concepto', fechaPresentacion: 'Presentación', reciboCaja: 'Recibo de caja', trabajadores: 'Trabajadores', totalAportes: 'Total aportes (Bs)', totalGeneral: 'Total liquidado (Bs)' } as Record<string, string>)[c.clave] || c.etiqueta;
  }
  mostrar(v: string | number | null | undefined, tipo = 'texto'): string {
    if (v === null || v === undefined || v === '') return 'Sin dato';
    if (tipo === 'dinero') return this.moneda.format(Number(v));
    if (tipo === 'fecha' && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) return String(v).split('-').reverse().join('/');
    return String(v);
  }
  identificar(_i: number, r: MovimientoKardex): string { return r.id; }
  imprimir(): void {
    if (!this.resultado || this.imprimiendo || this.cargando) return;
    this.imprimiendo = true; this.error = ''; this.mensaje = '';
    const { empresa, filtros } = this.resultado;
    this.api.imprimir(filtros).pipe(takeUntil(this.destruir)).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = `kardex-${empresa.id}-${empresa.gestion}.pdf`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        this.imprimiendo = false; this.mensaje = 'PDF del Kardex generado con todos los movimientos consultados y el formato institucional.';
      }, error: (e: unknown) => { void this.errorPdf(e); }
    });
  }
  private async errorPdf(e: unknown): Promise<void> {
    let mensaje = this.mensajeError(e);
    if (e instanceof HttpErrorResponse && e.error instanceof Blob) {
      try { const datos: { error?: { message?: string } } = JSON.parse(await e.error.text()); mensaje = datos.error?.message || mensaje; } catch { /* Mensaje de respaldo. */ }
    }
    this.imprimiendo = false; this.error = mensaje;
  }
  private mensajeError(e: unknown): string {
    return e instanceof HttpErrorResponse && typeof e.error?.error?.message === 'string' ? e.error.error.message : 'No se pudo consultar el Kardex. Revise su conexión o sesión e intente de nuevo.';
  }
}
