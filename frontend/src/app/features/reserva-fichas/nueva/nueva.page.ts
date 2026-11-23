import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Especialidad } from '../../../core/models/medico.model';
import { DisponibilidadPlanificacion, ModalidadCita } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PlanificacionService } from '../../../core/services/planificacion.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente, ResultadoDerechos } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';
import { TIPOS_DOCUMENTO } from '../../afiliacion/estados-afiliacion';

@Component({
  standalone: false,
  selector: 'app-nueva-reserva',
  templateUrl: './nueva.page.html',
  styleUrls: ['./nueva.page.scss']
})
export class NuevaReservaPage implements OnInit {
  especialidades: Especialidad[] = [];
  cargando = true;

  readonly tiposDocumento = [{ valor: 'AUTO', etiqueta: 'Todos los documentos (CI, CN, CE…)' }, ...TIPOS_DOCUMENTO];
  tipoDocumento = 'AUTO';
  private consultaPersona = 0;
  ciBusqueda = '';
  complementoBusqueda = '';
  buscandoPersona = false;
  personaEncontrada: Paciente | null = null;
  coincidencias: NonNullable<ResultadoDerechos['coincidencias']> = [];
  /** Mensaje visual inline cuando no se encuentra a la persona o el complemento no coincide. */
  mensajeNoEncontrado = '';

  /** Se llega aquí desde la agenda o desde el menú; determina a dónde se vuelve. */
  vieneDeAgenda = false;
  /** Fecha de la cita creada, para posicionar la agenda al volver. */
  fechaCreada = '';

  /** Bloques planificados activos que matchean la especialidad elegida. */
  bloques: DisponibilidadPlanificacion[] = [];
  /** Fechas distintas de `bloques`, para el selector de días. */
  fechasDisponibles: { fecha: string; fechaObj: Date }[] = [];
  /** Bloques del día elegido (puede haber más de un médico el mismo día). */
  bloquesDelDia: DisponibilidadPlanificacion[] = [];
  bloqueSeleccionado: DisponibilidadPlanificacion | null = null;

  form = {
    especialidadId: null as number | null,
    fecha: '',
    hora: '',
    modalidad: 'presencial' as ModalidadCita,
    observaciones: ''
  };

  enviado = false;
  guardando = false;

