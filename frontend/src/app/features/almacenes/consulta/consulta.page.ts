import { Component, ElementRef, OnDestroy, ViewChild } from '@angular/core';
import { AlmacenService } from '../../../core/services/almacen.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AlmacenPdfService } from '../almacen-pdf.service';
import { ConsultaCodigo, LoteAlmacen } from '../../../core/models/almacen.model';

/** `BarcodeDetector` aún no está en los tipos de TypeScript; está en Chrome/Edge/Android. */
declare const BarcodeDetector: { new (opciones: { formats: string[] }): { detect(fuente: HTMLVideoElement): Promise<{ rawValue: string }[]> } } | undefined;

/**
 * Consulta de lote o medicamento por código (equivale a qr-scanner.php + qr-api.php del PHP).
 * Acepta tres entradas: lector de código de barras USB (escribe en el cuadro y pulsa Enter),
 * cámara (si el navegador soporta BarcodeDetector) o escritura manual.
 */
@Component({
  standalone: false,
  selector: 'app-consulta-codigo',
  templateUrl: './consulta.page.html',
  styleUrls: ['./consulta.page.scss']
})
export class ConsultaCodigoPage implements OnDestroy {
  @ViewChild('video') video?: ElementRef<HTMLVideoElement>;

  codigo = '';
  cargando = false;
  resultado: ConsultaCodigo | null = null;
  error = '';

  camaraActiva = false;
  readonly soportaCamara = typeof BarcodeDetector !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;
  private flujo: MediaStream | null = null;
  private temporizador: ReturnType<typeof setInterval> | null = null;

  constructor(
    private almacenService: AlmacenService,
    private toastService: ToastService,
    private pdf: AlmacenPdfService
  ) {}

  consultar(): void {
    const c = this.codigo.trim();
    if (!c) return;
    this.cargando = true;
    this.error = '';
    this.almacenService.buscarPorCodigo(c).subscribe({
      next: r => { this.resultado = r; this.cargando = false; },
      error: err => {
        this.resultado = null;
        this.cargando = false;
        this.error = err?.error?.error?.message ?? 'No se pudo consultar el código';
      }
    });
  }

  limpiar(): void { this.codigo = ''; this.resultado = null; this.error = ''; }

  async iniciarCamara(): Promise<void> {
    if (!this.soportaCamara || typeof BarcodeDetector === 'undefined') return;
    try {
      this.flujo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      this.camaraActiva = true;
      await new Promise(r => setTimeout(r)); // espera a que Angular pinte el <video>
      const v = this.video?.nativeElement;
      if (!v) { this.detenerCamara(); return; }
      v.srcObject = this.flujo;
      await v.play();
      const detector = new BarcodeDetector({ formats: ['qr_code', 'code_128', 'code_39', 'ean_13', 'ean_8'] });
      this.temporizador = setInterval(async () => {
        try {
          const hallados = await detector.detect(v);
          if (hallados.length) { this.codigo = hallados[0].rawValue; this.detenerCamara(); this.consultar(); }
        } catch { /* un cuadro sin código no es un error */ }
      }, 350);
    } catch {
      this.detenerCamara();
      this.toastService.error('No se pudo abrir la cámara. Revisa el permiso del navegador o escribe el código.');
    }
  }

  detenerCamara(): void {
    if (this.temporizador) { clearInterval(this.temporizador); this.temporizador = null; }
    this.flujo?.getTracks().forEach(t => t.stop());
    this.flujo = null;
    this.camaraActiva = false;
  }

  etiqueta(l: LoteAlmacen): void { this.pdf.etiquetasLotes([l]); }

  etiquetaEstado(l: LoteAlmacen): string {
    if (l.estado === 'vencido') return `Vencido hace ${Math.abs(l.dias_para_vencer)} d`;
    if (l.estado === 'por_vencer') return `Vence en ${l.dias_para_vencer} d`;
    return 'Vigente';
  }

  tonoEstado(l: LoteAlmacen): 'success' | 'warning' | 'danger' {
    return l.estado === 'vencido' ? 'danger' : l.estado === 'por_vencer' ? 'warning' : 'success';
  }

  ngOnDestroy(): void { this.detenerCamara(); }
}
