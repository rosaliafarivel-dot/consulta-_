import { Component, OnDestroy, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Especialidad } from '../../../core/models/medico.model';
import { DisponibilidadPlanificacion, ModalidadCita } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PlanificacionService } from '../../../core/services/planificacion.service';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente } from '../../../core/models/persona.model';
import { ToastService } from '../../../shared/services/toast.service';
import { ETIQUETA_DOCUMENTO } from '../../afiliacion/estados-afiliacion';
import { forkJoin } from 'rxjs';

@Component({
  standalone: false,
  selector: 'app-nueva-reserva',
  templateUrl: './nueva.page.html',
  styleUrls: ['./nueva.page.scss']
})
export class NuevaReservaPage implements OnInit, OnDestroy {
  especialidades: Especialidad[] = [];
  private gruposEspecialidad = new Map<number, number[]>();
  private consultaDisponibilidad = 0;
  cargando = true;

  private consultaPersona = 0;
  private temporizadorBusqueda?: ReturnType<typeof setTimeout>;
  private temporizadorCierre?: ReturnType<typeof setTimeout>;
  listaAbierta = false;
  readonly etiquetasDocumento = ETIQUETA_DOCUMENTO;
  ciBusqueda = '';
  buscandoPersona = false;
  personaEncontrada: Paciente | null = null;
  coincidencias: Paciente[] = [];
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
      const grupos = new Map<string, Especialidad[]>();
      for (const e of lista) {
        const clave = e.spc_nombre.trim().normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
        const grupo = grupos.get(clave) ?? [];
        grupo.push(e);
        grupos.set(clave, grupo);
      }
      this.especialidades = Array.from(grupos.values(), grupo => {
        this.gruposEspecialidad.set(grupo[0].spc_id, grupo.map(e => e.spc_id));
        return grupo[0];
      });
      this.cargando = false;
    });
  }

  ngOnDestroy(): void {
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    if (this.temporizadorCierre) clearTimeout(this.temporizadorCierre);
    this.consultaPersona++;
  }

  abrirLista(): void {
    if (this.temporizadorCierre) clearTimeout(this.temporizadorCierre);
    if (this.listaAbierta) return;
    this.listaAbierta = true;
    this.buscarPersona();
  }

  cerrarLista(): void {
    if (this.temporizadorCierre) clearTimeout(this.temporizadorCierre);
    this.temporizadorCierre = setTimeout(() => {
      if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
      this.consultaPersona++;
      this.buscandoPersona = false;
      this.listaAbierta = false;
    }, 180);
  }

  /** Muestra coincidencias conforme se escribe, sin obligar a elegir un tipo documental. */
  alEscribirBusqueda(valor: string): void {
    this.ciBusqueda = valor ?? '';
    this.listaAbierta = true;
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    this.consultaPersona++;
    this.coincidencias = [];
    this.mensajeNoEncontrado = '';
    this.personaEncontrada = null;
    this.buscandoPersona = true;
    this.temporizadorBusqueda = setTimeout(() => this.buscarPersona(), 250);
  }

  /** Busca en el padrón por nombre, documento o matrícula. */
  buscarPersona(): void {
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    const entrada = this.ciBusqueda.trim();
    this.listaAbierta = true;
    this.buscandoPersona = true;
    this.personaEncontrada = null;
    this.coincidencias = [];
    this.mensajeNoEncontrado = '';

    const consulta = ++this.consultaPersona;
    const recibir = (pagina: { items: Paciente[] }) => {
      if (consulta !== this.consultaPersona) return;
      this.buscandoPersona = false;
      this.coincidencias = pagina.items.filter(p => p.derechos.vigente).slice(0, 5);
      this.mensajeNoEncontrado = this.coincidencias.length ? '' : 'No se encontraron pacientes con derechos vigentes.';
    };
    const fallo = () => {
      if (consulta !== this.consultaPersona) return;
      this.buscandoPersona = false;
      this.mensajeNoEncontrado = 'No se pudo consultar el padrón. Intente nuevamente.';
    };
    this.padron.buscarPacientes({ q: entrada || undefined, limit: 5, derechosVigentes: true }).subscribe({
      next: pagina => {
        if (consulta !== this.consultaPersona) return;
        const paginasCompletas = Math.floor(pagina.total / 5);
        const page = !entrada && paginasCompletas > 1 ? 1 + Math.floor(Math.random() * paginasCompletas) : 1;
        if (page === 1) recibir(pagina);
        else this.padron.buscarPacientes({ page, limit: 5, derechosVigentes: true }).subscribe({ next: recibir, error: fallo });
      },
      error: fallo
    });
  }

  elegirPaciente(id: number): void {
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    if (this.temporizadorCierre) clearTimeout(this.temporizadorCierre);
    this.listaAbierta = false;
    const consulta = ++this.consultaPersona;
    this.buscandoPersona = true;
    this.mensajeNoEncontrado = '';
    this.padron.obtenerPaciente(id).subscribe({
      next: paciente => {
        if (consulta !== this.consultaPersona) return;
        this.buscandoPersona = false;
        this.coincidencias = [];
        if (!paciente.derechos.vigente) {
          this.mensajeNoEncontrado = 'El paciente ya no tiene derechos vigentes.';
          return;
        }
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
    if (this.temporizadorBusqueda) clearTimeout(this.temporizadorBusqueda);
    if (this.temporizadorCierre) clearTimeout(this.temporizadorCierre);
    this.listaAbierta = false;
    this.consultaPersona++;
    this.buscandoPersona = false;
    this.ciBusqueda = '';
    this.personaEncontrada = null;
    this.coincidencias = [];
    this.mensajeNoEncontrado = '';
    this.form.especialidadId = null;
    this.reiniciarDisponibilidad();
  }

  onEspecialidadChange(): void {
    this.reiniciarDisponibilidad();
    if (!this.form.especialidadId) return;
    const consulta = this.consultaDisponibilidad;
    const ids = this.gruposEspecialidad.get(this.form.especialidadId) ?? [this.form.especialidadId];
    forkJoin(ids.map(id => this.planificacionService.disponibilidad(id))).subscribe({ next: resultados => {
      if (consulta !== this.consultaDisponibilidad) return;
      const bloques: DisponibilidadPlanificacion[] = ([] as DisponibilidadPlanificacion[]).concat(...resultados);
      this.bloques = bloques;
      const fechasUnicas = [...new Set(bloques.map(b => b.pln_fecha))].sort();
      this.fechasDisponibles = fechasUnicas.map(fecha => {
        const [y, m, d] = fecha.split('-').map(Number);
        return { fecha, fechaObj: new Date(y, m - 1, d) };
      });
    }, error: () => {
      if (consulta === this.consultaDisponibilidad) this.toastService.error('No se pudo consultar la disponibilidad de la especialidad');
    }});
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
    this.consultaDisponibilidad++;
    this.bloques = [];
    this.fechasDisponibles = [];
    this.bloquesDelDia = [];
    this.bloqueSeleccionado = null;
    this.form.fecha = '';
    this.form.hora = '';
  }

  guardar(): void {
    if (this.personaEncontrada && !this.personaEncontrada.derechos.vigente) {
      this.toastService.advertencia('El paciente no tiene derechos vigentes.');
      return;
    }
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
