import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { InternacionService, PacienteInternado } from '../../core/services/internacion.service';
import { ToastService } from '../../shared/services/toast.service';
import { PadronService } from '../../core/services/padron.service';
import { Paciente, PacienteBeneficiario } from '../../core/models/persona.model';

@Component({ standalone: false, selector: 'app-cuaderno-internacion', templateUrl: './cuaderno-internacion.page.html', styleUrls: ['./cuaderno-internacion.page.scss'] })
export class CuadernoInternacionPage implements OnInit {
  pacientes: PacienteInternado[] = [];
  modoPeriodo: 'diario' | 'semanal' = 'diario';
  fechaReferencia = this.hoyLocal();
  busqueda = '';
  servicio = '';
  cargando = true;
  guardando = false;
  editando: PacienteInternado | null = null;
  ficha: any = {};
  busquedaTitular = '';
  titulares: Paciente[] = [];
  titularSeleccionado: Paciente | null = null;
  beneficiarios: PacienteBeneficiario[] = [];
  buscandoTitulares = false;
  cargandoBeneficiarios = false;
  constructor(private internacion: InternacionService, private toast: ToastService, private router: Router, private padron: PadronService) {}

  ngOnInit(): void {
    this.internacion.listarPacientesInternados().subscribe({ next: rows => { this.pacientes = rows; this.cargando = false; }, error: () => { this.cargando = false; this.toast.error('No se pudo cargar el cuaderno de internación.'); } });
  }

