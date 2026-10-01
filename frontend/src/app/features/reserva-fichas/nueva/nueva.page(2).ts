import { Component, OnInit } from '@angular/core';
import { Especialidad } from '../../../core/models/medico.model';
import { DisponibilidadPlanificacion, ModalidadCita } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { PlanificacionService } from '../../../core/services/planificacion.service';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { ToastService } from '../../../shared/services/toast.service';

interface PersonaEncontrada {
  tipo: 'titular' | 'beneficiario';
  ci: string;
  ciComplemento?: string | null;
  nombreCompleto: string;
  fechaNacimiento: string;
  genero: 'M' | 'F';
  estado: string;
}

@Component({
  standalone: false,
  selector: 'app-nueva-reserva',
  templateUrl: './nueva.page.html',
  styleUrls: ['./nueva.page.scss']
})
export class NuevaReservaPage implements OnInit {
  especialidades: Especialidad[] = [];
  cargando = true;

  /** Paso 1: identificación del paciente por CI (+ complemento opcional para verificar identidad). */
  ciBusqueda = '';
  complementoBusqueda = '';
  buscandoPersona = false;
  personaEncontrada: PersonaEncontrada | null = null;
  /** Mensaje visual inline cuando no se encuentra a la persona o el complemento no coincide. */
  mensajeNoEncontrado = '';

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
    private aseguradoService: AseguradoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.cargando = false;
    });
  }

  /** Busca a la persona por CI en Asegurados y, si no aparece, en Beneficiarios. */
  buscarPersona(): void {
    const ci = this.ciBusqueda.trim();
    if (!ci) return;
    this.buscandoPersona = true;
    this.personaEncontrada = null;
    this.mensajeNoEncontrado = '';

    this.aseguradoService.buscarPorCi(ci).subscribe(asegurado => {
      if (asegurado) {
        this.resolverEncontrado({
          tipo: 'titular',
          ci: asegurado.sgr_ci,
          ciComplemento: asegurado.sgr_ci_complemento,
          nombreCompleto: `${asegurado.sgr_apellido_paterno} ${asegurado.sgr_apellido_materno}, ${asegurado.sgr_nombre}`,
          fechaNacimiento: asegurado.sgr_fecha_nacimiento,
          genero: asegurado.sgr_genero,
          estado: asegurado.sgr_estado
        });
        return;
      }
      this.aseguradoService.buscarBeneficiarioPorCi(ci).subscribe(beneficiario => {
        if (!beneficiario) {
          this.buscandoPersona = false;
          this.mensajeNoEncontrado = `No se encontró ningún asegurado ni beneficiario con CI ${ci}`;
          return;
        }
        this.resolverEncontrado({
          tipo: 'beneficiario',
          ci: beneficiario.bnf_ci,
          ciComplemento: beneficiario.bnf_ci_complemento,
          nombreCompleto: `${beneficiario.bnf_apellido_paterno} ${beneficiario.bnf_apellido_materno}, ${beneficiario.bnf_nombre}`,
          fechaNacimiento: beneficiario.bnf_fecha_nacimiento,
          genero: beneficiario.bnf_genero,
          estado: beneficiario.bnf_estado
        });
      });
    });
  }

  private resolverEncontrado(persona: PersonaEncontrada): void {
    this.buscandoPersona = false;
    const complemento = this.complementoBusqueda.trim();
    if (complemento && (persona.ciComplemento ?? '') !== complemento) {
      this.mensajeNoEncontrado = 'El complemento ingresado no coincide con el registrado para ese CI';
      return;
    }
    this.personaEncontrada = persona;
  }

  cambiarPaciente(): void {
    this.ciBusqueda = '';
    this.complementoBusqueda = '';
    this.personaEncontrada = null;
    this.mensajeNoEncontrado = '';
    this.form.especialidadId = null;
    this.reiniciarDisponibilidad();
  }

  edadPersona(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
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
      ci: this.personaEncontrada.ci,
      planificacionId: this.bloqueSeleccionado.pln_id,
      hora: this.form.hora,
      modalidad: this.form.modalidad,
      observaciones: this.form.observaciones
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.enviado = true;
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la reserva');
      }
    });
  }

  limpiar(): void {
    this.cambiarPaciente();
    this.form = { especialidadId: null, fecha: '', hora: '', modalidad: 'presencial', observaciones: '' };
    this.enviado = false;
  }
}
