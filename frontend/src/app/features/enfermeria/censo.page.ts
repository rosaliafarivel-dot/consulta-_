import { Component, OnInit } from '@angular/core';
import { ToastService } from '../../shared/services/toast.service';
import { CensoEnfermeriaService } from './censo.service';

@Component({ standalone: false, selector: 'app-censo-enfermeria', templateUrl: './censo.page.html', styleUrls: ['./censo.page.scss'] })
export class CensoEnfermeriaPage implements OnInit {
  fecha = this.hoy();
  censo: any = null;
  cierres: any[] = [];
  cargando = false;
  guardando = false;
  filtroServicio = '';
  busqueda = '';
  vista: 'censo' | 'movimientos' | 'cierres' = 'censo';
  pacienteEditando: any = null;
  ficha: any = {};
  pacienteMovimiento: any = null;
  movimiento: any = { tipo: 'ALTA_MEDICA', observacion: '' };

  constructor(private api: CensoEnfermeriaService, private toast: ToastService) {}
  ngOnInit(): void { this.cargar(); }
  private hoy(): string { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
  cargar(): void {
    this.cargando = true;
    this.api.obtener(this.fecha).subscribe({ next: x => { this.censo = x; this.cargando = false; this.api.cierres(this.fecha).subscribe({ next: c => this.cierres = c, error: () => this.cierres = [] }); }, error: e => { this.cargando = false; this.toast.error(e?.error?.error?.message || 'No se pudo cargar el censo.'); } });
  }
  get servicios(): string[] { const names: string[] = (this.censo?.filas || []).map((x: any) => String(x.servicio || '')).filter((x: string) => Boolean(x)); return Array.from(new Set<string>(names)).sort((a,b) => a.localeCompare(b,'es')); }
  get filas(): any[] {
    const q = this.normalizar(this.busqueda);
    return (this.censo?.filas || []).filter((x: any) => (!this.filtroServicio || x.servicio === this.filtroServicio) && (!q || this.normalizar([x.servicio,x.cama,x.paciente,x.ci,x.diagnostico,x.medico,x.observacion].join(' ')).includes(q)));
  }
  get camasDestino(): any[] { return (this.censo?.filas || []).filter((x: any) => x.tipoCama !== 'UTI' && ['disponible','libre'].includes(this.normalizar(x.estado))); }
  get movimientosDia(): any[] { return this.censo?.movimientos || []; }
  private normalizar(s: unknown): string { return String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim(); }
  seleccionarVista(v: 'censo' | 'movimientos' | 'cierres'): void { this.vista = v; }
  iniciarEdicion(p: any): void { if (!p.pacienteId && !p.camaUtiId) { this.toast.advertencia('Esta cama no tiene un paciente activo vinculado.'); return; } this.pacienteEditando = p; this.ficha = { camaUtiId: p.camaUtiId, diagnostico: p.diagnostico || '', observacion: p.observacion || '', esRecienNacido: p.esRecienNacido }; }
  guardarFicha(): void {
    if (!this.pacienteEditando) return;
    this.guardando = true;
    this.api.actualizarFicha(this.pacienteEditando.pacienteId || 0, this.ficha).subscribe({ next: () => { this.guardando=false; this.pacienteEditando=null; this.toast.exito('Ficha del paciente actualizada.'); this.cargar(); }, error: e => { this.guardando=false; this.toast.error(e?.error?.error?.message || 'No se pudo actualizar la ficha.'); } });
  }
  iniciarMovimiento(p: any): void { if (!p.pacienteId && !p.camaUtiId) { this.toast.advertencia('Esta cama no tiene un paciente activo vinculado.'); return; } this.pacienteMovimiento = p; this.movimiento = { tipo:'ALTA_MEDICA', observacion:'', camaDestinoId:null }; setTimeout(() => document.getElementById('movement-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 0); }
  guardarMovimiento(): void {
    if (!this.pacienteMovimiento || this.guardando) return;
    if (this.movimiento.tipo === 'TRANSFERENCIA' && !this.movimiento.camaDestinoId) { this.toast.advertencia('Elija la cama de destino para completar la transferencia.'); return; }
    const nombre = this.pacienteMovimiento.paciente;
    const confirmacion = this.movimiento.tipo === 'ALTA_MEDICA' ? `¿Registrar alta médica de ${nombre} y liberar su cama?` : this.movimiento.tipo === 'DEFUNCION' ? `¿Registrar defunción de ${nombre} y liberar su cama?` : this.movimiento.tipo === 'TRANSFERENCIA' ? `¿Confirmar la transferencia de ${nombre}?` : `¿Registrar la solicitud de alta de ${nombre}?`;
    if (!window.confirm(confirmacion)) return;
    this.guardando = true;
    this.api.movimiento({ pacienteId:this.pacienteMovimiento.pacienteId, camaUtiId:this.pacienteMovimiento.camaUtiId, ...this.movimiento }).subscribe({ next: () => { this.guardando=false; this.pacienteMovimiento=null; this.toast.exito('Movimiento registrado.'); this.cargar(); }, error: e => { this.guardando=false; this.toast.error(e?.error?.error?.message || 'No se pudo registrar el movimiento.'); } });
  }
  cerrarJornada(): void {
    if (!window.confirm(`Se guardará una copia congelada del censo del ${this.fecha} con la hora actual. ¿Continuar?`)) return;
    this.guardando = true;
    this.api.cerrar(this.fecha).subscribe({ next: c => { this.guardando=false; this.toast.exito('Censo cerrado. La copia quedó guardada para consulta.'); this.cargar(); this.imprimir(c.detalle, c.cerradoEn); }, error: e => { this.guardando=false; this.toast.error(e?.error?.error?.message || 'No se pudo cerrar el censo.'); } });
  }
  imprimirActual(): void { if (this.censo) this.imprimir(this.censo); }
  imprimirCierre(c: any): void { this.imprimir(c.detalle, c.cerradoEn); }
  private escapar(v: unknown): string { return String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c] as string)); }
  private imprimir(data: any, cerradoEn?: string): void {
    const w = window.open('', '_blank', 'width=1200,height=850');
    if (!w) { this.toast.error('El navegador bloqueó la ventana de impresión. Permita ventanas emergentes para imprimir.'); return; }
    const bloques = (data.resumen || []).map((s: any) => {
      const rows = (data.filas || []).filter((p: any) => p.servicio === s.servicio).map((p: any) => `<tr><td>${this.escapar(p.cama)}</td><td>${this.escapar(p.paciente || '—')}${p.esRecienNacido ? ' · RN' : ''}</td><td>${this.escapar(p.diagnostico || '')}</td><td>${this.escapar((data.procedimientos || []).filter((q: any) => this.normalizar(q.ci) === this.normalizar(p.ci) || this.normalizar(q.paciente) === this.normalizar(p.paciente)).map((q: any) => `${q.hora} ${q.procedimiento}`).join('; '))}</td><td>${p.pacienteId ? '' : this.escapar(p.estado)}</td></tr>`).join('');
      return `<section><h2>${this.escapar(s.servicio)} <small>Pacientes: ${s.pacientes} · RN: ${s.recienNacidos} · Camas disponibles: ${s.camasDisponibles}</small></h2><table><thead><tr><th>Pieza / cama</th><th>Paciente</th><th>Diagnóstico médico</th><th>Cirugía / procedimiento del día</th><th>Alta / estado</th></tr></thead><tbody>${rows || '<tr><td colspan="5">Sin camas registradas</td></tr>'}</tbody><tfoot><tr><td colspan="5">Altas médicas: ${s.altaMedica} · Altas solicitadas: ${s.altaSolicitada} · Defunciones: ${s.defuncion} · Transferencias: ${s.transferencias}</td></tr></tfoot></table></section>`;
    }).join('');
    const movs = (data.movimientos || []).map((m: any) => `<tr><td>${new Date(m.fecha).toLocaleTimeString('es-BO',{hour:'2-digit',minute:'2-digit'})}</td><td>${this.escapar(m.tipo.replaceAll('_',' '))}</td><td>${this.escapar(m.paciente)}</td><td>${this.escapar(m.servicioOrigen)} / ${this.escapar(m.camaOrigen)}</td><td>${this.escapar(m.servicioDestino || '')} ${this.escapar(m.camaDestino || '')}</td><td>${this.escapar(m.observacion || '')}</td></tr>`).join('');
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Hoja de Supervisión de Enfermería</title><style>@page{size:A4 landscape;margin:10mm}*{box-sizing:border-box}body{font:10px Arial,sans-serif;color:#111;margin:0}header{text-align:center;border-bottom:2px solid #222;padding:4px 0 8px;margin-bottom:8px}h1{font-size:16px;margin:0 0 4px}header p{margin:2px}.totales{display:flex;gap:16px;justify-content:flex-end;font-weight:bold;margin:6px 0}section{break-inside:avoid;margin-bottom:8px}h2{font-size:11px;background:#e8e8e8;padding:4px;margin:0}h2 small{float:right;font-weight:normal}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #555;padding:3px;vertical-align:top;overflow-wrap:anywhere}th{background:#f2f2f2}tfoot td{font-weight:bold;background:#fafafa}.mov{margin-top:10px}.firma{display:flex;justify-content:space-around;margin-top:24px}.firma div{width:28%;border-top:1px solid #333;text-align:center;padding-top:4px}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><header><h1>HOSPITAL CAJA DE SALUD DE CAMINOS</h1><strong>HOJA DE SUPERVISIÓN DE ENFERMERÍA · CENSO DE PACIENTES</strong><p>Fecha: ${this.escapar(data.fecha)}${cerradoEn ? ` · Cierre: ${new Date(cerradoEn).toLocaleString('es-BO')}` : ''}</p></header><div class="totales"><span>Total pacientes: ${data.totalPacientes ?? 0}</span><span>Total RN: ${data.totalRecienNacidos ?? 0}</span><span>Camas disponibles: ${data.camasDisponibles ?? 0}</span></div>${bloques}<section class="mov"><h2>Movimientos del día</h2><table><thead><tr><th>Hora</th><th>Movimiento</th><th>Paciente</th><th>Origen</th><th>Destino</th><th>Observación</th></tr></thead><tbody>${movs || '<tr><td colspan="6">Sin movimientos registrados</td></tr>'}</tbody></table></section><div class="firma"><div>Enfermera supervisora</div><div>Jefatura de Enfermería</div><div>Fecha y hora de impresión</div></div><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();
  }
}
