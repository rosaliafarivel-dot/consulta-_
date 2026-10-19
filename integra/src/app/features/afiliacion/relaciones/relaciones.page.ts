import { Component, OnInit } from '@angular/core';
import { AlertController, ToastController } from '@ionic/angular';
import { PadronService } from '../../../core/services/padron.service';
import { Paciente, Parentesco, RelacionFamiliar } from '../../../core/models/persona.model';
import {
  ETIQUETA_DOCUMENTO, ETIQUETA_PARENTESCO, ETIQUETA_RELACION, ICONO_PARENTESCO,
  PARENTESCOS, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';

/**
 * Relaciones familiares titular ↔ beneficiario.
 *
 * Sustituye a la pantalla de "beneficiarios", que duplicaba los datos de la
 * persona. Ahora el beneficiario es una Persona del padrón y esta pantalla sólo
 * administra el VÍNCULO: parentesco, vigencia, documento que lo acredita y
 * estado. Terminar un vínculo lo cierra con fecha; nunca lo borra.
 */
@Component({
  standalone: false,
  selector: 'app-relaciones',
  templateUrl: './relaciones.page.html',
  styleUrls: ['./relaciones.page.scss']
})
export class RelacionesPage implements OnInit {
  readonly parentescos = PARENTESCOS;

  relaciones: RelacionFamiliar[] = [];
  cargando = false;
  filtroEstado = '';
  readonly estados = [
    { valor: '', etiqueta: 'Todos' },
    { valor: 'VALIDADA', etiqueta: 'Acreditados' },
    { valor: 'PENDIENTE', etiqueta: 'Sin acreditar' },
    { valor: 'OBSERVADA', etiqueta: 'Observados' },
    { valor: 'TERMINADA', etiqueta: 'Terminados' },
  ];

  // Alta
  mostrandoAlta = false;
  docTitular = '';
  docBeneficiario = '';
  titular: Paciente | null = null;
  beneficiario: Paciente | null = null;
  buscandoTitular = false;
  buscandoBeneficiario = false;
  parentesco: Parentesco | '' = '';
  fechaInicio = new Date().toISOString().slice(0, 10);
  guardando = false;

  constructor(
    private padron: PadronService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  aplicarEstado(estado: string): void {
    this.filtroEstado = estado;
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    this.padron.listarRelaciones({ estado: this.filtroEstado || undefined }).subscribe({
      next: lista => {
        this.relaciones = lista;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.avisar('No se pudieron cargar las relaciones');
      }
    });
  }

  // ── Alta ──────────────────────────────────────────────────────────

  abrirAlta(): void {
    this.mostrandoAlta = true;
    this.docTitular = '';
    this.docBeneficiario = '';
    this.titular = null;
    this.beneficiario = null;
    this.parentesco = '';
    this.fechaInicio = new Date().toISOString().slice(0, 10);
  }

  buscarTitular(): void {
    const doc = this.docTitular.trim();
    if (!doc) return;
    this.buscandoTitular = true;
    this.padron.buscarPorDocumento(doc).subscribe({
      next: p => {
        this.titular = p ?? null;
        this.buscandoTitular = false;
        if (!p) this.avisar('No existe una persona con ese documento');
        else if (p.rol !== 'TITULAR') this.avisar('Esa persona no tiene una afiliación vigente como titular');
      },
      error: () => { this.buscandoTitular = false; this.avisar('Error al buscar el titular'); }
    });
  }

  buscarBeneficiario(): void {
    const doc = this.docBeneficiario.trim();
    if (!doc) return;
    this.buscandoBeneficiario = true;
    this.padron.buscarPorDocumento(doc).subscribe({
      next: p => {
        this.beneficiario = p ?? null;
        this.buscandoBeneficiario = false;
        if (!p) this.avisar('No existe una persona con ese documento. Regístrela primero en el padrón.');
      },
      error: () => { this.buscandoBeneficiario = false; this.avisar('Error al buscar el beneficiario'); }
    });
  }

  get altaValida(): boolean {
    return !!(this.titular && this.beneficiario && this.parentesco && this.fechaInicio
      && this.titular.id !== this.beneficiario.id);
  }

  guardar(): void {
    if (!this.altaValida || this.guardando) return;
    this.guardando = true;
    this.padron.crearRelacion({
      titularPersonaId: this.titular!.id,
      beneficiarioPersonaId: this.beneficiario!.id,
      parentesco: this.parentesco,
      fechaInicio: this.fechaInicio
    }).subscribe({
      next: r => {
        this.guardando = false;
        this.mostrandoAlta = false;
        this.avisar(r.estado === 'PENDIENTE'
          ? 'Vínculo creado como PENDIENTE: falta el documento que lo acredita'
          : 'Vínculo registrado');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.avisar(err?.error?.error?.message ?? 'No se pudo crear el vínculo');
      }
    });
  }

  // ── Acciones ──────────────────────────────────────────────────────

  async terminar(r: RelacionFamiliar): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Terminar vínculo',
      message: `Se cerrará el vínculo de ${r.beneficiarioNombre} con ${r.titularNombre}. El registro se conserva en el historial.`,
      inputs: [
        { name: 'fechaFin', type: 'date', value: new Date().toISOString().slice(0, 10) },
        { name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Terminar',
          role: 'destructive',
          handler: (datos: { fechaFin: string; motivo: string }) => {
            if (!datos.motivo?.trim()) {
              this.avisar('El motivo es obligatorio');
              return false;
            }
            this.padron.terminarRelacion(r.id, datos.motivo, datos.fechaFin).subscribe({
              next: () => { this.avisar('Vínculo terminado'); this.cargar(); },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo terminar el vínculo')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  async observar(r: RelacionFamiliar): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Observar vínculo',
      inputs: [{ name: 'observacion', type: 'text', placeholder: 'Qué falta o qué no coincide' }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Observar',
          handler: (datos: { observacion: string }) => {
            this.padron.cambiarEstadoRelacion(r.id, {
              estado: 'OBSERVADA',
              observacion: datos.observacion
            }).subscribe({
              next: () => { this.avisar('Vínculo observado'); this.cargar(); },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo observar el vínculo')
            });
          }
        }
      ]
    });
    await alert.present();
  }

  // ── Presentación ──────────────────────────────────────────────────

  /** Mismo criterio que el padrón: sólo se marca lo que requiere acción. */
  requiereAtencion(r: RelacionFamiliar): boolean {
    return r.estado !== 'VALIDADA';
  }

  etiquetaDocumento(tipo: string): string {
    return ETIQUETA_DOCUMENTO[tipo] ?? tipo.replace(/_/g, ' ').toLowerCase();
  }

  tono(r: RelacionFamiliar): TonoEstado { return TONO_RELACION[r.estado]; }
  texto(r: RelacionFamiliar): string { return ETIQUETA_RELACION[r.estado]; }
  etiquetaParentesco(p: Parentesco): string { return ETIQUETA_PARENTESCO[p]; }
  iconoParentesco(p: Parentesco): string { return ICONO_PARENTESCO[p]; }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 3000, position: 'bottom' });
    await toast.present();
  }
}
