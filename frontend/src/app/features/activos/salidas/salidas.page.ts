import { Component, OnInit } from '@angular/core';
import { ActivoService } from '../../../core/services/activo.service';
import { ActivoSalida, MOTIVO_SALIDA_UI } from '../../../core/models/activo.model';
import { AccionTabla, ColumnaTabla } from '../../../shared/components/data-table/data-table.component';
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

  readonly columnas: ColumnaTabla[] = [
    { clave: 'codigo', titulo: 'Código' },
    { clave: 'activo', titulo: 'Activo' },
    { clave: 'motivo', titulo: 'Motivo' },
    { clave: 'destino', titulo: 'Destino' },
    { clave: 'custodio', titulo: 'Custodio' },
    { clave: 'salida', titulo: 'Salió' },
    { clave: 'retorno', titulo: 'Retorno' },
    { clave: 'estado', titulo: 'Estado' }
  ];
  readonly acciones: AccionTabla[] = [
    { id: 'comprobante', icono: 'document-text-outline', titulo: 'Comprobante de salida (PDF)', tono: 'primary' },
    { id: 'retorno', icono: 'return-down-back-outline', titulo: 'Registrar retorno', tono: 'success', visible: f => !!f['_abierta'] }
  ];

  constructor(private activos: ActivoService, private toast: ToastService, private confirmService: ConfirmService, private pdf: PdfActivosService) {}

  get filas() {
    return this.items.map(s => ({
      id: s.id,
      codigo: s.activo?.codigo ?? '—',
      activo: s.activo?.nombre ?? '—',
      motivo: this.motivos[s.motivo] ?? s.motivo,
      destino: s.destino ?? '—',
      custodio: s.activo?.custodio?.nombreCompleto ?? '—',
      salida: formatearFecha(s.fechaSalida),
      retorno: s.fechaRetornoReal ? `Retornó ${formatearFecha(s.fechaRetornoReal)}` : s.fechaRetornoEstimada ? `Est. ${formatearFecha(s.fechaRetornoEstimada, true)}` : '—',
      estado: s.abierta ? (s.vencida ? 'Vencida' : 'Abierta') : 'Retornada',
      _abierta: s.abierta
    }));
  }

  ejecutarAccion(ev: { accion: string; fila: Record<string, any> }): void {
    const s = this.items.find(x => x.id === ev.fila['id']);
    if (!s) return;
    if (ev.accion === 'comprobante') this.comprobante(s); else this.retornar(s);
  }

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
