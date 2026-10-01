import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { AlertController } from '@ionic/angular';
import { combineLatest } from 'rxjs';
import { ReservaService } from '../../../core/services/reserva.service';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { ProductividadService, IndicadoresPeriodo } from '../../../core/services/productividad.service';
import { Reserva, MotivoInasistencia, OPCIONES_MOTIVO_INASISTENCIA } from '../../../core/models/reserva.model';
import { Asegurado } from '../../../core/models/asegurado.model';
import { ToastService } from '../../../shared/services/toast.service';

/** Fila del worklist: reserva enriquecida con datos de paciente, especialidad y médico. */
interface FilaWorklist {
  reserva: Reserva;
  asegurado?: Asegurado;
  nombre: string;
  edad: number | null;
  genero: 'M' | 'F' | null;
  especialidad: string;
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
export class DashboardPage implements OnInit {
  cargando = true;
  jornada = '';
  filtro: Filtro = 'pendientes';
  indicadoresDia: IndicadoresPeriodo | null = null;
  readonly opcionesMotivoInasistencia = OPCIONES_MOTIVO_INASISTENCIA;
  private filas: FilaWorklist[] = [];

  constructor(
    private reservaSrv: ReservaService,
    private aseguradoSrv: AseguradoService,
    private medicoSrv: MedicoService,
    private contexto: PacienteContextoService,
    private productividadSrv: ProductividadService,
    private alertController: AlertController,
    private toastService: ToastService,
    private router: Router
  ) {}

  ngOnInit(): void {
    combineLatest({
      reservas: this.reservaSrv.listarReservas(),
      asegurados: this.aseguradoSrv.listarAsegurados(),
      especialidades: this.medicoSrv.listarEspecialidades(),
      medicos: this.medicoSrv.listarMedicos()
    }).subscribe(({ reservas, asegurados, especialidades, medicos }) => {
      // La jornada = fecha más reciente presente en los datos (evita worklist vacío
      // cuando el reloj no coincide con la data estática de la demo).
      const fechas = [...new Set(reservas.map(r => r.rsr_fecha))].sort();
      this.jornada = fechas[fechas.length - 1] ?? '';

      this.filas = reservas
        .filter(r => r.rsr_fecha === this.jornada)
        .map(r => {
          const a = asegurados.find(x => x.sgr_id === r.rsr_asegurado_id);
          const esp = especialidades.find(e => e.spc_id === r.rsr_especialidad_id);
          const med = medicos.find(m => m.mdc_id === r.rsr_medico_id);
          return {
            reserva: r,
            asegurado: a,
            nombre: a ? `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}` : `Asegurado #${r.rsr_asegurado_id}`,
            edad: a ? this.edad(a.sgr_fecha_nacimiento) : null,
            genero: a ? a.sgr_genero : null,
            especialidad: esp?.spc_nombre ?? '—',
            medico: med ? `Dr(a). ${med.mdc_apellido_paterno}` : '—',
            hora: r.rsr_hora,
            estado: r.rsr_estado,
            motivo: r.rsr_observaciones
          } as FilaWorklist;
        })
        .sort((x, y) => x.hora.localeCompare(y.hora));

      if (this.jornada) {
        this.productividadSrv.indicadoresPeriodo(this.jornada, this.jornada)
          .subscribe(ind => this.indicadoresDia = ind);
      }

      this.cargando = false;
    });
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
    if (fila.asegurado) {
      this.contexto.establecerDesdeAsegurado(fila.asegurado, fila.reserva.rsr_id);
    }
    this.router.navigate(['/consulta-externa/signos-vitales']);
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

  private edad(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let e = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) e--;
    return e;
  }
}
