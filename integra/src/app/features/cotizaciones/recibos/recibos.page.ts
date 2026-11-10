import { Component, OnInit } from '@angular/core';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { ReciboAporte, ReciboOficialCaja } from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-recibos',
  templateUrl: './recibos.page.html',
  styleUrls: ['./recibos.page.scss']
})
export class RecibosPage implements OnInit {
  recibos: ReciboAporte[] = [];
  cargando = false;
  filtroEstado = 'TODOS';

  // Navegación de Vistas: 'bandeja' (tabla) o 'recibo' (documento completo integrado)
  vistaActual: 'bandeja' | 'recibo' = 'bandeja';

  // Visor del Recibo Oficial Integrado en Página
  reciboSeleccionadoParaVisor: ReciboAporte | null = null;
  tabReciboVisor: 'aportes' | 'caja' = 'aportes';

  // Modal de Conciliación Bancaria
  modalConciliarAbierto = false;
  reciboAConciliar: ReciboAporte | null = null;
  conciliando = false;
  ultimoRocEmitido: ReciboOficialCaja | null = null;

  tesoreriaForm = {
    nroDeposito: '',
    banco: 'BANCO UNIÓN S.A.',
    cuentaCorriente: '10000004671158',
    fechaDeposito: new Date().toISOString().slice(0, 10),
    montoDepositado: 0,
    observaciones: 'Conciliación bancaria verificada en Cta. Cte. Banco Unión 10000004671158.'
  };

