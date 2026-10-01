import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { combineLatest } from 'rxjs';
import { Diagnostico } from '../../../core/models/clinico.model';
import { ClinicoService, Medicamento } from '../../../core/services/clinico.service';
import { PrescripcionService } from '../../../core/services/prescripcion.service';
import { PacienteContextoService } from '../../../core/services/paciente-contexto.service';
import { AuthService } from '../../../core/services/auth.service';
import { PdfPrescripcionService } from '../../../shared/services/pdf-prescripcion.service';
import { DeepseekService } from '../../../core/services/deepseek.service';
import { VozService } from '../../../core/services/voz.service';
import { ToastService } from '../../../shared/services/toast.service';

/** Sentinel de opción "Otros" en el select de medicamento. */
const OTROS = -1;

interface ItemReceta {
  medicamento: Medicamento | null;
  nombreLibre?: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  via: string;
}

@Component({
  standalone: false,
  selector: 'app-prescripcion',
  templateUrl: './prescripcion.page.html',
  styleUrls: ['./prescripcion.page.scss']
})
export class PrescripcionPage implements OnInit {
  diagnosticos: Diagnostico[] = [];
  medicamentos: Medicamento[] = [];
  cargando = true;
  emitida = false;
  codigoEmitido = '';

  readonly OTROS = OTROS;
  esOtros = false;

  modoVoz: 'inactivo' | 'escuchando' | 'procesando' = 'inactivo';

  diagnosticoId: number | null = null;
  items: ItemReceta[] = [];

  nuevoItem = {
    medicamentoId: null as number | null,
    nombreLibre: '',
    dosis: '',
    frecuencia: '',
    duracion: '',
    via: ''
  };

  readonly frecuencias = ['Cada 4 horas', 'Cada 6 horas', 'Cada 8 horas', 'Cada 12 horas', 'Una vez al día', 'Dos veces al día', 'Tres veces al día'];
  readonly duraciones = ['3 días', '5 días', '7 días', '10 días', '14 días', '21 días', '30 días', 'Indefinido'];

