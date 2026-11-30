import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Especialidad, Medico } from '../../../core/models/medico.model';
import { Reserva } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ToastService } from '../../../shared/services/toast.service';
import { etiquetaEstado, filtrarCitas, FiltrosCalendario, hoyIso, SIN_FILTROS } from '../calendario/calendario.util';
import {
  COLUMNAS_REPORTE, csvReporte, FilaReporte, filasReporte, htmlWord, nombreArchivoReporte, Rango, rangoPredefinido,
  tituloRango, totalesPorEstado, TotalEstado,
} from './reporte-citas.util';

const POR_PAGINA = 50;

@Component({
  standalone: false,
  selector: 'app-reporte-citas',
  templateUrl: './reporte-citas.page.html',
  styleUrls: ['./reporte-citas.page.scss']
})
export class ReporteCitasPage implements OnInit {
  readonly estados = ['todas', 'pendiente', 'confirmada', 'atendida', 'cancelada', 'no_asistio'];
  readonly columnas = COLUMNAS_REPORTE;
  readonly etiquetaEstado = etiquetaEstado;
  readonly atajos: { valor: Rango; etiqueta: string }[] = [
    { valor: 'hoy', etiqueta: 'Hoy' },
    { valor: 'semana', etiqueta: 'Esta semana' },
    { valor: 'mes', etiqueta: 'Este mes' },
    { valor: 'mes_anterior', etiqueta: 'Mes anterior' },
    { valor: 'anteriores', etiqueta: 'Citas anteriores' },
  ];

  desde = '';
  hasta = '';
  atajoActivo: Rango | null = 'mes';
  filtros: FiltrosCalendario = { ...SIN_FILTROS };

  medicos: Medico[] = [];
  especialidades: Especialidad[] = [];

  cargando = true;
  error = false;
  private reservas: Reserva[] = [];

  filas: FilaReporte[] = [];
  totales: TotalEstado[] = [];
  pagina = 1;

  constructor(
    private reservaService: ReservaService,
    private medicoService: MedicoService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.aplicarAtajo('mes');
    combineLatest([this.medicoService.listarMedicos(), this.medicoService.listarEspecialidades()])
      .subscribe(([medicos, especialidades]) => {
        this.medicos = medicos;
        this.especialidades = especialidades;
        this.armar();
      });
  }

  // ── Rango ──────────────────────────────────────────────────────────

  aplicarAtajo(atajo: Rango): void {
    const { desde, hasta } = rangoPredefinido(atajo, hoyIso());
    this.desde = desde;
    this.hasta = hasta;
    this.atajoActivo = atajo;
    this.cargar();
  }

  /** Cambio manual de fechas: deja de ser un atajo. */
  cambioFechas(): void {
    this.atajoActivo = null;
    if (this.rangoValido) this.cargar();
  }

  get rangoValido(): boolean {
    return !!this.desde && !!this.hasta && this.desde <= this.hasta;
  }

  get tituloPeriodo(): string {
    return this.rangoValido ? tituloRango(this.desde, this.hasta) : '';
  }

  // ── Datos ──────────────────────────────────────────────────────────

  cargar(): void {
    if (!this.rangoValido) return;
    this.cargando = true;
    this.error = false;
    this.reservaService.reservasEnRango(this.desde, this.hasta).subscribe({
      next: reservas => { this.reservas = reservas; this.cargando = false; this.armar(); },
      error: () => { this.cargando = false; this.error = true; }
    });
  }

  /** Aplica los filtros a lo ya cargado; no toca la red. */
  armar(): void {
    const visibles = filtrarCitas(this.reservas, this.filtros, id => this.nombreMedico(id));
    this.filas = filasReporte(visibles, { medico: id => this.nombreMedico(id), especialidad: id => this.nombreEspecialidad(id) });
    this.totales = totalesPorEstado(visibles);
    this.pagina = 1;
  }

  limpiarFiltros(): void {
    this.filtros = { ...SIN_FILTROS };
    this.armar();
  }

  get hayFiltros(): boolean {
    const f = this.filtros;
    return f.medicoId !== null || f.especialidadId !== null || f.estado !== 'todas' || f.texto.trim() !== '';
  }

  nombreMedico(id: number): string {
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `Dr. ${m.mdc_apellido_paterno}, ${m.mdc_nombre}` : `Médico #${id}`;
  }

  nombreEspecialidad(id: number): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? `Especialidad #${id}`;
  }

  // ── Tabla ──────────────────────────────────────────────────────────

  get totalPaginas(): number {
    return Math.max(1, Math.ceil(this.filas.length / POR_PAGINA));
  }

  get filasPagina(): FilaReporte[] {
    return this.filas.slice((this.pagina - 1) * POR_PAGINA, this.pagina * POR_PAGINA);
  }

  irAPagina(n: number): void {
    if (n >= 1 && n <= this.totalPaginas) this.pagina = n;
  }

  // ── Exportar ───────────────────────────────────────────────────────

  /** Líneas que describen qué se filtró: el informe impreso tiene que decir de qué es. */
  descripcionFiltros(): string[] {
    const f = this.filtros;
    const lineas = [`Período: ${this.tituloPeriodo}`];
    if (f.medicoId !== null) lineas.push(`Médico: ${this.nombreMedico(f.medicoId)}`);
    if (f.especialidadId !== null) lineas.push(`Especialidad: ${this.nombreEspecialidad(f.especialidadId)}`);
    if (f.estado !== 'todas') lineas.push(`Estado: ${etiquetaEstado(f.estado)}`);
    if (f.texto.trim()) lineas.push(`Búsqueda: ${f.texto.trim()}`);
    return lineas;
  }

  exportarWord(): void {
    const ahora = new Date();
    const pad = (n: number): string => String(n).padStart(2, '0');
    const html = htmlWord({
      titulo: 'Reporte de citas',
      filtros: this.descripcionFiltros(),
      generado: `${pad(ahora.getDate())}/${pad(ahora.getMonth() + 1)}/${ahora.getFullYear()} ${pad(ahora.getHours())}:${pad(ahora.getMinutes())}`,
      filas: this.filas,
      totales: this.totales,
    });
    this.descargar(new Blob([`\uFEFF${html}`], { type: 'application/msword' }), nombreArchivoReporte(this.desde, this.hasta, 'doc'));
  }

  exportarCsv(): void {
    this.descargar(new Blob([csvReporte(this.filas)], { type: 'text/csv;charset=utf-8' }), nombreArchivoReporte(this.desde, this.hasta, 'csv'));
  }

  private descargar(blob: Blob, nombre: string): void {
    if (this.filas.length === 0) { void this.toast.error('No hay citas para exportar'); return; }
    const enlace = document.createElement('a');
    enlace.href = URL.createObjectURL(blob);
    enlace.download = nombre;
    document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    // Se libera después del clic: revocarla antes cancelaría la descarga en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(enlace.href), 10_000);
  }
}
