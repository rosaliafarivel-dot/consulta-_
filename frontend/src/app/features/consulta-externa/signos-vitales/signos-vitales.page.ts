import { especialidadesUnicas, mismaEspecialidad } from '../../../core/utils/especialidades.util';
import { Component, OnInit, OnDestroy } from '@angular/core';
import { AbstractControl, FormBuilder, FormGroup, ValidationErrors, Validators } from '@angular/forms';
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

/** Fila del listado de pacientes ya admitidos hoy (esperando o con registro de signos vitales). */
interface PacienteAtendido {
  reserva: Reserva;
  paciente: Paciente;
  numeroFicha: string;
  matricula: string;
  nombreCompleto: string;
  ci: string;
  tipo: 'titular' | 'beneficiario';
  especialidadNombre: string;
  consultorioNombre: string;
  signosRegistrados: boolean;
  consultaRegistrada: boolean;
  estadoEtiqueta: string;
  estadoColor: 'warning' | 'primary' | 'success';
}

function presionCoherenteValidator(grupo: AbstractControl): ValidationErrors | null {
  const sysRaw = grupo.get('presionSistolica')?.value;
  const diaRaw = grupo.get('presionDiastolica')?.value;
  const haySys = sysRaw !== null && sysRaw !== undefined && sysRaw !== '';
  const hayDia = diaRaw !== null && diaRaw !== undefined && diaRaw !== '';
  if (!haySys && !hayDia) return null;
  if (haySys !== hayDia) return { presionIncompleta: true };
  const sys = Number(sysRaw);
  const dia = Number(diaRaw);
  if (Number.isFinite(sys) && Number.isFinite(dia) && sys <= dia) {
    return { presionInvertida: true };
  }
  return null;
}

