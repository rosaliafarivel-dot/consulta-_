import { Component } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoSalida, MOTIVO_SALIDA_UI } from '../../../core/models/activo.model';
import { ToastService } from '../../../shared/services/toast.service';
import { PdfActivosService } from '../../../shared/services/pdf-activos.service';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { formatearFecha, mensajeError } from '../activos.util';

@Component({
  standalone: false,
  selector: 'app-salidas-activos',
  templateUrl: './salidas.page.html',
  styleUrls: ['./salidas.page.scss']
})
export class SalidasActivosPage {
  readonly vistas = [
    { valor: 'abiertas', nombre: 'Abiertas' },
    { valor: 'vencidas', nombre: 'Vencidas' },
    { valor: 'cerradas', nombre: 'Retornadas' },
    { valor: 'todas', nombre: 'Todas' }
  ] as const;
  filtro: typeof this.vistas[number]['valor'] = 'abiertas';
  items: ActivoSalida[] = [];
  q = '';
  total = 0;
  pagina = 1;
  readonly porPagina = 25;
  cargando = false;
  error = '';
  retornando = false;
  readonly formatearFecha = formatearFecha;
  readonly motivos = MOTIVO_SALIDA_UI;
  private consulta?: Subscription;

  constructor(
    private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService,
    private pdf: PdfActivosService, private ruta: ActivatedRoute
  ) {}

  ionViewWillEnter(): void {
    this.filtro = this.ruta.snapshot.queryParamMap.get('estado') === 'vencidas' ? 'vencidas' : 'abiertas';
    this.q = '';
    this.cargar();
  }

  comprobante(s: ActivoSalida): void {
    if (s.activo) this.pdf.comprobanteSalida(s, s.activo, s.activo.custodio);
  }

  cargar(pagina = 1): void {
    this.consulta?.unsubscribe();
    this.cargando = true;
    this.error = '';
    this.pagina = pagina;
    this.consulta = this.activos.listarSalidas(this.filtro, { q: this.q, pagina, porPagina: this.porPagina }).subscribe({
      next: r => {
        if (!r.items.length && pagina > 1) {
          this.cargar();
          return;
        }
        this.items = r.items;
        this.total = r.total;
        this.cargando = false;
      },
      error: e => {
        this.cargando = false;
        this.error = mensajeError(e, 'No se pudieron cargar las salidas.');
      }
    });
  }

  async retornar(s: ActivoSalida): Promise<void> {
    if (this.retornando || !s.abierta) return;
    this.retornando = true;
    const ok = await this.confirmService.confirmar({
      titulo: 'Registrar retorno',
      mensaje: `¿Ya regresó el activo ${s.activo?.codigo ?? s.activoId}? Recuperará el estado anterior a la salida.`,
      textoConfirmar: 'Registrar'
    });
    if (!ok) {
      this.retornando = false;
      return;
    }
    this.activos.registrarRetorno(s.id).subscribe({
      next: () => {
        this.retornando = false;
        this.toast.exito('Retorno registrado');
        this.cargar(this.pagina);
      },
      error: e => {
        this.retornando = false;
        this.toast.error(mensajeError(e));
        this.cargar(this.pagina);
      }
    });
  }
}