  get servicios(): string[] {
    const { inicio, fin } = this.periodo;
    return [...new Set(this.pacientes.filter(p => {
      const ingreso = this.dia(p.fechaIngreso);
      return !!ingreso && ingreso >= inicio && ingreso <= fin;
    }).map(p => p.servicio).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
  }
  get periodo(): { inicio: string; fin: string; etiqueta: string } {
    const ancla = this.fechaReferencia || this.hoyLocal();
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
  get filas(): PacienteInternado[] {
    const q = this.normalizar(this.busqueda);
    const { inicio, fin } = this.periodo;
    return this.pacientes.filter(p => {
      const ingreso = this.dia(p.fechaIngreso);
      const ingresoEnPeriodo = !!ingreso && ingreso >= inicio && ingreso <= fin;
      return ingresoEnPeriodo && (!this.servicio || p.servicio === this.servicio) && (!q || this.normalizar([p.nombre, p.ci, p.asegurado, p.beneficiario, p.distrito, p.servicio, p.cama, p.medico, p.diagnostico, p.diagnosticoEgreso, p.observacionesCuaderno].join(' ')).includes(q));
    })
      .sort((a, b) => b.fechaIngreso.localeCompare(a.fechaIngreso) || (b.id - a.id));
  }
  private hoyLocal(): string { return this.fechaIsoLocal(new Date()); }
  private fechaIsoLocal(fecha: Date): string { return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`; }
  private dia(valor: string | null | undefined): string | null { return valor ? String(valor).slice(0, 10) : null; }
  private formatoFecha(fecha: string): string { const [y, m, d] = fecha.split('-'); return `${d}/${m}/${y}`; }
  nuevoIngreso(): void { void this.router.navigateByUrl('/internacion/ingresos'); }
  private normalizar(v: unknown): string { return String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  editar(p: PacienteInternado): void {
    this.editando = p;
    this.ficha = { asegurado: p.asegurado || '', beneficiario: p.beneficiario || '', distrito: p.distrito || '', horaIngreso: p.horaIngreso || '', diagnosticoEgreso: p.diagnosticoEgreso || '', observacionesCuaderno: p.observacionesCuaderno || '' };
    this.busquedaTitular = '';
    this.titulares = [];
    this.titularSeleccionado = null;
    this.beneficiarios = [];
  }
  buscarTitulares(): void {
    const q = this.busquedaTitular.trim();
    if (q.length < 3) { this.titulares = []; return; }
    this.buscandoTitulares = true;
    this.padron.buscarPacientes({ q, rol: 'TITULAR', limit: 20 }).subscribe({
      next: page => { this.titulares = page.items.filter(p => p.derechos?.vigente); this.buscandoTitulares = false; },
      error: () => { this.buscandoTitulares = false; this.toast.error('No se pudo buscar titulares en el padrón.'); }
    });
  }
  seleccionarTitular(persona: Paciente): void {
    this.titularSeleccionado = persona;
    this.busquedaTitular = persona.nombreCompleto;
    this.ficha.asegurado = persona.nombreCompleto;
    this.ficha.beneficiario = '';
    this.titulares = [];
    this.cargandoBeneficiarios = true;
    this.padron.beneficiariosDe(persona.id).subscribe({
      next: rows => { this.beneficiarios = rows.filter(p => p.derechos?.vigente); this.cargandoBeneficiarios = false; },
      error: () => { this.beneficiarios = []; this.cargandoBeneficiarios = false; this.toast.error('No se pudieron cargar los beneficiarios del titular.'); }
    });
  }
  seleccionarBeneficiario(persona: PacienteBeneficiario | null): void { this.ficha.beneficiario = persona?.nombreCompleto || ''; }
  cambiarTitular(): void { this.titularSeleccionado = null; this.titulares = []; this.beneficiarios = []; this.busquedaTitular = ''; this.ficha.beneficiario = ''; }
  cancelarEdicion(): void { this.editando = null; this.titularSeleccionado = null; this.beneficiarios = []; this.titulares = []; }
  guardarFicha(): void {
    if (!this.editando || this.guardando) return;
    this.guardando = true;
    this.internacion.actualizarDatosCuaderno(this.editando.id, this.ficha).subscribe({
      next: () => { this.guardando = false; this.editando = null; this.toast.exito('Datos del cuaderno actualizados.'); },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message || 'No se pudieron actualizar los datos del cuaderno.'); }
    });
  }
  imprimir(): void {
    const safe = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] || c));
    const rows = this.filas.map(p => `<tr><td>${safe(p.cama)}</td><td>${safe(p.servicio)}</td><td>${safe(p.nombre)}<small>CI: ${safe(p.ci)}</small></td><td>${safe(p.asegurado)}</td><td>${safe(p.beneficiario)}</td><td>${safe(p.fechaIngreso)} ${safe(p.horaIngreso)}</td><td>${safe(p.diagnostico)}</td><td>${safe(p.distrito)}</td><td>${safe(p.medico)}</td><td>${safe(p.diagnosticoEgreso)}</td><td>${p.fechaAlta ? `${safe(p.fechaAlta.slice(0, 10))} ${safe(p.fechaAlta.slice(11, 16))}` : ''}</td><td>${safe(p.observacionesCuaderno)}</td></tr>`).join('');
    const w = window.open('', '_blank', 'width=1500,height=900');
    if (!w) { this.toast.error('Permite ventanas emergentes para imprimir el cuaderno.'); return; }
    w.document.write(`<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Cuaderno de internación</title><style>@page{size:A3 landscape;margin:8mm}body{font:9px Arial;color:#111}h1{text-align:center;font-size:16px;margin:0 0 5px}p{margin:0 0 8px}table{border-collapse:collapse;width:100%;table-layout:fixed}th,td{border:1px solid #555;padding:4px;vertical-align:top;overflow-wrap:anywhere}th{font-size:8px;text-transform:uppercase}td small{display:block}.firmas{display:flex;justify-content:space-around;margin-top:38px}.firmas span{width:25%;border-top:1px solid #333;text-align:center;padding-top:5px}</style></head><body><h1>CUADERNO DE INTERNACIÓN · ${this.modoPeriodo === 'diario' ? 'DIARIO' : 'SEMANAL'}</h1><p>Período: ${safe(this.periodo.etiqueta)} · Servicio: ${safe(this.servicio || 'Todos')} · Registros: ${this.filas.length} · Impreso: ${new Date().toLocaleString('es-BO')}</p><table><thead><tr><th>Pieza</th><th>Servicio</th><th>Paciente</th><th>Asegurado</th><th>Beneficiario</th><th>Fecha y hora de ingreso</th><th>Diagnóstico de ingreso</th><th>Distrito</th><th>Médico tratante</th><th>Diagnóstico de egreso</th><th>Fecha y hora de egreso</th><th>Observaciones</th></tr></thead><tbody>${rows || '<tr><td colspan="12">Sin registros</td></tr>'}</tbody></table><div class="firmas"><span>Responsable de Enfermería</span><span>Jefatura de Enfermería</span></div><script>window.onload=()=>window.print()</script></body></html>`);
    w.document.close();
  }
}
