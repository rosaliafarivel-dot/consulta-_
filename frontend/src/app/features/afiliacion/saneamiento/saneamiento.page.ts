import { Component, OnInit } from '@angular/core';
import { ToastController } from '@ionic/angular';
import { PadronService } from '../../../core/services/padron.service';
import { ItemSaneamiento, ReportePadron } from '../../../core/models/persona.model';
import { ETIQUETA_IDENTIDAD, TONO_IDENTIDAD } from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';

/**
 * Cola de saneamiento y totales de población.
 *
 * La normativa es explícita: los registros observados o no validados NO se
 * borran ni se ocultan — se listan para que el ente gestor los corrija, y
 * quedan fuera del conteo de población validada que se reporta a la ASUSS.
 */
@Component({
  standalone: false,
  selector: 'app-saneamiento',
  templateUrl: './saneamiento.page.html',
  styleUrls: ['./saneamiento.page.scss']
})
export class SaneamientoPage implements OnInit {
  pendientes: ItemSaneamiento[] = [];
  total = 0;
  pagina = 1;
  cargando = false;

  reporte: ReportePadron | null = null;
  enviando = false;

  constructor(private padron: PadronService, private toastCtrl: ToastController) {}

  ngOnInit(): void {
    this.cargar();
    this.cargarTotales();
  }

  cargar(): void {
    this.cargando = true;
    this.padron.colaSaneamiento(this.pagina).subscribe({
      next: p => {
        this.pendientes = p.items;
        this.total = p.total;
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.avisar('No se pudo cargar la cola de saneamiento'); }
    });
  }

  cargarTotales(): void {
    this.padron.totalesPadron().subscribe({
      next: r => (this.reporte = r),
      error: () => this.avisar('No se pudieron calcular los totales')
    });
  }

  revalidar(item: ItemSaneamiento): void {
    this.padron.validarIdentidad(item.personaId).subscribe({
      next: v => {
        this.avisar(`${item.nombreCompleto}: ${v.resultado}`);
        this.cargar();
        this.cargarTotales();
      },
      error: () => this.avisar('No se pudo revalidar')
    });
  }

  enviarAMonitor(): void {
    this.enviando = true;
    this.padron.enviarAMonitor().subscribe({
      next: () => {
        this.enviando = false;
        this.avisar('Declaración enviada a MONITOR');
      },
      error: () => {
        this.enviando = false;
        this.avisar('No se pudo enviar la declaración');
      }
    });
  }

  tono(item: ItemSaneamiento): TonoEstado { return TONO_IDENTIDAD[item.estadoIdentidad]; }
  texto(item: ItemSaneamiento): string { return ETIQUETA_IDENTIDAD[item.estadoIdentidad]; }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2800, position: 'bottom' });
    await toast.present();
  }
}
