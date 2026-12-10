import { Component, OnInit } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ConfiguracionInteroperabilidad, Hl7Service, MensajeHl7 } from '../../../core/services/hl7.service';
import { DicomService, EventoDicom } from '../../../core/services/dicom.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-interoperabilidad',
  templateUrl: './interoperabilidad.page.html',
  styleUrls: ['./interoperabilidad.page.scss']
})
export class InteroperabilidadPage implements OnInit {
  cargando = true;
  guardando = false;
  reenviando: number | null = null;
  pestania: 'hl7' | 'dicom' = 'hl7';

  form: {
    hl7Habilitado: boolean; hl7Host: string; hl7Puerto: number | null; hl7TimeoutMs: number;
    dicomHabilitado: boolean; dicomAeTitleLocal: string;
  } = {
    hl7Habilitado: false, hl7Host: '', hl7Puerto: null, hl7TimeoutMs: 5000,
    dicomHabilitado: false, dicomAeTitleLocal: ''
  };

  mensajes: MensajeHl7[] = [];
  eventosDicom: EventoDicom[] = [];

  constructor(
    private hl7Service: Hl7Service,
    private dicomService: DicomService,
    private toastService: ToastService,
    private route: ActivatedRoute
  ) {}

  ngOnInit(): void {
    this.route.data.subscribe(data => {
      this.pestania = data['pestania'] === 'dicom' ? 'dicom' : 'hl7';
    });
    this.cargar();
  }

  private cargar(): void {
    this.cargando = true;
    this.hl7Service.obtenerConfiguracion().subscribe({
      next: (config: ConfiguracionInteroperabilidad) => {
        this.form = {
          hl7Habilitado: config.cfi_hl7_habilitado,
          hl7Host: config.cfi_hl7_host ?? '',
          hl7Puerto: config.cfi_hl7_puerto,
          hl7TimeoutMs: config.cfi_hl7_timeout_ms,
          dicomHabilitado: config.cfi_dicom_habilitado,
          dicomAeTitleLocal: config.cfi_dicom_ae_title_local ?? ''
        };
        this.cargarMensajes();
      },
      error: err => {
        this.cargando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la configuración de interoperabilidad');
      }
    });
  }

  private cargarMensajes(): void {
    this.hl7Service.listarMensajes().subscribe({
      next: mensajes => { this.mensajes = mensajes; this.cargarEventosDicom(); },
      error: err => {
        this.cargando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la bitácora HL7');
      }
    });
  }

  private cargarEventosDicom(): void {
    this.dicomService.listarEventos().subscribe({
      next: eventos => { this.eventosDicom = eventos; this.cargando = false; },
      error: err => {
        this.cargando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo cargar la bitácora DICOM');
      }
    });
  }

  get formValido(): boolean {
    if (!this.form.hl7Habilitado) return true;
    return !!(this.form.hl7Host.trim() && this.form.hl7Puerto);
  }

  guardar(): void {
    if (!this.formValido) return;
    this.guardando = true;
    this.hl7Service.actualizarConfiguracion({
      hl7Habilitado: this.form.hl7Habilitado,
      hl7Host: this.form.hl7Host.trim() || null,
      hl7Puerto: this.form.hl7Puerto,
      hl7TimeoutMs: this.form.hl7TimeoutMs,
      dicomHabilitado: this.form.dicomHabilitado,
      dicomAeTitleLocal: this.form.dicomAeTitleLocal.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Configuración de interoperabilidad guardada');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la configuración');
      }
    });
  }

  reenviar(mensaje: MensajeHl7): void {
    this.reenviando = mensaje.hl7_id;
    this.hl7Service.reenviarMensaje(mensaje.hl7_id).subscribe({
      next: actualizado => {
        this.reenviando = null;
        this.mensajes = this.mensajes.map(m => m.hl7_id === actualizado.hl7_id ? actualizado : m);
        if (actualizado.hl7_estado === 'enviado') {
          this.toastService.exito('Mensaje reenviado y entregado');
        } else {
          this.toastService.error(actualizado.hl7_ultimo_error ?? 'El reenvío falló nuevamente');
        }
      },
      error: err => {
        this.reenviando = null;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo reenviar el mensaje');
      }
    });
  }
}