  constructor(
    private clinicoService: ClinicoService,
    private prescripcionService: PrescripcionService,
    private pacienteContexto: PacienteContextoService,
    private authService: AuthService,
    private pdfService: PdfPrescripcionService,
    private deepseekService: DeepseekService,
    private vozService: VozService,
    private toastService: ToastService,
    private router: Router
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.clinicoService.listarDiagnosticos(),
      this.clinicoService.listarMedicamentos()
    ]).subscribe(([diagnosticos, medicamentos]) => {
      this.diagnosticos = diagnosticos;
      this.medicamentos = medicamentos;
      this.cargando = false;
    });
  }

  onMedicamentoChange(): void {
    this.esOtros = this.nuevoItem.medicamentoId === OTROS;
    if (this.esOtros) {
      this.nuevoItem.via = '';
      return;
    }
    const med = this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId);
    if (med) this.nuevoItem.via = med.mdm_via_administracion;
  }

  agregarItem(): void {
    const med = this.esOtros ? null : this.medicamentos.find(m => m.mdm_id === this.nuevoItem.medicamentoId) ?? null;
    const nombreLibre = this.nuevoItem.nombreLibre.trim();
    if ((!med && !nombreLibre) || !this.nuevoItem.dosis || !this.nuevoItem.frecuencia || !this.nuevoItem.duracion) return;
    this.items.push({
      medicamento: med,
      nombreLibre: med ? undefined : nombreLibre,
      dosis: this.nuevoItem.dosis,
      frecuencia: this.nuevoItem.frecuencia,
      duracion: this.nuevoItem.duracion,
      via: this.nuevoItem.via
    });
    this.nuevoItem = { medicamentoId: null, nombreLibre: '', dosis: '', frecuencia: '', duracion: '', via: '' };
    this.esOtros = false;
  }

  eliminarItem(index: number): void {
    this.items.splice(index, 1);
  }

  activarVoz(): void {
    if (this.modoVoz !== 'inactivo') {
      if (this.modoVoz === 'escuchando') {
        this.vozService.detener();
      }
      return;
    }

    if (!this.vozService.disponible) {
      this.toastService.error('Micrófono no disponible en este navegador.');
      return;
    }

    this.modoVoz = 'escuchando';

    this.vozService.iniciarEscucha('es-ES').subscribe({
      next: transcript => {
        this.modoVoz = 'procesando';
        this.procesarTranscripcion(transcript);
      },
      error: err => {
        this.modoVoz = 'inactivo';
        const msg = typeof err === 'string' ? err : 'Error al capturar audio';
        this.toastService.error(msg);
      }
    });
  }

  private procesarTranscripcion(texto: string): void {
    this.deepseekService.extraerPrescripcion(texto, this.medicamentos, this.diagnosticos).subscribe({
      next: extraccion => {
        if (extraccion.diagnosticoId != null && !this.diagnosticoId) {
          this.diagnosticoId = extraccion.diagnosticoId;
        }
        (extraccion.items ?? []).forEach(item => {
          const med = this.medicamentos.find(m => m.mdm_id === item.medicamentoId);
          if (med && item.dosis && item.frecuencia && item.duracion) {
            this.items.push({
              medicamento: med,
              dosis: item.dosis,
              frecuencia: item.frecuencia,
              duracion: item.duracion,
              via: med.mdm_via_administracion
            });
          }
        });
        this.modoVoz = 'inactivo';
        this.toastService.exito(`Receta actualizada por voz (${this.items.length} medicamento(s))`);
      },
      error: (err: Error) => {
        this.modoVoz = 'inactivo';
        this.toastService.error(err.message ?? 'Error al procesar con DeepSeek');
      }
    });
  }

  nombreItem(item: ItemReceta): string {
    return item.medicamento?.mdm_nombre_comercial ?? item.nombreLibre ?? '';
  }

  emitir(): void {
    const paciente = this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();
    this.prescripcionService.emitirPrescripcion({
      prs_paciente_id: paciente?.id ?? null,
      prs_paciente_nombre: paciente?.nombreCompleto ?? 'Paciente sin identificar',
      prs_medico_nombre: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      prs_diagnostico_id: this.diagnosticoId,
      prs_fecha: new Date().toISOString().slice(0, 10),
      prs_items: this.items.map(item => ({
        itp_medicamento_id: item.medicamento?.mdm_id ?? null,
        itp_medicamento_nombre: this.nombreItem(item),
        itp_dosis: item.dosis,
        itp_frecuencia: item.frecuencia,
        itp_duracion: item.duracion,
        itp_via: item.via
      }))
    }).subscribe(nueva => {
      this.codigoEmitido = nueva.prs_codigo;
      this.emitida = true;
    });
  }

  imprimir(): void {
    const paciente = this.pacienteContexto.pacienteActual;
    const usuario = this.authService.obtenerUsuarioActual();
    const diagnostico = this.diagnosticos.find(d => d.dgn_id === this.diagnosticoId);
    this.pdfService.generar({
      codigo: this.codigoEmitido || 'BORRADOR',
      paciente: paciente?.nombreCompleto ?? 'Paciente sin identificar',
      medico: usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}` : 'Médico',
      fecha: new Date().toISOString().slice(0, 10),
      diagnostico: diagnostico ? `${diagnostico.dgn_codigo_cie10} — ${diagnostico.dgn_nombre}` : undefined,
      items: this.items.map(item => ({
        nombre: this.nombreItem(item),
        dosis: item.dosis,
        frecuencia: item.frecuencia,
        duracion: item.duracion,
        via: item.via
      }))
    });
  }

  nueva(): void {
    this.diagnosticoId = null;
    this.items = [];
    this.emitida = false;
    this.codigoEmitido = '';
  }

  /** Termina la atención: limpia el paciente en contexto y vuelve al worklist. */
  finalizarAtencion(): void {
    this.pacienteContexto.limpiar();
    this.router.navigate(['/consulta-externa/dashboard']);
  }
}
