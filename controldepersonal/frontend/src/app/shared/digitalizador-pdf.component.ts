import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { jsPDF } from 'jspdf';

interface PaginaDigitalizada {
  id: number;
  originalDataUrl: string;
  previewDataUrl: string;
  width: number;
  height: number;
}

@Component({
  selector: 'app-digitalizador-pdf',
  standalone: true,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="mb-3">
      <label class="form-label small fw-semibold mb-1">Método de carga <span class="text-danger">*</span></label>
      <div class="btn-group btn-group-sm w-100">
        <button type="button" class="btn" [ngClass]="metodo() === 'pdf' ? 'btn-primary' : 'btn-outline-secondary'" (click)="cambiarMetodo('pdf')">
          <i class="bi bi-file-earmark-pdf me-1"></i> Subir archivo PDF
        </button>
        <button type="button" class="btn" [ngClass]="metodo() === 'scan' ? 'btn-primary' : 'btn-outline-secondary'" (click)="cambiarMetodo('scan')">
          <i class="bi bi-camera me-1"></i> Cámara / Digitalizar → PDF
        </button>
      </div>
    </div>

    @if (metodo() === 'pdf') {
      <div class="mb-3">
        <label class="form-label small fw-semibold mb-1">Archivo Digital (Solo PDF) <span class="text-danger">*</span></label>
        <input type="file" accept=".pdf,application/pdf" class="form-control form-control-sm" (change)="onPdfSeleccionado($event)" />
        <div class="form-text" style="font-size: 0.7rem;">Formato permitido: PDF (máx. 10 MB).</div>
      </div>
    } @else {
      <div class="border rounded p-2 mb-3 bg-light-subtle">
        <div class="d-flex flex-wrap gap-2 mb-2">
          <button type="button" class="btn btn-sm btn-primary fw-semibold" (click)="camaraActiva() ? cerrarCamara() : abrirCamara()">
            <i class="bi" [class.bi-camera-video-fill]="!camaraActiva()" [class.bi-camera-video-off]="camaraActiva()"></i>
            {{ camaraActiva() ? 'Cerrar Cámara' : 'Abrir Cámara' }}
          </button>

          <label class="btn btn-sm btn-outline-primary fw-semibold mb-0" style="cursor: pointer;">
            <i class="bi bi-images me-1"></i> Subir Imágenes (JPG/PNG)
            <input type="file" accept="image/jpeg,image/png,image/webp" multiple class="d-none" (change)="onImagenesSeleccionadas($event)" />
          </label>
        </div>

        <div class="form-check form-switch mb-2">
          <input class="form-check-input" type="checkbox" id="chkModoEscaner" [ngModel]="modoEscaner()" (ngModelChange)="toggleModoEscaner($event)" />
          <label class="form-check-label small fw-semibold" for="chkModoEscaner">
            Modo Escáner (B/N nítido)
          </label>
        </div>

        <div class="text-muted mb-2" style="font-size: 0.72rem;">
          Capture páginas con la cámara o seleccione imágenes JPG/PNG. Se unirán automáticamente en un único PDF.
        </div>

        @if (errorCamara()) {
          <div class="alert alert-warning py-1 px-2 small mb-2">
            <i class="bi bi-exclamation-triangle me-1"></i> {{ errorCamara() }}
          </div>
        }

        @if (camaraActiva()) {
          <div class="border rounded bg-dark p-2 text-center mb-2">
            <video #videoPreview autoplay playsinline muted class="w-100 rounded" style="max-height: 240px; object-fit: contain; background: #000;"></video>
            <div class="mt-2 d-flex justify-content-center gap-2">
              <button type="button" class="btn btn-sm btn-success fw-semibold px-3" (click)="capturarFoto()">
                <i class="bi bi-camera-fill me-1"></i> Capturar Página
              </button>
              <button type="button" class="btn btn-sm btn-outline-light" (click)="cerrarCamara()">Listo</button>
            </div>
          </div>
        }

        @if (paginas().length > 0) {
          <div class="small fw-semibold mb-1 text-primary">
            <i class="bi bi-file-earmark-pdf-fill text-danger me-1"></i>
            Páginas capturadas para el PDF ({{ paginas().length }})
          </div>
          <div class="d-flex flex-wrap gap-2">
            @for (pag of paginas(); track pag.id; let idx = $index) {
              <div class="position-relative border rounded bg-white p-1 shadow-sm" style="width: 82px;">
                <img [src]="pag.previewDataUrl" alt="Página {{ idx + 1 }}" class="w-100 rounded" style="height: 96px; object-fit: cover;" />
                <div class="text-center text-muted fw-semibold" style="font-size: 0.65rem;">Pág. {{ idx + 1 }}</div>
                <button type="button" class="btn btn-danger btn-sm position-absolute top-0 end-0 p-0 d-flex align-items-center justify-content-center"
                        style="width: 20px; height: 20px; font-size: 0.7rem; transform: translate(30%, -30%); border-radius: 50%;"
                        title="Quitar página" (click)="quitarPagina(pag.id)">
                  ×
                </button>
              </div>
            }
          </div>
        }
      </div>
    }
  `,
})
export class DigitalizadorPdfComponent implements OnDestroy {
  @ViewChild('videoPreview') videoRef?: ElementRef<HTMLVideoElement>;
  @Input() nombreBase = 'documento_digitalizado';
  @Output() archivoListo = new EventEmitter<File | null>();

  metodo = signal<'pdf' | 'scan'>('pdf');
  modoEscaner = signal(true);
  camaraActiva = signal(false);
  errorCamara = signal('');
  paginas = signal<PaginaDigitalizada[]>([]);

  private pdfDirecto: File | null = null;
  private stream: MediaStream | null = null;
  private seq = 1;

  ngOnDestroy(): void {
    this.cerrarCamara();
  }

  cambiarMetodo(m: 'pdf' | 'scan'): void {
    this.metodo.set(m);
    if (m === 'pdf') {
      this.cerrarCamara();
      this.archivoListo.emit(this.pdfDirecto);
    } else {
      this.archivoListo.emit(null);
    }
  }

  onPdfSeleccionado(ev: Event): void {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0] || null;
    this.pdfDirecto = f;
    this.archivoListo.emit(f);
  }

  async abrirCamara(): Promise<void> {
    this.errorCamara.set('');
    if (!navigator.mediaDevices?.getUserMedia) {
      this.errorCamara.set('Este navegador no permite acceso a la cámara. Use "Subir Imágenes (JPG/PNG)".');
      return;
    }
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } },
        audio: false,
      });
      this.camaraActiva.set(true);
      setTimeout(() => {
        if (this.videoRef?.nativeElement && this.stream) {
          this.videoRef.nativeElement.srcObject = this.stream;
        }
      }, 40);
    } catch {
      this.errorCamara.set('No se pudo acceder a la cámara (verifique permisos o conecte una cámara).');
      this.camaraActiva.set(false);
    }
  }

  cerrarCamara(): void {
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    this.camaraActiva.set(false);
  }

  async capturarFoto(): Promise<void> {
    const video = this.videoRef?.nativeElement;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const originalDataUrl = canvas.toDataURL('image/jpeg', 0.92);
    await this.agregarPaginaDesdeDataUrl(originalDataUrl, canvas.width, canvas.height);
  }

  async onImagenesSeleccionadas(ev: Event): Promise<void> {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files || []);
    for (const f of files) {
      const dataUrl = await this.leerFileComoDataUrl(f);
      const dims = await this.obtenerDimensiones(dataUrl);
      await this.agregarPaginaDesdeDataUrl(dataUrl, dims.width, dims.height);
    }
    input.value = '';
  }

  async toggleModoEscaner(activo: boolean): Promise<void> {
    this.modoEscaner.set(activo);
    const actual = this.paginas();
    const actualizadas: PaginaDigitalizada[] = [];
    for (const p of actual) {
      const previewDataUrl = activo ? await this.aplicarFiltroEscaner(p.originalDataUrl) : p.originalDataUrl;
      actualizadas.push({ ...p, previewDataUrl });
    }
    this.paginas.set(actualizadas);
  }

  quitarPagina(id: number): void {
    this.paginas.update((list) => list.filter((p) => p.id !== id));
  }

  /**
   * Devuelve el archivo listo para subir: el PDF directo si eligió "Subir archivo PDF",
   * o genera un PDF multipágina con jsPDF si eligió "Cámara / Digitalizar → PDF".
   */
  async obtenerArchivoFinal(): Promise<File | null> {
    if (this.metodo() === 'pdf') {
      return this.pdfDirecto;
    }
    const pags = this.paginas();
    if (!pags.length) return null;

    const first = pags[0];
    const orientacion: 'p' | 'l' = first.width > first.height ? 'l' : 'p';
    const doc = new jsPDF({ orientation: orientacion, unit: 'mm', format: 'a4', compress: true });

    pags.forEach((p, idx) => {
      const ori: 'p' | 'l' = p.width > p.height ? 'l' : 'p';
      if (idx > 0) doc.addPage('a4', ori);
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 6;
      const maxW = pageW - margin * 2;
      const maxH = pageH - margin * 2;
      const ratio = Math.min(maxW / p.width, maxH / p.height);
      const imgW = p.width * ratio;
      const imgH = p.height * ratio;
      const x = (pageW - imgW) / 2;
      const y = (pageH - imgH) / 2;
      doc.addImage(p.previewDataUrl, 'JPEG', x, y, imgW, imgH, undefined, 'FAST');
    });

    const blob = doc.output('blob');
    const cleanName = (this.nombreBase || 'documento').replace(/[^a-zA-Z0-9_-]/g, '_');
    return new File([blob], `${cleanName}_${Date.now()}.pdf`, { type: 'application/pdf' });
  }

  reset(): void {
    this.cerrarCamara();
    this.pdfDirecto = null;
    this.paginas.set([]);
    this.errorCamara.set('');
    this.metodo.set('pdf');
  }

  private async agregarPaginaDesdeDataUrl(originalDataUrl: string, width: number, height: number): Promise<void> {
    const previewDataUrl = this.modoEscaner() ? await this.aplicarFiltroEscaner(originalDataUrl) : originalDataUrl;
    this.paginas.update((list) => [
      ...list,
      { id: this.seq++, originalDataUrl, previewDataUrl, width, height },
    ]);
  }

  private leerFileComoDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private obtenerDimensiones(dataUrl: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth || 1200, height: img.naturalHeight || 1600 });
      img.src = dataUrl;
    });
  }

  private aplicarFiltroEscaner(dataUrl: string): Promise<string> {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1650;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(dataUrl);
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;
        // Escala de grises con realce de contraste para documento nítido
        const contrast = 1.45;
        const factor = (259 * (contrast * 100 + 255)) / (255 * (259 - contrast * 100));
        for (let i = 0; i < d.length; i += 4) {
          const gray = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          let v = factor * (gray - 128) + 128;
          if (v > 215) v = 255;
          else if (v < 35) v = 0;
          else v = Math.max(0, Math.min(255, v));
          d[i] = d[i + 1] = d[i + 2] = v;
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/jpeg', 0.85));
      };
      img.src = dataUrl;
    });
  }
}
