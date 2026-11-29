import { Component, OnInit } from '@angular/core';
import { LibrosService } from '../libros.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../../print-document';
import { descargarCsv, fechaLocal, mensajeError, sumarDias } from '../utilidades';

interface FilaEdicion { valores: Record<number, number | ''>; responsable: string; observacion: string; sucia: boolean; }

@Component({ standalone: false, selector: 'app-informe-diario', templateUrl: './informe-diario.page.html', styleUrls: ['../../gestion-turnos/gestion-turnos.page.scss', './informe-diario.page.scss'] })
export class InformeDiarioPage implements OnInit {
  fecha = fechaLocal(0);
  datos: any = null;
  edicion: Record<number, FilaEdicion> = {};
  cargando = false;
  cerrar = { supervisora: '' };
  configurar = false;
  columnasAdmin: any[] = [];
  nuevaColumna = '';

  constructor(private api: LibrosService, private toast: ToastService) {}
  ngOnInit(): void { this.cargar(); }

  get cerrado(): boolean { return this.datos?.estado === 'cerrado'; }
  get filasConsulta(): any[] { return (this.datos?.filas || []).filter((f: any) => f.tipo === 'consulta'); }
  get filasInternacion(): any[] { return (this.datos?.filas || []).filter((f: any) => f.tipo === 'internacion'); }
  get hayCambios(): boolean { return Object.values(this.edicion).some(e => e.sucia); }

  cargar(): void {
    if (this.hayCambios && !window.confirm('Hay filas sin guardar. Si cambias de día se perderán. ¿Continuar?')) return;
    this.cargando = true;
    this.api.informe(this.fecha).subscribe({
      next: d => {
        this.datos = d; this.cargando = false; this.edicion = {};
        d.filas.forEach((f: any) => { const v: Record<number, number | ''> = {}; d.columnas.forEach((c: any) => { v[c.id] = f.valores[c.id] ?? ''; }); this.edicion[f.servicioId] = { valores: v, responsable: f.responsable, observacion: f.observacion, sucia: false }; });
        this.cerrar.supervisora = d.supervisora || this.cerrar.supervisora;
      },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el informe')); }
    });
  }
  cambiarDia(n: number): void { this.fecha = sumarDias(this.fecha, n); this.cargar(); }
  marcar(servicioId: number): void { this.edicion[servicioId].sucia = true; }
  totalColumna(colId: number): number { return Object.values(this.edicion).reduce((a, e) => a + (Number(e.valores[colId]) || 0), 0); }
  totalFila(servicioId: number): number { return Object.values(this.edicion[servicioId]?.valores || {}).reduce((a: number, v) => a + (Number(v) || 0), 0); }
  totalGeneral(): number { return (this.datos?.columnas || []).reduce((a: number, c: any) => a + this.totalColumna(c.id), 0); }
  guardarFila(f: any): void {
    const e = this.edicion[f.servicioId];
    this.api.guardarFila({ fecha: this.fecha, servicioId: f.servicioId, valores: e.valores, responsable: e.responsable, observacion: e.observacion }).subscribe({
      next: () => { e.sucia = false; f.reportado = true; this.datos.pendientes = this.datos.filas.filter((x: any) => !x.reportado).map((x: any) => x.servicio); this.toast.exito(`${f.servicio}: guardado`); },
      error: er => this.toast.error(mensajeError(er, 'No se pudo guardar la fila'))
    });
  }
  marcarSinMovimiento(f: any): void {
    const e = this.edicion[f.servicioId];
    this.datos.columnas.forEach((c: any) => { if (e.valores[c.id] === '') e.valores[c.id] = 0; });
    e.sucia = true;
  }
  cerrarDia(forzar = false): void {
    if (!this.cerrar.supervisora.trim()) { this.toast.advertencia('Escribe el nombre de la supervisora general que cierra el informe'); return; }
    if (this.hayCambios) { this.toast.advertencia('Guarda primero las filas modificadas'); return; }
    this.api.cerrarInforme({ fecha: this.fecha, supervisora: this.cerrar.supervisora, forzar }).subscribe({
      next: () => { this.toast.exito('Informe cerrado'); this.cargar(); },
      error: e => { if (e?.error?.error?.code === 'servicios_pendientes' && !forzar && window.confirm(`${e.error.error.message}\n\n¿Cerrar de todos modos?`)) { this.cerrarDia(true); } else { this.toast.error(mensajeError(e, 'No se pudo cerrar')); } }
    });
  }
  reabrir(): void { this.api.reabrirInforme({ fecha: this.fecha }).subscribe({ next: () => { this.toast.exito('Informe reabierto'); this.cargar(); }, error: e => this.toast.error(mensajeError(e, 'No se pudo reabrir')) }); }

