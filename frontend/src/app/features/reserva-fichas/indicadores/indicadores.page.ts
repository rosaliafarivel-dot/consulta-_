import { Component, OnDestroy, OnInit } from '@angular/core';
import { combineLatest, forkJoin, Subscription } from 'rxjs';
import {
  ProductividadService,
  IndicadoresPeriodo,
  ProductividadMedico,
  InasistenciaPorMotivo,
  FiltroProductividad
} from '../../../core/services/productividad.service';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { Medico, Especialidad, Establecimiento } from '../../../core/models/medico.model';
import { MotivoInasistencia } from '../../../core/models/reserva.model';
import { ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
import { TonoStat } from '../../../shared/components/stat-card/stat-card.component';
import { AusenciaService } from '../../../core/services/ausencia.service';

const ETIQUETAS_MOTIVO: Record<MotivoInasistencia | 'sin_especificar', string> = {
  no_llego: 'No llegó',
  no_localizado: 'No localizado',
  cambio_cita: 'Cambió de cita',
  fallecido: 'Fallecido',
  otro: 'Otro',
  sin_especificar: 'Sin especificar'
};

@Component({
  standalone: false,
  selector: 'app-indicadores',
  templateUrl: './indicadores.page.html',
  styleUrls: ['./indicadores.page.scss']
})
export class IndicadoresPage implements OnInit, OnDestroy {
  cargando = true;
  error = false;
  private inicio?: Subscription;
  private consulta?: Subscription;

  readonly metricas = [
    { clave: 'atendidas', etiqueta: 'Atendidas' },
    { clave: 'inasistencias', etiqueta: 'Inasistencias' },
    { clave: 'noAsignadas', etiqueta: 'No asignadas' },
  ] as const;
  metrica: 'atendidas' | 'inasistencias' | 'noAsignadas' = 'atendidas';
  medicoGrafico: number | null = null;
  motivoGrafico: InasistenciaPorMotivo | null = null;
  filasProductividad: Record<string, unknown>[] = [];

  rangoManual = false;
  desde = '';
  hasta = '';
  especialidadId: number | null = null;
  medicoId: number | null = null;
  establecimientoId: number | null = null;

  medicos: Medico[] = [];
  especialidades: Especialidad[] = [];
  establecimientos: Establecimiento[] = [];

  indicadores: IndicadoresPeriodo | null = null;
  productividadMedicos: ProductividadMedico[] = [];
  inasistenciasPorMotivo: InasistenciaPorMotivo[] = [];

  readonly columnasProductividad: ColumnaTabla[] = [
    { clave: 'medico', titulo: 'Médico' },
    { clave: 'especialidad', titulo: 'Especialidad' },
    { clave: '_capacidad', titulo: 'Capacidad', numerico: true },
    { clave: 'diasAusencia', titulo: 'Días de ausencia médica', numerico: true },
    { clave: 'capacidadPerdidaPorAusencias', titulo: 'Cupos perdidos por ausencia', numerico: true },
    { clave: 'atendidas', titulo: 'Atendidas', numerico: true },
    { clave: 'inasistencias', titulo: 'Inasistencias', numerico: true },
    { clave: 'noAsignadas', titulo: 'No asignadas', numerico: true },
    { clave: '_ocupacion', titulo: 'Ocupación', numerico: true }
  ];

  constructor(
    private productividadSrv: ProductividadService,
    private medicoSrv: MedicoService,
    private reservaSrv: ReservaService,
    private ausenciaSrv: AusenciaService
  ) {}

  ngOnInit(): void {
    this.inicializar();
  }

  ngOnDestroy(): void {
    this.inicio?.unsubscribe();
    this.consulta?.unsubscribe();
  }

  ionViewWillEnter(): void {
    if (this.desde && this.hasta) this.inicializar();
  }

  inicializar(): void {
    this.inicio?.unsubscribe();
    this.cargando = true;
    this.error = false;
    this.inicio = combineLatest({
      reservas: this.reservaSrv.listarReservas(),
      medicos: this.medicoSrv.listarMedicos(),
      especialidades: this.medicoSrv.listarEspecialidades(),
      establecimientos: this.medicoSrv.listarEstablecimientos(),
      ausencias: this.ausenciaSrv.consultarAusencias()
    }).subscribe({ next: ({ reservas, medicos, especialidades, establecimientos, ausencias }) => {
      this.medicos = medicos;
      this.especialidades = especialidades;
      this.establecimientos = establecimientos;

      const fechas = [
        ...reservas.map(r => r.rsr_fecha.slice(0, 10)),
        ...ausencias.map(a => a.aus_fecha_desde),
        ...ausencias.map(a => a.aus_fecha_hasta)
      ];
      const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts().filter(p => p.type !== 'literal');
      const fechaActual = ['year', 'month', 'day'].map(tipo => hoy.find(p => p.type === tipo)?.value).join('-');
      fechas.push(fechaActual);
      fechas.sort();
      if (!this.rangoManual) {
        this.desde = fechas[0];
        this.hasta = fechas[fechas.length - 1];
      }

      this.aplicarFiltros();
    }, error: () => this.mostrarError() });
  }

  aplicarFiltros(): void {
    this.consulta?.unsubscribe();
    this.error = false;
    this.indicadores = null;
    this.medicoGrafico = null;
    this.motivoGrafico = null;
    if (!this.desde || !this.hasta || this.desde > this.hasta) {
      this.cargando = false;
      return;
    }
    this.cargando = true;

    const filtro: FiltroProductividad = {
      medicoId: this.medicoId ?? undefined,
      especialidadId: this.especialidadId ?? undefined,
      establecimientoId: this.establecimientoId ?? undefined
    };

    this.consulta = forkJoin([
      this.productividadSrv.indicadoresPeriodo(this.desde, this.hasta, filtro),
      this.productividadSrv.productividadPorMedico(this.desde, this.hasta, filtro),
      this.productividadSrv.inasistenciasPorMotivo(this.desde, this.hasta, filtro)
    ]).subscribe({ next: ([indicadores, productividad, motivos]) => {
      this.indicadores = indicadores;
      this.productividadMedicos = productividad;
      this.inasistenciasPorMotivo = motivos;
      this.actualizarTabla();
      this.cargando = false;
    }, error: () => this.mostrarError() });
  }

  get medicosGrafico(): ProductividadMedico[] {
    return [...this.productividadMedicos].filter(p => p[this.metrica] > 0)
      .sort((a, b) => b[this.metrica] - a[this.metrica]).slice(0, 8);
  }

  get maximoGrafico(): number {
    return Math.max(1, ...this.productividadMedicos.map(p => p[this.metrica]));
  }

  get totalMotivos(): number {
    return this.inasistenciasPorMotivo.reduce((total, motivo) => total + motivo.cantidad, 0);
  }

  elegirMedico(id: number | null): void {
    this.medicoGrafico = this.medicoGrafico === id ? null : id;
    this.actualizarTabla();
  }

  cambiarMetrica(metrica: typeof this.metrica): void {
    this.metrica = metrica;
    this.elegirMedico(null);
  }

  private actualizarTabla(): void {
    this.filasProductividad = this.productividadMedicos.filter(p => this.medicoGrafico === null || p.medicoId === this.medicoGrafico).map(p => ({
      ...p,
      id: p.medicoId,
      _capacidad: p.capacidadInstalada,
      _ocupacion: this.porcentaje(p.tasaOcupacion)
    }));
  }

  private mostrarError(): void {
    this.cargando = false;
    this.error = true;
  }

  etiquetaMotivo(motivo: MotivoInasistencia | 'sin_especificar'): string {
    return ETIQUETAS_MOTIVO[motivo] ?? motivo;
  }

  porcentaje(valor: number): string {
    return new Intl.NumberFormat('es-BO', { style: 'percent', maximumFractionDigits: 2 }).format(valor);
  }

  tonoOcupacion(): TonoStat {
    const t = this.indicadores?.tasaOcupacion ?? 0;
    if (t >= 0.85) return 'success';
    if (t >= 0.6) return 'warning';
    return 'danger';
  }

  tonoInasistencia(): TonoStat {
    const t = this.indicadores?.tasaInasistencia ?? 0;
    if (t <= 0.05) return 'success';
    if (t <= 0.15) return 'warning';
    return 'danger';
  }
}
