import { CODIGO_ESPECIALIDAD } from '../../../core/constants/especialidades.constants';
import { especialidadesUnicas, mismaEspecialidad, codigoEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, OnInit, OnDestroy, inject } from '@angular/core';
import { FichajeService } from '../../fichaje/fichaje.service';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject, forkJoin, of } from 'rxjs';
import { takeUntil, catchError, map, switchMap } from 'rxjs/operators';

import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { VozService } from '../../../core/services/voz.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { MedicoService } from '../../../core/services/medico.service';
import { PadronService } from '../../../core/services/padron.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { Especialidad, Consultorio } from '../../../core/models/medico.model';
import { Paciente } from '../../../core/models/persona.model';
import { Reserva } from '../../../core/models/reserva.model';
import {
  bpValidator, rangoNumerico, clasificarVital, SeveridadVital
} from '../../../shared/validators/clinical.validators';
import { edadEnMeses } from '../../../core/utils/antropometria.util';

/** Fila del listado de pacientes ya admitidos hoy (esperando registro de signos vitales). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  consultorioNombre: string;
}

const ETIQUETAS_SIGNOS: Record<string, string> = {
  peso: 'Peso',
  talla: 'Talla',
  perimetroCefalico: 'Perímetro cefálico',
  temperatura: 'Temperatura',
  presionArterial: 'Presión arterial',
  saturacion: 'Saturación',
  frecuenciaCardiaca: 'Frecuencia cardíaca',
  frecuenciaRespiratoria: 'Frecuencia respiratoria'
};

type TonoEstado = 'success' | 'warning' | 'danger' | 'neutral';

/**
 * Registro de signos vitales — implementación de REFERENCIA del framework de
 * formularios (Reactive Forms + validadores clínicos + FormField + StatusChip
 * de severidad + ToastService + éxito en línea + confirmación al descartar).
 * Los demás formularios del sistema copian este patrón.
 */
@Component({
  standalone: false,
  selector: 'app-signos-vitales',
  templateUrl: './signos-vitales.page.html',
  styleUrls: ['./signos-vitales.page.scss']
})
export class SignosVitalesPage implements OnInit, OnDestroy {
  form!: FormGroup;
  imc: number | null = null;
  guardado = false;

  modoVoz: 'inactivo' | 'escuchando' | 'procesando' = 'inactivo';
  camposFaltantes: string[] = [];
  private readonly fichaje = inject(FichajeService);
  // [PREVIEW cbc7d79] Estado reactivo y sincronización de presión (aditivo)
  private recargarLista$ = new Subject<void>();
  private catalogosCargados = false;
  presionSistolica: number | null = null;
  presionDiastolica: number | null = null;
  guardandoFichaje = false;
  glucemia: number | null = null;
  riesgo: 'BAJO' | 'MEDIO' | 'ALTO' | null = null;
  observaciones = '';
  llamandoTv = false;
  llamadoTv = false;

  get enFichaje(): boolean {
    return this.router.url.startsWith('/consulta-externa/fichaje/');
  }

  private destruir$ = new Subject<void>();

  paciente: PacienteContexto | null = null;