const ETIQUETAS_SIGNOS: Record<string, string> = {
  peso: 'Peso',
  talla: 'Talla',
  perimetroCefalico: 'Perímetro cefálico',
  temperatura: 'Temperatura',
  presionArterial: 'Presión arterial',
  presionSistolica: 'Presión sistólica',
  presionDiastolica: 'Presión diastólica',
  saturacion: 'Saturación O₂',
  frecuenciaCardiaca: 'Frecuencia cardíaca',
  frecuenciaRespiratoria: 'Frecuencia respiratoria',
  observaciones: 'Observaciones'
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

  private destruir$ = new Subject<void>();
  private recargarLista$ = new Subject<void>();

  paciente: PacienteContexto | null = null;

  /** El módulo siempre arranca en el listado de admitidos de hoy, salvo que ya venga un paciente en contexto (p. ej. recién admitido). */
  vista: 'listado' | 'formulario' = 'listado';
  especialidades: Especialidad[] = [];
  get especialidadesSelector(): Especialidad[] { return especialidadesUnicas(this.especialidades); }
  especialidadId: number | 'TODAS' = 'TODAS';
  cargandoEspecialidades = true;
  fechaValidacion = this.hoy();

  pacientesAtendidos: PacienteAtendido[] = [];
  cargandoPacientes = false;
  guardando = false;
  private consultoriosMapa = new Map<number, Consultorio>();
  private catalogosCargados = false;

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
    this.form = this.fb.group({
      peso:                   [null, [rangoNumerico(0.5, 400)]],
      talla:                  [null, [rangoNumerico(20, 250)]],
      perimetroCefalico:      [null, [rangoNumerico(25, 65)]],
      temperatura:            [null, [rangoNumerico(30, 45)]],
      presionSistolica:       [null, [rangoNumerico(60, 260)]],
      presionDiastolica:      [null, [rangoNumerico(30, 160)]],
      presionArterial:        ['',   [bpValidator()]],
      saturacion:             [null, [rangoNumerico(50, 100)]],
      frecuenciaCardiaca:     [null, [rangoNumerico(20, 250)]],
      frecuenciaRespiratoria: [null, [rangoNumerico(4, 80)]],
      observaciones:          ['',   [Validators.maxLength(500)]]
    }, { validators: presionCoherenteValidator });

    this.form.valueChanges.pipe(takeUntil(this.destruir$)).subscribe(() => {
      this.sincronizarPresion();
      this.calcularImc();
    });

    this.recargarLista$.pipe(
      switchMap(() => {
        const fecha = /^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion) ? this.fechaValidacion : this.hoy();
        this.cargandoPacientes = true;
        return this.reservaService.reservasEnRango(fecha, fecha, { estado: 'confirmada,atendida' }).pipe(
          map(reservas => reservas
            .filter(r =>
              this.especialidadId === 'TODAS' ||
              mismaEspecialidad(this.especialidades, r.rsr_especialidad_id, this.especialidadId)
            )
            .sort((a, b) => a.rsr_hora.localeCompare(b.rsr_hora))
          ),
          switchMap(reservas => {
            if (reservas.length === 0) {
              return of([] as PacienteAtendido[]);
            }
            const reservaIds = reservas.map(r => r.rsr_id);
            return forkJoin({
              pacientes: forkJoin(reservas.map(r => this.padron.obtenerPaciente(r.rsr_persona_id).pipe(
                catchError(() => of(null))
              ))),
              notas: this.clinicoService.listarNotasConsulta({ reservaIds }).pipe(catchError(() => of([])))
            }).pipe(
              map(({ pacientes, notas }) => {
                const notasPorReserva = new Map<number, typeof notas>();
                for (const n of notas) {
                  if (n.reservaId == null) continue;
                  const arr = notasPorReserva.get(n.reservaId) ?? [];
                  arr.push(n);
                  notasPorReserva.set(n.reservaId, arr);
                }
                return reservas
                  .map((r, idx) => {
                    const p = pacientes[idx];
                    if (!p) return null;
                    return this.mapearPaciente(r, p, notasPorReserva.get(r.rsr_id) ?? []);
                  })
                  .filter((f): f is PacienteAtendido => !!f);
              })
            );
          }),
          catchError(() => of([] as PacienteAtendido[]))
        );
      }),
      takeUntil(this.destruir$)
    ).subscribe(filas => {
      this.pacientesAtendidos = filas;
      this.cargandoPacientes = false;
    });

    this.sincronizarVistaInicial();
  }

  ionViewWillEnter(): void {
    this.sincronizarVistaInicial();
  }

  private sincronizarVistaInicial(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    if (this.paciente?.derechosVigentes) {
      this.vista = 'formulario';
      this.guardado = false;
      this.precargarSignosDeReserva(this.paciente.reservaId);
    } else {
      this.vista = 'listado';
      this.fechaValidacion = this.fechaValidacion || this.hoy();
    }

    if (!this.catalogosCargados) {
      forkJoin({
        especialidades: this.medicoService.listarEspecialidades(),
        consultorios: this.medicoService.listarConsultorios()
      }).pipe(takeUntil(this.destruir$)).subscribe(({ especialidades, consultorios }) => {
        this.especialidades = especialidades;
        this.consultoriosMapa = new Map(consultorios.map(c => [c.cns_id, c]));
        this.cargandoEspecialidades = false;
        this.catalogosCargados = true;
        if (this.vista === 'listado') {
          this.cargarPacientesAtendidos();
        }
      });
    } else if (this.vista === 'listado') {
      this.cargarPacientesAtendidos();
    }
  }

  private sincronizarPresion(): void {
    const sys = this.form.controls['presionSistolica'].value;
    const dia = this.form.controls['presionDiastolica'].value;
    const compuesta = (sys != null && sys !== '' && dia != null && dia !== '')
      ? `${Math.round(Number(sys))}/${Math.round(Number(dia))}`
      : '';
    if (this.form.controls['presionArterial'].value !== compuesta) {
      this.form.controls['presionArterial'].setValue(compuesta, { emitEvent: false });
    }
  }

  private precargarSignosDeReserva(reservaId: number | null): void {
    this.form.reset({ presionArterial: '', observaciones: '' });
    this.imc = null;
    this.camposFaltantes = [];
    if (!reservaId) return;
    this.clinicoService.listarNotasConsulta({ reservaId }).pipe(
      catchError(() => of([])),
      takeUntil(this.destruir$)
    ).subscribe(notas => {
      const conSignos = [...notas].reverse().find(n =>
        n.peso != null || n.talla != null || n.temperatura != null ||
        !!n.presionArterial || n.saturacion != null || n.frecuenciaCardiaca != null ||
        n.frecuenciaRespiratoria != null
      );
      if (!conSignos) return;
      const m = /^(\d{2,3})\/(\d{2,3})$/.exec((conSignos.presionArterial || '').trim());
      this.form.patchValue({
        peso: conSignos.peso ?? null,
        talla: conSignos.talla ?? null,
        perimetroCefalico: conSignos.perimetroCefalico ?? null,
        temperatura: conSignos.temperatura ?? null,
        presionSistolica: m ? Number(m[1]) : null,
        presionDiastolica: m ? Number(m[2]) : null,
        presionArterial: conSignos.presionArterial ?? '',
        saturacion: conSignos.saturacion ?? null,
        frecuenciaCardiaca: conSignos.frecuenciaCardiaca ?? null,
        frecuenciaRespiratoria: conSignos.frecuenciaRespiratoria ?? null,
        observaciones: conSignos.observaciones ?? '',
      });
      this.form.markAsPristine();
    });
  }

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
  }

  nombreEspecialidad(id: number | 'TODAS' | null): string {
    if (id == null || id === 'TODAS') return 'Todas las especialidades';
    return this.especialidades.find(e => e.spc_id === id)?.spc_nombre ?? '';
  }

  onEspecialidadChange(): void {
    this.cargarPacientesAtendidos();
  }

  onFechaChange(): void {
    if (!this.fechaValidacion || !/^\d{4}-\d{2}-\d{2}$/.test(this.fechaValidacion)) {
      this.fechaValidacion = this.hoy();
    }
    this.cargarPacientesAtendidos();
  }

  /** Carga en vivo los pacientes ya admitidos en la fecha elegida (formato YYYY-MM-DD local). */
  cargarPacientesAtendidos(): void {
    if (!this.catalogosCargados) return;
    this.recargarLista$.next();
  }

  private mapearPaciente(
    r: Reserva,
    p: Paciente,
    notas: Array<{
      peso?: number | null;
      talla?: number | null;
      temperatura?: number | null;
      presionArterial?: string | null;
      saturacion?: number | null;
      frecuenciaCardiaca?: number | null;
      frecuenciaRespiratoria?: number | null;
      subjetivo?: string | null;
      diagnosticoId?: number | null;
    }>
  ): PacienteAtendido {
    const signosRegistrados = notas.some(n =>
      n.peso != null || n.talla != null || n.temperatura != null ||
      !!n.presionArterial || n.saturacion != null || n.frecuenciaCardiaca != null ||
      n.frecuenciaRespiratoria != null
    );
    const consultaRegistrada = notas.some(n => !!(n.subjetivo || n.diagnosticoId != null));
    const estadoEtiqueta = consultaRegistrada
      ? 'Consulta completada'
      : signosRegistrados
        ? 'Signos registrados'
        : 'Pendiente de signos';
    const estadoColor: 'warning' | 'primary' | 'success' = consultaRegistrada
      ? 'success'
      : signosRegistrados
        ? 'primary'
        : 'warning';

    return {
      reserva: r,
      paciente: p,
      numeroFicha: `F-${String(r.rsr_id).padStart(5, '0')}`,
      matricula: p.matricula || 'Sin matrícula',
      nombreCompleto: p.nombreCompleto,
      ci: p.numeroDocumento ?? 'S/D',
      tipo: p.rol === 'BENEFICIARIO' ? 'beneficiario' : 'titular',
      especialidadNombre: this.nombreEspecialidad(r.rsr_especialidad_id) || 'Consulta',
      consultorioNombre: this.consultoriosMapa.get(r.rsr_consultorio_id)?.cns_nombre ?? '—',
      signosRegistrados,
      consultaRegistrada,
      estadoEtiqueta,
      estadoColor,
    };
  }

  /** Selecciona un paciente del listado y abre el formulario de registro para él. */
  seleccionarPaciente(item: PacienteAtendido): void {
    this.pacienteContexto.establecerDesdePaciente(item.paciente, item.reserva.rsr_id, item.reserva.rsr_especialidad_id);
    this.paciente = this.pacienteContexto.pacienteActual;
    this.guardado = false;
    this.vista = 'formulario';
    this.precargarSignosDeReserva(item.reserva.rsr_id);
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
    this.form.reset({ presionArterial: '', observaciones: '' });
    this.imc = null;
    this.guardado = false;
    this.camposFaltantes = [];
    this.modoVoz = 'inactivo';
    this.pacienteContexto.limpiar();
    this.paciente = null;
    this.vista = 'listado';
    if (!this.catalogosCargados) {
      this.sincronizarVistaInicial();
    } else {
      this.cargarPacientesAtendidos();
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
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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

    this.vozService.iniciarEscucha('es-ES').pipe(takeUntil(this.destruir$)).subscribe({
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
    this.deepseekService.extraerSignosVitales(texto, this.form.value).pipe(takeUntil(this.destruir$)).subscribe({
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
          const m = /^(\d{2,3})\/(\d{2,3})$/.exec(extraccion.presionArterial.trim());
          if (m) {
            parche['presionSistolica'] = Number(m[1]);
            parche['presionDiastolica'] = Number(m[2]);
          }
        }

        this.form.patchValue(parche);
        this.camposFaltantes = (extraccion.camposFaltantes ?? []).map(c => ETIQUETAS_SIGNOS[c] ?? c);
        this.modoVoz = 'inactivo';

        if (this.camposFaltantes.length === 0) {
          this.toast.exito('Signos vitales completados por voz');
        } else {
          this.toast.advertencia(`Faltan datos: ${this.camposFaltantes.join(', ')}. Puedes seguir dictando.`);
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
              v.presionArterial || v.presionSistolica || v.presionDiastolica ||
              v.saturacion || v.frecuenciaCardiaca || v.frecuenciaRespiratoria);
  }

  guardar(): void {
    if (this.guardando) return;
    if (!this.paciente?.id || !this.paciente?.derechosVigentes) {
      this.toast.error('El paciente debe estar verificado en Afiliaciones con derechos vigentes antes de registrar signos vitales.');
      return;
    }
    this.sincronizarPresion();
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      if (this.form.errors?.['presionIncompleta']) {
        this.toast.error('Ingrese tanto la presión sistólica como la diastólica.');
      } else if (this.form.errors?.['presionInvertida']) {
        this.toast.error('La presión sistólica debe ser mayor que la diastólica.');
      } else {
        this.toast.error('Corrija los valores marcados antes de guardar.');
      }
      return;
    }
    if (!this.hayAlgunSigno) {
      this.toast.advertencia('Registre al menos un signo vital.');
      return;
    }
    const v = this.form.value;
    this.guardando = true;
    this.clinicoService.crearNotaConsulta({
      pacienteId: this.paciente.id,
      reservaId: this.paciente.reservaId ?? null,
      peso: v.peso,
      talla: v.talla,
      perimetroCefalico: this.pidePerimetroCefalico ? v.perimetroCefalico : null,
      temperatura: v.temperatura,
      presionArterial: v.presionArterial || null,
      saturacion: v.saturacion,
      frecuenciaCardiaca: v.frecuenciaCardiaca,
      frecuenciaRespiratoria: v.frecuenciaRespiratoria,
      observaciones: (v.observaciones || '').trim() || null
    }).pipe(takeUntil(this.destruir$)).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.reservaService.invalidarCache();
        this.toast.exito('Signos vitales registrados y vinculados a la atención médica.');
      },
      error: err => {
        this.guardando = false;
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
    this.form.reset({ presionArterial: '', observaciones: '' });
    this.imc = null;
    this.guardado = false;
    this.camposFaltantes = [];
    this.modoVoz = 'inactivo';
  }
}
