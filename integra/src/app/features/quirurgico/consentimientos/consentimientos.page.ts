import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import {
  ConsentimientoProcedimiento,
  ConsentimientoProcedimientoService,
} from '../../../core/services/consentimiento-procedimiento.service';
import { MedicoService } from '../../../core/services/medico.service';
import { Medico } from '../../../core/models/medico.model';
import { ToastService } from '../../../shared/services/toast.service';

const ORIGEN_TIPO = 'cirugia';

@Component({
  standalone: false,
  selector: 'app-consentimientos-procedimiento',
  templateUrl: './consentimientos.page.html',
  styleUrls: ['./consentimientos.page.scss'],
})
export class ConsentimientosProcedimientoPage implements OnInit {
  cirugiaId = 0;
  paciente = '';
  ci = '';

  consentimientos: ConsentimientoProcedimiento[] = [];
  medicos: Medico[] = [];
  cargando = true;
  procesando = false;

  mostrarForm = false;
  form = { procedimientoDescripcion: '', riesgosExplicados: '', medicoId: null as number | null };

  /** Reconfirmación de CI por consentimiento pendiente — clave = cop_id. Mismo gate de
   *  "verificación física de identidad" usado en solicitar-acceso.page.ts. */
  ciConfirmacion: Record<number, string> = {};
  errorPorId: Record<number, string> = {};
  otorgandoId: number | null = null;
  rechazandoId: number | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private consentimientoService: ConsentimientoProcedimientoService,
    private medicoService: MedicoService,
    private toastService: ToastService,
  ) {}

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const idParam = Number(params.get('cirugiaId') ?? 0);
    this.cirugiaId = Number.isFinite(idParam) && idParam > 0 ? idParam : 0;
    this.paciente = params.get('paciente') ?? '';
    this.ci = params.get('ci') ?? '';

    if (!this.cirugiaId) {
      this.cargando = false;
      return;
    }

    this.medicoService.listarMedicos().subscribe(medicos => this.medicos = medicos);
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.consentimientoService.listarPorOrigen(ORIGEN_TIPO, this.cirugiaId).subscribe({
      next: lista => {
        this.consentimientos = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudieron cargar los consentimientos');
      }
    });
  }

  abrirForm(): void {
    this.form = { procedimientoDescripcion: '', riesgosExplicados: '', medicoId: null };
    this.mostrarForm = true;
  }

  cancelarForm(): void {
    this.mostrarForm = false;
  }

  formValido(): boolean {
    return !!this.form.procedimientoDescripcion.trim();
  }

  registrarConsentimiento(): void {
    if (!this.formValido()) return;
    this.procesando = true;
    this.consentimientoService.crearConsentimiento({
      ci: this.ci,
      paciente: this.paciente,
      origenTipo: ORIGEN_TIPO,
      origenId: this.cirugiaId,
      procedimientoDescripcion: this.form.procedimientoDescripcion.trim(),
      riesgosExplicados: this.form.riesgosExplicados.trim() || undefined,
      medicoId: this.form.medicoId,
    }).subscribe({
      next: () => {
        this.procesando = false;
        this.mostrarForm = false;
        this.cargar();
        this.toastService.exito('Consentimiento informado registrado');
      },
      error: err => {
        this.procesando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el consentimiento');
      }
    });
  }

  /** Habilita "Otorgar" solo si el operador reconfirmó el CI real del paciente. */
  puedeOtorgar(c: ConsentimientoProcedimiento): boolean {
    const ingresado = (this.ciConfirmacion[c.cop_id] ?? '').trim();
    return !!ingresado && ingresado === c.cop_ci.trim();
  }

  otorgar(c: ConsentimientoProcedimiento): void {
    if (!this.puedeOtorgar(c)) return;
    this.otorgandoId = c.cop_id;
    this.errorPorId[c.cop_id] = '';
    this.consentimientoService.otorgarConsentimiento(c.cop_id, this.ciConfirmacion[c.cop_id].trim()).subscribe({
      next: () => {
        this.otorgandoId = null;
        this.cargar();
        this.toastService.exito('Consentimiento otorgado');
      },
      error: err => {
        this.otorgandoId = null;
        const mensaje = err?.error?.error?.message ?? 'No se pudo otorgar el consentimiento. Verifique el CI ingresado.';
        this.errorPorId[c.cop_id] = mensaje;
        this.toastService.error(mensaje);
      }
    });
  }

  rechazar(c: ConsentimientoProcedimiento): void {
    this.rechazandoId = c.cop_id;
    this.consentimientoService.rechazarConsentimiento(c.cop_id).subscribe({
      next: () => {
        this.rechazandoId = null;
        this.cargar();
        this.toastService.exito('Consentimiento rechazado');
      },
      error: err => {
        this.rechazandoId = null;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo rechazar el consentimiento');
      }
    });
  }

  nombreMedico(id: number | null): string {
    if (!id) return '—';
    const m = this.medicos.find(x => x.mdc_id === id);
    return m ? `${m.mdc_nombre} ${m.mdc_apellido_paterno} ${m.mdc_apellido_materno}`.trim() : '—';
  }

  colorEstado(e: string): string {
    return ({ pendiente: 'warning', otorgado: 'success', rechazado: 'danger' } as Record<string, string>)[e] ?? 'medium';
  }

  etiquetaEstado(e: string): string {
    return ({ pendiente: 'Pendiente', otorgado: 'Otorgado', rechazado: 'Rechazado' } as Record<string, string>)[e] ?? e;
  }

  volver(): void {
    this.router.navigate(['/quirurgico/programacion']);
  }
}
