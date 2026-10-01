import { Component, OnInit, OnDestroy } from '@angular/core';
import { FormBuilder, FormGroup } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { ToastService } from '../../../shared/services/toast.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { VozService } from '../../../core/services/voz.service';
import { ClinicoService } from '../../../core/services/clinico.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import {
  bpValidator, rangoNumerico, clasificarVital, SeveridadVital
} from '../../../shared/validators/clinical.validators';

const ETIQUETAS_SIGNOS: Record<string, string> = {
  peso: 'Peso',
  talla: 'Talla',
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

  private destruir$ = new Subject<void>();

  paciente: PacienteContexto | null = null;

  constructor(
    private fb: FormBuilder,
    private toast: ToastService,
    private confirm: ConfirmService,
    private deepseekService: DeepseekService,
    private vozService: VozService,
    private clinicoService: ClinicoService,
    private pacienteContexto: PacienteContextoService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;

    this.form = this.fb.group({
      peso:                  [null, [rangoNumerico(0.5, 400)]],
      talla:                 [null, [rangoNumerico(20, 250)]],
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
    return !!(v.peso || v.temperatura || v.presionArterial || v.saturacion ||
              v.frecuenciaCardiaca || v.frecuenciaRespiratoria);
  }

  guardar(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.toast.error('Corrija los valores marcados antes de guardar.');
      return;
    }
    if (!this.hayAlgunSigno) {
      this.toast.advertencia('Registre al menos un signo vital.');
      return;
    }
    const v = this.form.value;
    this.clinicoService.crearNotaConsulta({
      pacienteId: this.paciente?.id ?? null,
      reservaId: this.paciente?.reservaId ?? null,
      peso: v.peso,
      talla: v.talla,
      temperatura: v.temperatura,
      presionArterial: v.presionArterial || null,
      saturacion: v.saturacion,
      frecuenciaCardiaca: v.frecuenciaCardiaca,
      frecuenciaRespiratoria: v.frecuenciaRespiratoria
    }).subscribe({
      next: () => {
        this.guardado = true;
        this.toast.exito('Signos vitales registrados correctamente.');
      },
      error: err => {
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
    this.form.reset({ presionArterial: '' });
    this.imc = null;
    this.guardado = false;
    this.camposFaltantes = [];
    this.modoVoz = 'inactivo';
  }
}
