import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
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
export class IndicadoresPage implements OnInit {
  cargando = true;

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
    { clave: 'atendidas', titulo: 'Atendidas', numerico: true },
    { clave: 'inasistencias', titulo: 'Inasistencias', numerico: true },
    { clave: 'noAsignadas', titulo: 'No asignadas', numerico: true },
    { clave: '_ocupacion', titulo: 'Ocupación', numerico: true }
  ];

  constructor(
    private productividadSrv: ProductividadService,
    private medicoSrv: MedicoService,
    private reservaSrv: ReservaService
  ) {}

  ngOnInit(): void {
    combineLatest({
      reservas: this.reservaSrv.listarReservas(),
      medicos: this.medicoSrv.listarMedicos(),
      especialidades: this.medicoSrv.listarEspecialidades(),
      establecimientos: this.medicoSrv.listarEstablecimientos()
    }).subscribe(({ reservas, medicos, especialidades, establecimientos }) => {
      this.medicos = medicos;
      this.especialidades = especialidades;
      this.establecimientos = establecimientos;

      // Rango por defecto: todo el período con datos, para no mostrar un panel
      // vacío cuando la fecha del sistema no coincide con la data estática.
      const fechas = [...new Set(reservas.map(r => r.rsr_fecha))].sort();
      this.desde = fechas[0] ?? '';
      this.hasta = fechas[fechas.length - 1] ?? '';

      this.aplicarFiltros();
    });
  }

  aplicarFiltros(): void {
    if (!this.desde || !this.hasta) return;
    this.cargando = true;

    const filtro: FiltroProductividad = {
      medicoId: this.medicoId ?? undefined,
      especialidadId: this.especialidadId ?? undefined,
      establecimientoId: this.establecimientoId ?? undefined
    };

    combineLatest({
      indicadores: this.productividadSrv.indicadoresPeriodo(this.desde, this.hasta, filtro),
      productividad: this.productividadSrv.productividadPorMedico(this.desde, this.hasta, filtro),
      motivos: this.productividadSrv.inasistenciasPorMotivo(this.desde, this.hasta, filtro)
    }).subscribe(({ indicadores, productividad, motivos }) => {
      this.indicadores = indicadores;
      this.productividadMedicos = productividad;
      this.inasistenciasPorMotivo = motivos;
      this.cargando = false;
    });
  }

  get filasProductividad(): Record<string, any>[] {
    return this.productividadMedicos.map(p => ({
      ...p,
      _capacidad: p.capacidadInstalada,
      _ocupacion: `${Math.round(p.tasaOcupacion * 100)}%`
    }));
  }

  get maxInasistenciasMotivo(): number {
    return Math.max(1, ...this.inasistenciasPorMotivo.map(m => m.cantidad));
  }

  porcentajeMotivo(cantidad: number): number {
    return Math.round((cantidad / this.maxInasistenciasMotivo) * 100);
  }

  etiquetaMotivo(motivo: MotivoInasistencia | 'sin_especificar'): string {
    return ETIQUETAS_MOTIVO[motivo] ?? motivo;
  }

  porcentaje(valor: number): string {
    return `${Math.round(valor * 100)}%`;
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