  // ----- columnas -----
  abrirConfiguracion(): void { this.configurar = !this.configurar; if (this.configurar) this.api.columnas().subscribe({ next: c => { this.columnasAdmin = c; }, error: e => this.toast.error(mensajeError(e, 'No se pudieron cargar las columnas')) }); }
  guardarColumna(c: any): void { this.api.actualizarColumna(c.id, { nombre: c.nombre, orden: Number(c.orden), activo: c.activo }).subscribe({ next: () => { this.toast.exito('Columna guardada'); c.validada = true; this.recargarConfig(); }, error: e => this.toast.error(mensajeError(e, 'No se pudo guardar la columna')) }); }
  agregarColumna(): void {
    if (!this.nuevaColumna.trim()) return;
    this.api.crearColumna({ nombre: this.nuevaColumna, orden: this.columnasAdmin.length + 1 }).subscribe({ next: () => { this.nuevaColumna = ''; this.recargarConfig(); }, error: e => this.toast.error(mensajeError(e, 'No se pudo crear la columna')) });
  }
  validarTodas(): void { this.api.validarColumnas().subscribe({ next: () => { this.toast.exito('Columnas validadas'); this.recargarConfig(); }, error: e => this.toast.error(mensajeError(e, 'No se pudo validar')) }); }
  private recargarConfig(): void { this.api.columnas().subscribe({ next: c => { this.columnasAdmin = c; this.cargarSinAviso(); } }); }
  private cargarSinAviso(): void { const sucio = this.hayCambios; if (!sucio) this.cargar(); }

  // ----- impresión y exportación -----
  imprimir(): void {
    const x = escaparImpresion; const d = this.datos; if (!d) return;
    const cab = d.columnas.map((c: any) => `<th class="vert"><span>${x(c.nombre)}</span></th>`).join('');
    const fila = (f: any) => `<tr><td class="left"><b>${x(f.servicio)}</b></td>${d.columnas.map((c: any) => `<td>${this.edicion[f.servicioId]?.valores[c.id] ?? ''}</td>`).join('')}<td><b>${this.totalFila(f.servicioId) || ''}</b></td></tr>`;
    const sep = (t: string) => `<tr><td class="left" colspan="${d.columnas.length + 2}" style="background:#eee"><b>${t}</b></td></tr>`;
    const totales = `<tr><td class="left"><b>TOTAL</b></td>${d.columnas.map((c: any) => `<td><b>${this.totalColumna(c.id)}</b></td>`).join('')}<td><b>${d.columnas.reduce((a: number, c: any) => a + this.totalColumna(c.id), 0)}</b></td></tr>`;
    const firmas = [...d.filas.map((f: any) => ({ t: f.etiquetaFirma, n: this.edicion[f.servicioId]?.responsable || '' })), { t: 'SUPERVISORA GENERAL', n: d.supervisora || this.cerrar.supervisora }]
      .map(p => `<div style="flex:1 1 90px;min-width:90px;text-align:center;font-size:8px"><div style="height:34px;border-bottom:1px solid #000"></div><div>${x(p.n)}</div><b>${x(p.t)}</b></div>`).join('');
    const estilos = `<style>th.vert{height:110px;vertical-align:bottom;padding:2px 1px}th.vert span{writing-mode:vertical-rl;transform:rotate(180deg);font-size:8px;white-space:nowrap}table{font-size:9px}td{padding:3px 2px}</style>`;
    imprimirDocumento('Informe diario de producción', `${estilos}<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>INFORME DIARIO DE PRODUCCIÓN POR SERVICIOS DE ENFERMERÍA</h1><div class="brand">FECHA: ${x(this.fecha.split('-').reverse().join('-'))}</div></header>
      <table><thead><tr><th class="left" style="vertical-align:bottom">SERVICIOS</th>${cab}<th class="vert"><span>TOTAL</span></th></tr></thead><tbody>${sep('CONSULTA DIARIA')}${this.filasConsulta.map(fila).join('')}${sep('INTERNACIÓN')}${this.filasInternacion.map(fila).join('')}${totales}</tbody></table>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:18px">${firmas}</div></main>`, 'landscape');
  }
  csv(): void {
    const d = this.datos; if (!d) return;
    descargarCsv(`informe-diario-${this.fecha}.csv`, ['Servicio', ...d.columnas.map((c: any) => c.nombre), 'Total', 'Responsable'],
      d.filas.map((f: any) => [f.servicio, ...d.columnas.map((c: any) => this.edicion[f.servicioId]?.valores[c.id] ?? ''), this.totalFila(f.servicioId), this.edicion[f.servicioId]?.responsable || '']));
  }
}