  /** El módulo siempre arranca en el listado de admitidos de hoy, salvo que ya venga un paciente en contexto (p. ej. recién admitido). */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades).filter(e => codigoEspecialidad(this.especialidades, e.spc_id) !== CODIGO_ESPECIALIDAD.ODONTOLOGIA); }
  especialidadId: number | null = null;
  cargandoEspecialidades = true;
  readonly fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  private consultoriosMapa = new Map<number, Consultorio>();

  constructor(
    private fb: FormBuilder,
    private toast: ToastService,
    private confirm: ConfirmService,
    private deepseekService: DeepseekService,
    private vozService: VozService,
    private clinicoService: ClinicoService,
    private pacienteContexto: PacienteContextoService,
    private medicoService: MedicoService,
    private padron: PadronService,
    private reservaService: ReservaService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = this.paciente ? 'formulario' : 'listado';

    if (this.vista === 'listado') {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
    this.medicoService.listarConsultorios().subscribe(lista => {
      this.consultoriosMapa = new Map(lista.map(c => [c.cns_id, c]));
    });

    this.form = this.fb.group({
      peso:                  [null, [rangoNumerico(0.5, 400)]],
      talla:                 [null, [rangoNumerico(20, 250)]],
      perimetroCefalico:     [null, [rangoNumerico(25, 65)]],
      temperatura:           [null, [rangoNumerico(30, 45)]],
      presionArterial:       ['',   [bpValidator()]],
      saturacion:            [null, [rangoNumerico(50, 100)]],
      frecuenciaCardiaca:    [null, [rangoNumerico(20, 250)]],
      frecuenciaRespiratoria:[null, [rangoNumerico(4, 80)]]
    });

    this.form.valueChanges.pipe(takeUntil(this.destruir$)).subscribe(() => this.calcularImc());
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  ionViewWillEnter(): void {
    const paciente = this.pacienteContexto.pacienteActual;
    if (paciente === this.paciente) return;
    this.paciente = paciente;
    this.vista = paciente ? 'formulario' : 'listado';
    this.reiniciarFormulario();
    if (!paciente && this.especialidades.length === 0) {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
  }

  nombreEspecialidad(id: number | null): string {
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  /** Carga los pacientes ya admitidos hoy (reserva en estado 'atendida') para la especialidad elegida. */
  private cargarPacientesAtendidos(): void {
    if (!this.especialidadId) {
      this.pacientesAtendidos = [];
      return;
    }
    this.cargandoPacientes = true;
    this.reservaService.listarReservas().pipe(
      map(reservas => reservas
        .filter(r =>
          mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId) &&
          r.rsr_fecha === this.fechaValidacion &&
          !r.rsr_fichaje_estado && r.rsr_estado === 'atendida' && codigoEspecialidad(this.especialidades, r.rsr_especialidad_id) !== CODIGO_ESPECIALIDAD.ODONTOLOGIA
        )
        .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
      ),
      switchMap(reservas => reservas.length === 0
        ? of([] as (PacienteAtendido | null)[])
        : forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
            map(p => this.mapearPaciente(r, p)),
            // Una persona que ya no está en el padrón no debe tumbar todo el worklist.
            catchError(() => of(null))
          )))
      )
    ).subscribe({
      next: filas => {
        this.pacientesAtendidos = filas.filter((f): f is PacienteAtendido => !!f);
        this.cargandoPacientes = false;
      },
      error: () => {
        this.pacientesAtendidos = [];
        this.cargandoPacientes = false;
      }
    });
  }

  private mapearPaciente(r: Reserva, p: Paciente): PacienteAtendido {
    return {
      reserva: r,
      paciente: p,
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—'
    };
  }

  /** Selecciona un paciente del listado y abre el formulario de registro para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(
      item.paciente,
      item.reserva.rsr_id,
      codigoEspecialidad(this.especialidades, item.reserva.rsr_especialidad_id)
    );
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = 'formulario';
  }

  /** Vuelve al listado de admitidos (con la misma confirmación de descarte que "Limpiar"). */
  async volverAlListado(): Promise<void> {
    if (!this.guardado && this.form.dirty) {
      const ok = await this.confirm.confirmar({
        titulo: 'Descartar registro',
        mensaje: '¿Desea descartar los datos ingresados?',
        textoConfirmar: 'Descartar',
        peligroso: true
      });
      if (!ok) return;
    }
    this.form.reset({ presionArterial: '' });
    this.imc = null;
    this.guardado = false;
    this.camposFaltantes = [];
    this.modoVoz = 'inactivo';
    this.pacienteContexto.limpiar();
    if (this.enFichaje) {
      void this.router.navigate(['/consulta-externa/fichaje/signos-vitales']);
      return;
    }
    this.paciente = null;
    this.vista = 'listado';
    if (this.especialidades.length === 0) {
      this.medicoService.listarEspecialidades().subscribe(lista => {
        this.especialidades = lista;
        this.cargandoEspecialidades = false;
      });
    }
  }

  /**
   * El perímetro cefálico sólo se mide en menores de 5 años — fuera de esa edad
   * es ruido en el formulario y no hay referencia OMS contra la cual leerlo.
   */
  get pidePerimetroCefalico(): boolean {
    if (!this.paciente) return false;
    const meses = edadEnMeses(this.paciente.fechaNacimiento);
    return Number.isFinite(meses) && meses <= 60;
  }

  private hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  private calcularImc(): void {
    const peso = this.form.value.peso;
    const talla = this.form.value.talla;
    if (peso && talla) {
      const m = talla / 100;
      this.imc = Math.round((peso / (m * m)) * 10) / 10;
    } else {
      this.imc = null;
    }
  }

  clasificacionImc(): { texto: string; tono: TonoEstado } {
    if (!this.imc) return { texto: '', tono: 'neutral' };
    if (this.imc < 18.5) return { texto: 'Bajo peso', tono: 'warning' };
    if (this.imc < 25)   return { texto: 'Normal', tono: 'success' };
    if (this.imc < 30)   return { texto: 'Sobrepeso', tono: 'warning' };
    return { texto: 'Obesidad', tono: 'danger' };
  }

  /** Severidad de un signo → tono de StatusChip (verde/ámbar/rojo). */
  severidad(tipo: 'temp' | 'fc' | 'fr' | 'sato2', valor: number | null): TonoEstado | null {
    if (valor == null) return null;
    return this.aTono(clasificarVital(tipo, valor));
  }

  /** Severidad de la presión arterial (peor de sistólica/diastólica). */
  severidadPA(): TonoEstado | null {
    const pa = this.form.value.presionArterial as string;
    const m = /^(\d{2,3})\/(\d{2,3})$/.exec((pa || '').trim());
    if (!m) return null;
    const orden: SeveridadVital[] = ['normal', 'advertencia', 'critico'];
    const peor = [clasificarVital('pas', +m[1]), clasificarVital('pad', +m[2])]
      .sort((a, b) => orden.indexOf(b) - orden.indexOf(a))[0];
    return this.aTono(peor);
  }

  private aTono(sev: SeveridadVital): TonoEstado {
    return sev === 'normal' ? 'success' : sev === 'advertencia' ? 'warning' : 'danger';
  }

  textoTono(t: TonoEstado | null): string {
    return t === 'success' ? 'Normal' : t === 'warning' ? 'Precaución'
         : t === 'danger' ? 'Crítico' : '';
  }

  activarVoz(): void {
    if (this.modoVoz !== 'inactivo') {
      if (this.modoVoz === 'escuchando') {
        this.vozService.detener();
      }
      return;
    }

    if (!this.vozService.disponible) {
      this.toast.error('Micrófono no disponible en este navegador.');
      return;
    }

    this.modoVoz = 'escuchando';
    this.camposFaltantes = [];

    this.vozService.iniciarEscucha('es-ES').subscribe({
      next: transcript => {
        this.modoVoz = 'procesando';
        this.procesarTranscripcion(transcript);
      },
      error: err => {
        this.modoVoz = 'inactivo';
        const msg = typeof err === 'string' ? err : 'Error al capturar audio';
        this.toast.error(msg);
      }
    });
  }

  private procesarTranscripcion(texto: string): void {
    this.deepseekService.extraerSignosVitales(texto, this.form.value).subscribe({
      next: extraccion => {
        const parche: Record<string, number | string> = {};
        (['peso', 'talla', 'temperatura', 'saturacion', 'frecuenciaCardiaca', 'frecuenciaRespiratoria'] as const)
          .forEach(campo => {
            const valor = extraccion[campo];
            if (valor && !this.form.value[campo]) {
              const num = parseFloat(valor);
              if (!Number.isNaN(num)) parche[campo] = num;
            }
          });
        if (extraccion.presionArterial && !this.form.value.presionArterial) {
          parche['presionArterial'] = extraccion.presionArterial;
        }

        this.form.patchValue(parche);
        this.camposFaltantes = extraccion.camposFaltantes ?? [];
        this.modoVoz = 'inactivo';

        if (this.camposFaltantes.length === 0) {
          this.toast.exito('Signos vitales completados por voz');
        } else {
          const nombres = this.camposFaltantes.map(c => ETIQUETAS_SIGNOS[c] ?? c).join(', ');
          this.toast.advertencia(`Faltan datos: ${nombres}. Puedes seguir dictando.`);
        }
      },
      error: (err: Error) => {
        this.modoVoz = 'inactivo';
        this.toast.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  get hayAlgunSigno(): boolean {
    const v = this.form.value;
    return !!(v.peso || v.talla || v.perimetroCefalico || v.temperatura ||
              v.presionArterial || v.saturacion ||
              v.frecuenciaCardiaca || v.frecuenciaRespiratoria);
  }

  guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Corrija los valores marcados antes de guardar.');
      return;
    }
    if (!this.hayAlgunSigno && !(this.enFichaje && this.glucemia)) {
      this.toast.advertencia('Registre al menos un signo vital.');
      return;
    }
    const v = this.form.value;
    const paciente = this.paciente;
    if (this.enFichaje && (!paciente?.reservaId || this.guardandoFichaje)) return;
    const datos = {
      peso: v.peso,
      talla: v.talla,
      perimetroCefalico: this.pidePerimetroCefalico ? v.perimetroCefalico : null,
      temperatura: v.temperatura,
      presionArterial: v.presionArterial || null,
      saturacion: v.saturacion,
      frecuenciaCardiaca: v.frecuenciaCardiaca,
      frecuenciaRespiratoria: v.frecuenciaRespiratoria
    };
    const peticion = this.enFichaje && paciente?.reservaId
      ? this.fichaje.guardarSignos(paciente.reservaId, {
          ...datos, glucemia: this.glucemia, riesgo: this.riesgo, observaciones: this.observaciones
        })
      : this.clinicoService.crearNotaConsulta({ ...datos, pacienteId: paciente?.id ?? null, reservaId: paciente?.reservaId ?? null });
    this.guardandoFichaje = this.enFichaje;
    peticion.subscribe({
      next: () => {
        this.guardandoFichaje = false;
        if (this.paciente !== paciente || this.pacienteContexto.pacienteActual !== paciente) return;
        this.guardado = true;
        this.toast.exito('Signos vitales registrados correctamente.');
      },
      error: err => {
        this.guardandoFichaje = false;
        this.toast.error(err?.error?.error?.message ?? 'No se pudieron guardar los signos vitales.');
      }
    });
  }

  continuarAConsulta(): void {
    this.router.navigate(['/consulta-externa/consulta']);
  }

  async nuevo(): Promise<void> {
    if (!this.guardado && this.form.dirty) {
      const ok = await this.confirm.confirmar({
        titulo: 'Descartar registro',
        mensaje: '¿Desea descartar los datos ingresados?',
        textoConfirmar: 'Descartar',
        peligroso: true
      });
      if (!ok) return;
    }
    this.reiniciarFormulario();
  }

  private reiniciarFormulario(): void {
    this.form.reset({ presionArterial: '' });
    this.presionSistolica = null;
    this.presionDiastolica = null;
    this.glucemia = null;
    this.riesgo = null;
    this.observaciones = '';
    this.imc = null;
    this.guardado = false;
    this.camposFaltantes = [];
    this.modoVoz = 'inactivo';
  }

  // [PREVIEW cbc7d79] Sincronización de vista, presión y precarga por reserva (aditivo)
  protected sincronizarVistaInicial(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    this.vista = this.paciente ? 'formulario' : 'listado';
    if (!this.catalogosCargados && this.especialidades.length > 0) {
      this.catalogosCargados = true;
    }
  }

  protected sincronizarPresion(): void {
    if (this.presionSistolica && this.presionDiastolica) {
      const compuesta = `${this.presionSistolica}/${this.presionDiastolica}`;
      if (this.form.controls['presionArterial'].value !== compuesta) {
        this.form.controls['presionArterial'].setValue(compuesta);
      }
    }
  }

  protected precargarSignosDeReserva(reservaId: number | null): void {
    if (!reservaId || !this.paciente?.id) return;
    this.clinicoService.listarNotasConsulta({ reservaId, pacienteId: this.paciente.id }).pipe(takeUntil(this.destruir$)).subscribe({
      next: notas => {
        const previa = notas.find(n => n.reservaId === reservaId);
        if (previa) {
          this.form.patchValue({
            peso: previa.peso ?? null,
            talla: previa.talla ?? null,
            temperatura: previa.temperatura ?? null,
            presionArterial: previa.presionArterial ?? '',
            saturacion: previa.saturacion ?? null,
            frecuenciaCardiaca: previa.frecuenciaCardiaca ?? null,
            frecuenciaRespiratoria: previa.frecuenciaRespiratoria ?? null,
          });
        }
      },
      error: () => {}
    });
  }

  llamarPacienteEnTv(): void {
    const reservaId = this.paciente?.reservaId;
    if (!reservaId || this.llamandoTv) return;
    this.llamandoTv = true;
    const destino = `Signos Vitales · ${this.paciente?.nombreCompleto ?? 'Paciente'}`;
    this.fichaje.llamarEnTv(reservaId, destino).subscribe({
      next: () => {
        this.llamandoTv = false;
        this.llamadoTv = true;
        this.toast.exito(`${this.paciente?.nombreCompleto ?? 'Paciente'} llamado a Signos Vitales en TV.`);
      },
      error: err => {
        this.llamandoTv = false;
        this.toast.error(err?.error?.error?.message ?? 'No se pudo enviar el llamado a Pantalla TV.');
      }
    });
  }
}
