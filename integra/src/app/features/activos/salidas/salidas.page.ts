import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoSalida, MOTIVO_SALIDA_UI } from '../../../core/models/activo.model';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { formatearFecha, mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-salidas-activos',
  templateUrl: './salidas.page.html'
})
export class SalidasActivosPage implements OnInit {
  filtro: 'abiertas' | 'cerradas' | 'todas' = 'abiertas';
  items: ActivoSalida[] = [];
  cargando = true;
  readonly formatearFecha = formatearFecha;
  readonly motivos = MOTIVO_SALIDA_UI;

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService, private pdf: PdfActivosService) {}

  comprobante(s: ActivoSalida): void {
    if (!s.activo) return;
    this.pdf.comprobanteSalida(s, s.activo, s.activo.custodio);
  }

  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.activos.listarSalidas(this.filtro).subscribe({
      next: r => { this.items = r.items; this.cargando = false; },
      error: e => { this.cargando = false; this.toast.error(mensajeError(e)); }
    });
  }

  async retornar(s: ActivoSalida): Promise<void> {
    const ok = await this.confirmService.confirmar({
      titulo: 'Registrar retorno',
      mensaje: `${s.activo?.codigo ?? ''} volverá a su estado anterior.`,
      textoConfirmar: 'Registrar'
    });
    if (!ok) return;
    this.activos.registrarRetorno(s.id).subscribe({
      next: () => { this.toast.exito('Retorno registrado'); this.cargar(); },
      error: e => this.toast.error(mensajeError(e))
    });
  }
}
