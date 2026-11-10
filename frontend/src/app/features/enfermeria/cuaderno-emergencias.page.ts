import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { EmergenciaService, PacienteObservacion, PacienteTriaje } from '../../core/services/emergencia.service';
import { ToastService } from '../../shared/services/toast.service';

interface FilaEmergencia { fecha: string | null; hora: string; nombre: string; ci: string; edad: number | null; genero: string; nivel: string; color: string; motivo: string; procedimientos: string; diagnostico: string; destino: string; medico: string; observaciones: string; }

@Component({ standalone: false, selector: 'app-cuaderno-emergencias', templateUrl: './cuaderno-emergencias.page.html', styleUrls: ['./cuaderno-emergencias.page.scss'] })
export class CuadernoEmergenciasPage implements OnInit {
  filas: FilaEmergencia[] = [];
  modoPeriodo: 'diario' | 'semanal' = 'diario';
  fecha = this.hoyLocal();
  busqueda = '';
  cargando = true;
  constructor(private emergencia: EmergenciaService, private toast: ToastService) {}

  ngOnInit(): void {
    combineLatest([this.emergencia.listarTriaje(), this.emergencia.listarObservacion()]).subscribe({
      next: ([triajes, observaciones]) => { this.filas = this.unir(triajes, observaciones); this.cargando = false; },
      error: () => { this.cargando = false; this.toast.error('No se pudo cargar el cuaderno de Emergencias.'); }
    });
  }
  get registros(): FilaEmergencia[] {
    const q = this.normalizar(this.busqueda);
    const { inicio, fin } = this.periodo;
    return this.filas.filter(x => {
      const dia = this.fechaDia(x.fecha);
      return dia >= inicio && dia <= fin && (!q || this.normalizar(Object.values(x).join(' ')).includes(q));
    })
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || '') || b.hora.localeCompare(a.hora));
  }
  get periodo(): { inicio: string; fin: string; etiqueta: string } {
    const ancla = this.fecha || this.hoyLocal();
    if (this.modoPeriodo === 'diario') return { inicio: ancla, fin: ancla, etiqueta: this.formatoFecha(ancla) };
    const fecha = new Date(`${ancla}T00:00:00`);
    const lunes = new Date(fecha);
    lunes.setDate(fecha.getDate() - ((fecha.getDay() + 6) % 7));
    const domingo = new Date(lunes);
    domingo.setDate(lunes.getDate() + 6);
    const inicio = this.fechaIsoLocal(lunes);
    const fin = this.fechaIsoLocal(domingo);
    return { inicio, fin, etiqueta: `${this.formatoFecha(inicio)} – ${this.formatoFecha(fin)}` };
  }
  private hoyLocal(): string { return this.fechaIsoLocal(new Date()); }
  private fechaIsoLocal(fecha: Date): string { return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`; }
  private formatoFecha(fecha: string): string { const [y, m, d] = fecha.split('-'); return `${d}/${m}/${y}`; }
  fechaVisible(valor: string | null): string { const dia = this.fechaDia(valor); return dia ? this.formatoFecha(dia) : '—'; }
  private unir(triajes: PacienteTriaje[], observaciones: PacienteObservacion[]): FilaEmergencia[] {
    const obsPorTriaje = new Map<number, PacienteObservacion>();
    for (const o of observaciones) if (o.triajeId) obsPorTriaje.set(o.triajeId, o);
    const observacionesVinculadas = new Set<number>();
    const rows: FilaEmergencia[] = triajes.map(t => {
      const o = obsPorTriaje.get(t.id);
      if (o) observacionesVinculadas.add(o.id);
      return {
        fecha: t.fechaIngreso || o?.fechaIngreso || null,
        hora: t.horaIngreso || o?.horaIngreso || '',
        nombre: t.nombre,
        ci: t.ci,
        edad: t.edad,
        genero: t.genero || '',
        nivel: t.nivel || '',
        color: t.color || '',
        motivo: t.motivo || o?.diagnostico || '',
        procedimientos: t.procedimientos || '',
        diagnostico: o?.diagnostico || (t.diagnosticoId ? `Código ${t.diagnosticoId}` : ''),
        destino: o ? (o.dadoDeAlta ? 'Alta de observación' : `Observación · ${o.estado}`) : (t.estadoEgreso || t.estado),
        medico: o?.medico || '',
        observaciones: [o?.cama ? `Camilla ${o.cama}` : '', t.observaciones || '', o?.fechaAlta ? `Alta ${o.fechaAlta}` : ''].filter(Boolean).join(' · ')
      };
    });
    for (const o of observaciones.filter(x => !x.triajeId || !observacionesVinculadas.has(x.id))) {
      rows.push({ fecha: o.fechaIngreso || null, hora: o.horaIngreso || '', nombre: o.nombre, ci: o.ci, edad: null, genero: '', nivel: '', color: '', motivo: o.diagnostico, procedimientos: '', diagnostico: o.diagnostico, destino: o.dadoDeAlta ? 'Alta de observación' : `Observación · ${o.estado}`, medico: o.medico || '', observaciones: [o.cama ? `Camilla ${o.cama}` : '', o.fechaAlta ? `Alta ${o.fechaAlta}` : ''].filter(Boolean).join(' · ') });
    }
    return rows;
  }
  private normalizar(v: unknown): string { return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  private fechaDia(v: string | null): string { return v ? String(v).slice(0, 10) : ''; }
  private safe(v: unknown): string { return String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c)); }
  imprimir(): void {
    const rows = this.registros.map(x => `<tr><td>${this.safe(this.fechaDia(x.fecha))}</td><td>${this.safe(x.hora)}</td><td>${this.safe(x.nombre)}<small>CI ${this.safe(x.ci)}</small></td><td>${this.safe(x.edad)}</td><td>${this.safe(x.genero)}</td><td>${this.safe(x.nivel)} · ${this.safe(x.color)}</td><td>${this.safe(x.motivo)}</td><td>${this.safe(x.procedimientos)}</td><td>${this.safe(x.diagnostico)}</td><td>${this.safe(x.destino)}</td><td>${this.safe(x.medico)}</td><td>${this.safe(x.observaciones)}</td></tr>`).join('');
    const w = window.open('', '_blank', 'width=1500,height=900');
    if (!w) { this.toast.error('Permite ventanas emergentes para imprimir el cuaderno.'); return; }
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cuaderno de atención de pacientes en Emergencia</title><style>@page{size:A3 landscape;margin:8mm}body{font:9px Arial;color:#111}h1{text-align:center;font-size:16px;margin:0 0 6px}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #555;padding:4px;vertical-align:top;overflow-wrap:anywhere}th{font-size:8px}td small{display:block}</style></head><body><h1>CUADERNO DE ATENCIÓN DE PACIENTES EN EMERGENCIA · ${this.modoPeriodo === 'diario' ? 'DIARIO' : 'SEMANAL'}</h1><p>Período: ${this.safe(this.periodo.etiqueta)} · Registros: ${this.registros.length}</p><table><thead><tr><th>Fecha</th><th>Hora</th><th>Paciente / CI</th><th>Edad</th><th>Sexo</th><th>Triaje</th><th>Motivo</th><th>Procedimientos</th><th>Diagnóstico</th><th>Destino / estado</th><th>Médico</th><th>Observaciones</th></tr></thead><tbody>${rows || '<tr><td colspan="12">Sin registros</td></tr>'}</tbody></table><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
}