  readonly meses = [
    { valor: 1, nombre: 'Enero' }, { valor: 2, nombre: 'Febrero' },
    { valor: 3, nombre: 'Marzo' }, { valor: 4, nombre: 'Abril' },
    { valor: 5, nombre: 'Mayo' }, { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' }, { valor: 8, nombre: 'Agosto' },
    { valor: 9, nombre: 'Septiembre' }, { valor: 10, nombre: 'Octubre' },
    { valor: 11, nombre: 'Noviembre' }, { valor: 12, nombre: 'Diciembre' }
  ];

  constructor(
    private cotizacionesService: CotizacionesService,
    private toast: ToastService
  ) { }

  ngOnInit(): void {
    this.cargarRecibos();
  }

  cargarRecibos(): void {
    this.cargando = true;
    const params = this.filtroEstado !== 'TODOS' ? { estado: this.filtroEstado } : undefined;
    this.cotizacionesService.listarRecibosTesoreria(params).subscribe({
      next: (res) => {
        this.recibos = res.recibos || [];
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toast.error('Error al cargar la lista de recibos.');
      }
    });
  }

  // --- VISOR DE RECIBO INTEGRADO EN PÁGINA (SEPARADOS) ---

  abrirVisorRecibo(r: ReciboAporte, tab: 'aportes' | 'caja' = 'aportes'): void {
    this.reciboSeleccionadoParaVisor = r;
    this.tabReciboVisor = tab;
    this.vistaActual = 'recibo';
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  volverABandeja(): void {
    this.vistaActual = 'bandeja';
    this.reciboSeleccionadoParaVisor = null;
    this.cargarRecibos();
  }

  imprimirReciboDesdeVisor(): void {
    if (!this.reciboSeleccionadoParaVisor) return;
    this.imprimirDocumento(this.reciboSeleccionadoParaVisor.id, this.tabReciboVisor);
  }

  abrirEnNuevaPestana(reciboId: number, tipo: 'aportes' | 'caja' = 'aportes'): void {
    const url = `${this.cotizacionesService.obtenerUrlPdfRecibos(reciboId, tipo)}&t=${Date.now()}`;
    window.open(url, '_blank');
  }

  imprimirReciboDirecto(reciboId: number, tipo: 'aportes' | 'caja' = 'aportes'): void {
    this.imprimirDocumento(reciboId, tipo);
  }

  imprimirDocumento(reciboId: number, tipo: 'aportes' | 'caja' = 'aportes'): void {
    const url = `${this.cotizacionesService.obtenerUrlPdfRecibos(reciboId, tipo)}&t=${Date.now()}`;
    let iframe = document.getElementById('printFrameRecibos') as HTMLIFrameElement | null;
    if (!iframe) {
      iframe = document.createElement('iframe');
      iframe.id = 'printFrameRecibos';
      iframe.style.position = 'fixed';
      iframe.style.top = '-9999px';
      iframe.style.left = '-9999px';
      iframe.style.width = '1024px';
      iframe.style.height = '768px';
      iframe.style.border = '0';
      iframe.style.opacity = '0';
      document.body.appendChild(iframe);
    }

    let impreso = false;
    const ejecutar = () => {
      if (impreso) return;
      impreso = true;
      try {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      } catch (err) {
        console.warn('Error al imprimir desde iframe:', err);
        window.open(url, '_blank');
      }
    };

    iframe.onload = () => {
      setTimeout(ejecutar, 200);
    };

    iframe.src = url;

    // Respaldo de seguridad si el iframe no responde en 1.5s
    setTimeout(() => {
      if (!impreso) {
        window.open(url, '_blank');
      }
    }, 1500);
  }

  descargarExcel(reciboId: number): void {
    this.cotizacionesService.descargarExcelRecibo(reciboId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `RECIBOS_OFICIALES_CSCyRA_${reciboId}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.toast.exito('Descarga de Excel completada.');
      },
      error: () => {
        this.toast.error('Error al descargar el archivo Excel.');
      }
    });
  }

  // --- CONCILIACIÓN BANCARIA ---

  abrirModalConciliar(r: ReciboAporte): void {
    this.reciboAConciliar = r;
    this.tesoreriaForm = {
      nroDeposito: r.nroTransaccion || '',
      banco: 'BANCO UNIÓN S.A.',
      cuentaCorriente: '10000004671158',
      fechaDeposito: r.fechaDepositoReportada ? new Date(r.fechaDepositoReportada).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      montoDepositado: Number(r.montoDepositadoReportado || r.totalLiquidado || 0),
      observaciones: 'Conciliación bancaria verificada en Cta. Cte. Banco Unión 10000004671158.'
    };
    this.modalConciliarAbierto = true;
  }

  cerrarModalConciliar(): void {
    this.modalConciliarAbierto = false;
    this.reciboAConciliar = null;
  }

  confirmarConciliacion(): void {
    if (!this.reciboAConciliar) return;
    if (!this.tesoreriaForm.nroDeposito.trim()) {
      this.toast.advertencia('Ingrese el N° de depósito o transferencia Banco Unión.');
      return;
    }
    if (this.tesoreriaForm.montoDepositado <= 0) {
      this.toast.advertencia('El monto depositado debe ser mayor a 0.');
      return;
    }

    this.conciliando = true;
    const payload = {
      reciboAporteId: this.reciboAConciliar.id,
      nroDepositoTransferencia: this.tesoreriaForm.nroDeposito,
      banco: this.tesoreriaForm.banco,
      cuentaCorriente: this.tesoreriaForm.cuentaCorriente,
      fechaDeposito: this.tesoreriaForm.fechaDeposito,
      importeDepositadoBs: this.tesoreriaForm.montoDepositado,
      observaciones: this.tesoreriaForm.observaciones
    };

    this.cotizacionesService.emitirReciboOficial(payload).subscribe({
      next: (reciboActualizado) => {
        this.conciliando = false;
        this.modalConciliarAbierto = false;
        this.ultimoRocEmitido = reciboActualizado.reciboOficial || null;
        this.toast.exito(`¡Recibo Oficial emitido con éxito: ${this.ultimoRocEmitido?.nroReciboOficial || ''}!`);

        // Abrir de inmediato el visor en pantalla con el Recibo Oficial de Caja
        this.abrirVisorRecibo(reciboActualizado, 'caja');
        this.cargarRecibos();
      },
      error: (err) => {
        this.conciliando = false;
        this.toast.error(err.error?.message || 'Error al emitir Recibo Oficial');
      }
    });
  }

  nombreMes(num?: number): string {
    const m = this.meses.find(item => item.valor === num);
    return m ? m.nombre : `Mes ${num || ''}`;
  }
}

