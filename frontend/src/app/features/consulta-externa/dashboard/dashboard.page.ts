import { Component, OnDestroy } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { BehaviorSubject, combineLatest, forkJoin, of, Subject, Subscription } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { ReservaService } from '../../../core/services/reserva.service';
import { PadronService } from '../../../core/services/padron.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { Especialidad, Medico } from '../../../core/models/medico.model';
import { ProductividadService, IndicadoresPeriodo } from '../../../core/services/productividad.service';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { FichajeService } from '../../fichaje/fichaje.service';
import { Interconsulta } from '../../../core/models/clinico.model';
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

type Filtro = 'pendientes' | 'todas';

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnDestroy {
  private listado?: Subscription;
  cargando = true;
  jornada = '';
  filtro: Filtro = 'pendientes';
  indicadoresDia: IndicadoresPeriodo | null = null;
  readonly opcionesMotivoInasistencia = OPCIONES_MOTIVO_INASISTENCIA;
  // [PREVIEW cbc7d79] Fecha local, refresco reactivo y métricas (aditivo)
  readonly fechaHoy = this.fechaLocalHoy();
  soloFechaSeleccionada = true;
  private readonly recargar$ = new BehaviorSubject<void>(undefined);
  private readonly destruir$ = new Subject<void>();
  derivacionesDm11: Interconsulta[] = [];
  generandoDm11 = false;
  llamadosTv = new Set<number>();
  llamandoId: number | null = null;
  private filas: FilaWorklist[] = [];

  constructor(
    private reservaSrv: ReservaService,
    private padron: PadronService,
    private medicoSrv: MedicoService,
    private contexto: PacienteContextoService,
    private productividadSrv: ProductividadService,
    private interconsultaSrv: InterconsultaService,
    private fichajeSrv: FichajeService,
    private alertController: AlertController,
    private toastService: ToastService,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  protected fechaLocalHoy(): string {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  }

  protected recalcularMetricas(): void {
    this.recargar$.next(undefined);
  }

  ionViewWillEnter(): void {
    this.listado?.unsubscribe();
    this.jornada = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
    this.cargando = true;
    this.interconsultaSrv.listarInterconsultas().pipe(catchError(() => of([] as Interconsulta[])))
      .subscribe(lista => this.derivacionesDm11 = lista);
    this.listado = combineLatest({
      reservas: this.reservaSrv.reservasEnRango(this.jornada, this.jornada),
      especialidades: this.medicoSrv.listarEspecialidades(),
      medicos: this.medicoSrv.listarMedicos()
    }).pipe(
      switchMap(({ reservas, especialidades, medicos }) => {
        const delDia = reservas.filter(r => r.rsr_fecha === this.jornada);

        if (delDia.length === 0) return of([] as FilaWorklist[]);

        return forkJoin(delDia.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
          // Una persona que ya no está en el padrón deja la fila con datos mínimos.
          catchError(() => of(null)),
          map(p => this.armarFila(r, p, especialidades, medicos))
        )));
      })
    ).subscribe({
      next: filas => {
        this.filas = filas.sort((x, y) => x.hora.localeCompare(y.hora));

        if (this.jornada) {
          this.productividadSrv.indicadoresPeriodo(this.jornada, this.jornada)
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

  ngOnDestroy(): void {
    this.listado?.unsubscribe();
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
    return this.filtro === 'pendientes'
      ? this.filas.filter(f => this.esPendiente(f.estado))
      : this.filas;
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

  textoEstado(estado: Reserva['rsr_estado'], etapa: Reserva['rsr_fichaje_estado']): string {
    if (etapa === 'ESPERA_SIGNOS') return 'Espera signos vitales';
    if (etapa === 'ESPERA_CONSULTORIO') return 'Espera consulta';
    if (etapa === 'EN_CONSULTA') return 'En consulta';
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
    const etapa = fila.reserva.rsr_fichaje_estado;
    if (etapa === 'FINALIZADA') return;
    if (etapa) {
      const seccion = etapa === 'ESPERA_SIGNOS' ? 'signos-vitales' : 'consultorios';
      const ruta = ['/consulta-externa/fichaje', seccion];
      if (etapa === 'ESPERA_SIGNOS') ruta.push('registro', String(fila.reserva.rsr_id));
      if (etapa === 'EN_CONSULTA') ruta.push('atencion', String(fila.reserva.rsr_id));
      void this.router.navigate(ruta);
      return;
    }
    if (fila.paciente) {
      this.contexto.establecerDesdePaciente(fila.paciente, fila.reserva.rsr_id, fila.especialidadCodigo);
    }
    this.router.navigate([fila.especialidadCodigo === CODIGO_ESPECIALIDAD.ODONTOLOGIA
      ? '/consulta-externa/consulta'
      : '/consulta-externa/signos-vitales']);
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
      next: () => this.ionViewWillEnter(),
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la inasistencia.')
    });
  }

  abrirPdfDm11(interconsultaId: number): void {
    if (this.generandoDm11) return;
    this.generandoDm11 = true;
    this.interconsultaSrv.descargarHojaDerivacionPdf(interconsultaId).subscribe({
      next: resp => {
        this.generandoDm11 = false;
        const blob = resp.body;
        if (!blob) {
          this.toastService.error('No se recibió el PDF del Form. DM-11.');
          return;
        }
        window.open(URL.createObjectURL(blob), '_blank', 'noopener');
        this.toastService.exito('Form. DM-11 generado correctamente.');
      },
      error: err => {
        this.generandoDm11 = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo generar el PDF DM-11.');
      }
    });
  }

  irADetalleDerivaciones(): void {
    void this.router.navigate(['/consulta-externa/interconsultas']);
  }

  abrirPantallaTv(): void {
    window.open('/consulta-externa/llamados', '_blank', 'noopener');
  }

  llamarEnTv(fila: FilaWorklist): void {
    const reservaId = fila.reserva.rsr_id;
    if (!reservaId || this.llamandoId === reservaId) return;
    this.llamandoId = reservaId;
    const estadoFichaje = fila.reserva.rsr_fichaje_estado;
    const destino = estadoFichaje === 'ESPERA_SIGNOS'
      ? `Signos Vitales · ${fila.nombre}`
      : `Consultorio · ${fila.especialidad} · ${fila.medico} · ${fila.nombre}`;
    this.fichajeSrv.llamarEnTv(reservaId, destino).subscribe({
      next: () => {
        this.llamandoId = null;
        this.llamadosTv.add(reservaId);
        this.toastService.exito(`${fila.nombre} llamado en Pantalla TV.`);
      },
      error: err => {
        this.llamandoId = null;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo enviar el llamado a Pantalla TV.');
      }
    });
  }
}