  constructor(
    private medicoService: MedicoService,
    private reservaService: ReservaService,
    private planificacionService: PlanificacionService,
    private padron: PadronService,
    private toastService: ToastService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.vieneDeAgenda = this.route.snapshot.queryParamMap.get('volverA') === 'agenda';

    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.cargando = false;
    });
  }

  /** Una sola búsqueda en el padrón: titulares y beneficiarios son la misma entidad. */
  buscarPersona(): void {
    const entrada = this.ciBusqueda.trim();
    const prefijo = /^(CI|CN|CE)\s+(.+)$/i.exec(entrada);
    const ci = prefijo ? prefijo[2] : entrada;
    if (prefijo) this.tipoDocumento = prefijo[1].toUpperCase();
    if (!ci) return;
    this.buscandoPersona = true;
    this.personaEncontrada = null;
    this.coincidencias = [];
    this.mensajeNoEncontrado = '';

    const complemento = this.complementoBusqueda.trim();
    const consulta = ++this.consultaPersona;
    const tipoDocumento = this.tipoDocumento;

    // El complemento va al servidor: filtrarlo sólo acá dejaba fuera a quien lo
    // tuviera registrado, porque la consulta exigía complemento nulo.
    this.padron.verificarDerechos(ci, tipoDocumento, ['AUTO', 'CI'].includes(tipoDocumento) ? complemento || undefined : undefined).subscribe({
      next: resultado => {
        if (consulta !== this.consultaPersona) return;
        this.buscandoPersona = false;
        if (!resultado.paciente) {
          this.coincidencias = resultado.coincidencias ?? [];
          // Con varias coincidencias el servidor explica que falta el
          // complemento; ese mensaje es más útil que "no se encontró".
          this.mensajeNoEncontrado = this.coincidencias.length ? '' : resultado.requiereComplemento
            ? resultado.derechos.motivo
            : `No se encontró ninguna persona con documento ${tipoDocumento} ${ci}`;
          return;
        }
        this.personaEncontrada = resultado.paciente;
      },
      error: () => {
        if (consulta !== this.consultaPersona) return;
        this.buscandoPersona = false;
        this.mensajeNoEncontrado = `No se pudo consultar el padrón para el documento ${tipoDocumento} ${ci}`;
      }
    });
  }

  elegirPaciente(id: number): void {
    const consulta = ++this.consultaPersona;
    this.buscandoPersona = true;
    this.mensajeNoEncontrado = '';
    this.padron.obtenerPaciente(id).subscribe({
      next: paciente => {
        if (consulta !== this.consultaPersona) return;
        this.buscandoPersona = false;
        this.coincidencias = [];
        this.personaEncontrada = paciente;
      },
      error: () => {
        if (consulta !== this.consultaPersona) return;
        this.buscandoPersona = false;
        this.mensajeNoEncontrado = 'No se pudo consultar a la persona seleccionada';
      },
    });
  }

  cambiarPaciente(): void {
    this.consultaPersona++;
    this.buscandoPersona = false;
    this.ciBusqueda = '';
    this.complementoBusqueda = '';
    this.personaEncontrada = null;
    this.coincidencias = [];
    this.mensajeNoEncontrado = '';
    this.form.especialidadId = null;
    this.reiniciarDisponibilidad();
  }

  onEspecialidadChange(): void {
    this.reiniciarDisponibilidad();
    if (!this.form.especialidadId) return;
    this.planificacionService.disponibilidad(this.form.especialidadId).subscribe(bloques => {
      this.bloques = bloques;
      const fechasUnicas = [...new Set(bloques.map(b => b.pln_fecha))].sort();
      this.fechasDisponibles = fechasUnicas.map(fecha => {
        const [y, m, d] = fecha.split('-').map(Number);
        return { fecha, fechaObj: new Date(y, m - 1, d) };
      });
    });
  }

  seleccionarFecha(fecha: string): void {
    this.form.fecha = fecha;
    this.form.hora = '';
    this.bloqueSeleccionado = null;
    this.bloquesDelDia = this.bloques.filter(b => b.pln_fecha === fecha);
  }

  seleccionarBloqueYHora(bloque: DisponibilidadPlanificacion, hora: string): void {
    this.bloqueSeleccionado = bloque;
    this.form.hora = hora;
    // Si la modalidad elegida ya no tiene cupo en este bloque, cae a la que sí tenga.
    if (this.form.modalidad === 'presencial' && bloque.pln_cupos_presenciales_disponibles === 0) {
      this.form.modalidad = 'virtual';
    } else if (this.form.modalidad === 'virtual' && bloque.pln_cupos_virtuales_disponibles === 0) {
      this.form.modalidad = 'presencial';
    }
  }

  private reiniciarDisponibilidad(): void {
    this.bloques = [];
    this.fechasDisponibles = [];
    this.bloquesDelDia = [];
    this.bloqueSeleccionado = null;
    this.form.fecha = '';
    this.form.hora = '';
  }

  guardar(): void {
    if (!this.personaEncontrada || !this.form.especialidadId || !this.bloqueSeleccionado || !this.form.hora) {
      this.toastService.advertencia('Completa todos los campos requeridos');
      return;
    }
    this.guardando = true;
    this.reservaService.crear({
      personaId: this.personaEncontrada.id,
      ci: this.personaEncontrada.numeroDocumento ?? '',
      planificacionId: this.bloqueSeleccionado.pln_id,
      hora: this.form.hora,
      modalidad: this.form.modalidad,
      observaciones: this.form.observaciones
    }).subscribe({
      next: () => {
        this.guardando = false;
        // Se guarda la fecha antes de limpiar, para poder abrir la agenda en el
        // día de la cita: si no, la agenda arranca en hoy y la reserva recién
        // creada no aparece en el listado.
        this.fechaCreada = this.form.fecha;
        this.enviado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la reserva');
      }
    });
  }

  /** Vuelve a la agenda posicionada en el día de la cita recién registrada. */
  verEnAgenda(): void {
    this.router.navigate(['/reserva-fichas/agenda'], {
      queryParams: { fecha: this.fechaCreada || undefined }
    });
  }

  limpiar(): void {
    this.cambiarPaciente();
    this.form = { especialidadId: null, fecha: '', hora: '', modalidad: 'presencial', observaciones: '' };
    this.enviado = false;
  }
}
