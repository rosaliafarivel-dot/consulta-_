import { Component, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { BehaviorSubject, Subject, combineLatest, forkJoin, of } from 'rxjs';
import { catchError, map, switchMap, takeUntil } from 'rxjs/operators';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { Especialidad, Medico } from '../../../core/models/medico.model';
import { ProductividadService, IndicadoresPeriodo } from '../../../core/services/productividad.service';
import { ConsultaExternaService } from '../../../core/services/consulta-externa.service';
import { Reserva, MotivoInasistencia, OPCIONES_MOTIVO_INASISTENCIA } from '../../../core/models/reserva.model';
import { Paciente } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';
import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';
import { codigoEspecialidad } from '../../../core/utils/especialidades.util';

/** Fila del worklist: reserva enriquecida con datos de paciente, especialidad y médico. */
interface FilaWorklist {
  reserva: Reserva;
  paciente?: Paciente;
  nombre: string;
  edad: number | null;
  genero: 'M' | 'F' | null;
  especialidad: string;
  especialidadCodigo: string | null;
  medico: string;
  hora: string;
  estado: Reserva['rsr_estado'];
  motivo: string;
}

type Filtro = 'todas';

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnInit, OnDestroy {
  cargando = true;
  readonly fechaHoy = this.fechaLocalHoy();
  jornada = this.fechaHoy;
  ultimaFechaConDatos: string | null = null;
  filtro: Filtro = 'todas';
  indicadoresDia: IndicadoresPeriodo | null = null;
  carnetsRetenidosCount = 0;
  carnetsVencidosCount = 0;
  readonly opcionesMotivoInasistencia = OPCIONES_MOTIVO_INASISTENCIA;
  private filas: FilaWorklist[] = [];
  private readonly fecha$ = new BehaviorSubject<string>(this.fechaHoy);
  private readonly destruir$ = new Subject<void>();

  constructor(
    private reservaSrv: ReservaService,
    private padron: PadronService,
    private medicoSrv: MedicoService,
    private contexto: PacienteContextoService,
    private productividadSrv: ProductividadService,
    private consultaExternaSrv: ConsultaExternaService,
    private alertController: AlertController,
    private toastService: ToastService,
    private router: Router
  ) {}

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  ngOnInit(): void {
    this.cargarContadorGarantias();
    this.consultaExternaSrv.cambiosGarantia$.pipe(
      takeUntil(this.destruir$)
    ).subscribe(() => this.cargarContadorGarantias());

    this.reservaSrv.listarReservas().pipe(
      catchError(() => of([] as Reserva[])),
      takeUntil(this.destruir$)
    ).subscribe(todas => {
      const fechas = [...new Set(todas.map(r => r.rsr_fecha))].sort();
      this.ultimaFechaConDatos = fechas[fechas.length - 1] ?? null;
    });

    combineLatest({
      fecha: this.fecha$,
      especialidades: this.medicoSrv.listarEspecialidades(),
      medicos: this.medicoSrv.listarMedicos()
    }).pipe(
      switchMap(({ fecha, especialidades, medicos }) => {
        this.cargando = true;
        this.jornada = fecha;
        return this.reservaSrv.reservasEnRango(fecha, fecha).pipe(
          catchError(() => of([] as Reserva[])),
          switchMap(delDia => {
            if (delDia.length === 0) return of([] as FilaWorklist[]);
            return forkJoin(delDia.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
              // Una persona que ya no está en el padrón deja la fila con datos mínimos.
              catchError(() => of(null)),
              map(p => this.armarFila(r, p, especialidades, medicos))
            )));
          })
        );
      }),
      takeUntil(this.destruir$)
    ).subscribe({
      next: filas => {
        this.filas = filas.sort((x, y) => x.hora.localeCompare(y.hora));

        if (this.jornada) {
          this.productividadSrv.indicadoresPeriodo(this.jornada, this.jornada)
            .pipe(catchError(() => of(null)), takeUntil(this.destruir$))
            .subscribe(ind => this.indicadoresDia = ind);
        }

        this.cargando = false;
      },
      error: () => {
        this.filas = [];
        this.cargando = false;
      }
    });
  }

  get esHoy(): boolean {
    return this.jornada === this.fechaHoy;
  }

  cambiarFecha(fecha: string): void {
    const limpia = (fecha || '').trim();
    if (!limpia) return;
    this.fecha$.next(limpia);
  }

  ionViewWillEnter(): void {
    this.cargarContadorGarantias();
    this.fecha$.next(this.jornada || this.fechaHoy);
  }

  private cargarContadorGarantias(): void {
    this.consultaExternaSrv.listarCarpetasGarantia(true).pipe(
      catchError(() => of([])),
      takeUntil(this.destruir$)
    ).subscribe(lista => {
      this.carnetsRetenidosCount = lista.length;
      this.carnetsVencidosCount = lista.filter(c => c.cgc_plazo_vencido).length;
    });
  }

  recargarFechaActual(): void {
    this.cargarContadorGarantias();
    this.fecha$.next(this.jornada || this.fechaHoy);
  }

  irAHoy(): void {
    this.fecha$.next(this.fechaHoy);
  }

  irAUltimaFecha(): void {
    if (this.ultimaFechaConDatos) {
      this.fecha$.next(this.ultimaFechaConDatos);
    }
  }

  private fechaLocalHoy(): string {
    const ahora = new Date();
    const y = ahora.getFullYear();
    const m = String(ahora.getMonth() + 1).padStart(2, '0');
    const d = String(ahora.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  private armarFila(r: Reserva, p: Paciente | null, especialidades: Especialidad[], medicos: Medico[]): FilaWorklist {
    const esp = especialidades.find(e => e.spc_id === r.rsr_especialidad_id);
    const med = medicos.find(m => m.mdc_id === r.rsr_medico_id);
    return {
      reserva: r,
      paciente: p ?? undefined,
      nombre: p ? p.nombreCompleto : `Paciente #${r.rsr_persona_id}`,
      edad: p ? p.edad : null,
      genero: p ? p.sexo : null,
      especialidad: esp?.spc_nombre ?? '—',
      especialidadCodigo: codigoEspecialidad(especialidades, r.rsr_especialidad_id),
      medico: med ? `Dr(a). ${med.mdc_apellido_paterno}` : '—',
      hora: r.rsr_hora,
      estado: r.rsr_estado,
      motivo: r.rsr_observaciones
    };
  }

  get filasFiltradas(): FilaWorklist[] {
    return this.filas;
  }

  get totalAtendidas(): number {
    return this.filas.filter(f => f.estado === 'atendida').length;
  }

  get totalPendientes(): number {
    return this.filas.filter(f => this.esPendiente(f.estado)).length;
  }

  get total(): number {
    return this.filas.length;
  }

  private esPendiente(estado: Reserva['rsr_estado']): boolean {
    return estado === 'pendiente' || estado === 'confirmada';
  }

  colorEstado(estado: Reserva['rsr_estado']): string {
    const mapa: Record<Reserva['rsr_estado'], string> = {
      pendiente: 'warning',
      confirmada: 'primary',
      atendida: 'success',
      cancelada: 'medium',
      no_asistio: 'danger'
    };
    return mapa[estado] ?? 'medium';
  }

  iconoEstado(estado: Reserva['rsr_estado']): string {
    const mapa: Record<Reserva['rsr_estado'], string> = {
      pendiente: 'time-outline',
      confirmada: 'checkmark-circle-outline',
      atendida: 'checkmark-done-outline',
      cancelada: 'ban-outline',
      no_asistio: 'close-circle-outline'
    };
    return mapa[estado] ?? 'ellipse-outline';
  }

  textoEstado(estado: Reserva['rsr_estado']): string {
    const mapa: Record<Reserva['rsr_estado'], string> = {
      pendiente: 'Por confirmar',
      confirmada: 'En espera',
      atendida: 'Atendida',
      cancelada: 'Cancelada',
      no_asistio: 'No asistió'
    };
    return mapa[estado] ?? estado;
  }

  /** Carga el paciente al contexto y avanza al primer paso de la atención. */
  atender(fila: FilaWorklist): void {
    if (!fila.paciente || !fila.paciente.derechos.vigente) {
      this.toastService.error('Solo pueden atenderse afiliados verificados con derechos vigentes o en cesantía.');
      return;
    }
    this.contexto.establecerDesdePaciente(fila.paciente, fila.reserva.rsr_id, fila.reserva.rsr_especialidad_id);
    this.router.navigate([fila.especialidadCodigo === CODIGO_ESPECIALIDAD.ODONTOLOGIA
      ? '/consulta-externa/consulta'
      : '/consulta-externa/signos-vitales']);
  }

  irA(ruta: string, queryParams?: Record<string, string>): void {
    this.router.navigate([ruta], queryParams ? { queryParams } : undefined);
  }

  puedeMarcarInasistencia(estado: Reserva['rsr_estado']): boolean {
    return estado === 'pendiente' || estado === 'confirmada';
  }

  /** Pide el motivo y marca la reserva de la fila como no_asistio, sin navegar a la atención. */
  async marcarInasistencia(fila: FilaWorklist): Promise<void> {
    const alert = await this.alertController.create({
      header: 'Motivo de inasistencia',
      subHeader: fila.nombre,
      inputs: this.opcionesMotivoInasistencia.map((op, i) => ({
        type: 'radio',
        label: op.etiqueta,
        value: op.valor,
        checked: i === 0
      })),
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Confirmar', role: 'confirm' }
      ]
    });
    await alert.present();

    const { role, data } = await alert.onDidDismiss();
    if (role !== 'confirm') return;

    const motivo = data?.values as MotivoInasistencia | undefined;
    this.reservaSrv.actualizarEstado(fila.reserva.rsr_id, 'no_asistio', { motivoInasistencia: motivo }).subscribe({
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la inasistencia.')
    });
  }
}
