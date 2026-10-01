import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { Diagnostico } from '../../../core/models/clinico.model';
import { ClinicoService } from '../../../core/services/clinico.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { ToastService } from '../../../shared/services/toast.service';
import { PushNotificationService } from '../../../shared/services/push-notification.service';
import { PacienteContextoService, PacienteContexto } from '../../../core/services/paciente-contexto.service';
import { ReservaService } from '../../../core/services/reserva.service';

@Component({
  standalone: false,
  selector: 'app-consulta',
  templateUrl: './consulta.page.html',
  styleUrls: ['./consulta.page.scss']
})
export class ConsultaPage implements OnInit {
  diagnosticos: Diagnostico[] = [];
  cargando = true;
  guardado = false;

  procesandoVoz = false;
  camposFaltantes: string[] = [];
  private avisoFaltantesEnviado = false;

  paciente: PacienteContexto | null = null;

  form = {
    subjetivo: '',
    objetivo: '',
    analisis: '',
    plan: '',
    diagnosticoId: null as number | null,
    diagnosticoTipo: 'definitivo' as 'definitivo' | 'presuntivo',
    indicaciones: ''
  };

  constructor(
    private clinicoService: ClinicoService,
    private deepseekService: DeepseekService,
    private toastService: ToastService,
    private pushNotificationService: PushNotificationService,
    private pacienteContexto: PacienteContextoService,
    private reservaService: ReservaService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.paciente = this.pacienteContexto.pacienteActual;
    this.clinicoService.listarDiagnosticos().subscribe(lista => {
      this.diagnosticos = lista;
      this.cargando = false;
    });
  }

  onErrorVoz(msg: string): void {
    this.toastService.error(msg);
  }

  procesarTranscripcion(texto: string): void {
    this.procesandoVoz = true;
    this.deepseekService.extraerCampos(texto, this.diagnosticos, this.form).subscribe({
      next: extraccion => {
        // Aplicar campos: no sobreescribir si ya tienen valor
        if (extraccion.subjetivo && !this.form.subjetivo) {
          this.form.subjetivo = extraccion.subjetivo;
        }
        if (extraccion.objetivo && !this.form.objetivo) {
          this.form.objetivo = extraccion.objetivo;
        }
        if (extraccion.analisis && !this.form.analisis) {
          this.form.analisis = extraccion.analisis;
        }
        if (extraccion.plan && !this.form.plan) {
          this.form.plan = extraccion.plan;
        }
        if (extraccion.diagnosticoId != null && !this.form.diagnosticoId) {
          this.form.diagnosticoId = extraccion.diagnosticoId;
        }
        if (extraccion.diagnosticoTipo) {
          this.form.diagnosticoTipo = extraccion.diagnosticoTipo;
        }
        if (extraccion.indicaciones && !this.form.indicaciones) {
          this.form.indicaciones = extraccion.indicaciones;
        }

        this.camposFaltantes = extraccion.camposFaltantes ?? [];
        this.procesandoVoz = false;

        if (this.camposFaltantes.length === 0) {
          this.toastService.exito('Formulario completado por voz');
        } else {
          const etiquetas: Record<string, string> = {
            subjetivo: 'Subjetivo',
            objetivo: 'Objetivo',
            analisis: 'Análisis',
            plan: 'Plan',
            diagnosticoId: 'Diagnóstico',
            diagnosticoTipo: 'Tipo de diagnóstico',
            indicaciones: 'Indicaciones'
          };
          const nombres = this.camposFaltantes
            .map(c => etiquetas[c] ?? c)
            .join(', ');
          this.toastService.advertencia(`Faltan datos: ${nombres}. Puedes seguir dictando.`);
          if (!this.avisoFaltantesEnviado) {
            this.avisoFaltantesEnviado = true;
            this.pushNotificationService.mostrar(
              'Ops, creo que te olvidaste llenar un dato',
              'o quizás 2 👀'
            );
          }
        }
      },
      error: (err: Error) => {
        this.procesandoVoz = false;
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  nombreDiagnostico(id: number | null): string {
    if (!id) return '';
    const d = this.diagnosticos.find(x => x.dgn_id === id);
    return d ? `${d.dgn_codigo_cie10} — ${d.dgn_nombre}` : '';
  }

  guardar(): void {
    this.clinicoService.crearNotaConsulta({
      pacienteId: this.paciente?.id ?? null,
      reservaId: this.paciente?.reservaId ?? null,
      subjetivo: this.form.subjetivo,
      objetivo: this.form.objetivo,
      analisis: this.form.analisis,
      plan: this.form.plan,
      diagnosticoId: this.form.diagnosticoId,
      diagnosticoTipo: this.form.diagnosticoTipo,
      indicaciones: this.form.indicaciones
    }).subscribe({
      next: () => {
        this.guardado = true;
        this.toastService.exito('Nota de consulta guardada correctamente.');
        // Consulta guardada = atención cerrada: si el paciente vino de una reserva del
        // worklist, se refleja el cambio para que el dashboard deje de listarla como pendiente.
        if (this.paciente?.reservaId != null) {
          this.reservaService.actualizarEstado(this.paciente.reservaId, 'atendida').subscribe({
            error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el estado de la reserva.')
          });
        }
      },
      error: err => {
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la nota de consulta.');
      }
    });
  }

  nueva(): void {
    this.form = {
      subjetivo: '', objetivo: '', analisis: '', plan: '',
      diagnosticoId: null, diagnosticoTipo: 'definitivo', indicaciones: ''
    };
    this.guardado = false;
    this.camposFaltantes = [];
    this.avisoFaltantesEnviado = false;
    this.procesandoVoz = false;
  }

  continuarAPrescripcion(): void {
    this.router.navigate(['/consulta-externa/prescripcion']);
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate(['/consulta-externa/dashboard']);
  }
}
