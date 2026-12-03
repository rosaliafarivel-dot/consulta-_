import { CommonModule } from '@angular/common';
import { Component, ElementRef, EventEmitter, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { IonicModule } from '@ionic/angular';
import { FOTO_SUBIDA } from './carnet.config';
import { dibujarEncuadre, EncuadreFoto, ENCUADRE_INICIAL, lienzoAJpeg, validarArchivoFoto } from './foto.util';

@Component({
  selector: 'app-editor-foto-carnet',
  imports: [CommonModule, IonicModule],
  templateUrl: './editor-foto-carnet.component.html',
  styleUrls: ['./editor-foto-carnet.component.scss']
})
export class EditorFotoCarnetComponent implements OnInit, OnDestroy {
  @Input() guardando = false;
  @Output() vistaPrevia = new EventEmitter<HTMLCanvasElement | null>();
  @Output() confirmar = new EventEmitter<Blob>();
  @Output() cancelar = new EventEmitter<void>();

  @ViewChild('video', { static: true }) private video!: ElementRef<HTMLVideoElement>;
  @ViewChild('lienzo', { static: true }) private lienzo!: ElementRef<HTMLCanvasElement>;

  readonly formato = FOTO_SUBIDA;
  encuadre: EncuadreFoto = { ...ENCUADRE_INICIAL };
  imagen: HTMLCanvasElement | ImageBitmap | null = null;
  estadoCamara: 'abriendo' | 'lista' | 'cerrada' = 'cerrada';
  errorCamara = '';
  errorImagen = '';
  procesando = false;

  private flujo: MediaStream | null = null;
  private solicitud = 0;

  ngOnInit(): void {
    void this.iniciarCamara();
  }

  ngOnDestroy(): void {
    this.solicitud += 1;
    this.detenerCamara();
    this.liberarImagen();
  }

  async iniciarCamara(): Promise<void> {
    const solicitud = ++this.solicitud;
    this.detenerCamara();
    this.liberarImagen();
    this.vistaPrevia.emit(null);
    this.errorCamara = '';
    this.errorImagen = '';
    if (!navigator.mediaDevices?.getUserMedia) {
      this.errorCamara = 'El navegador no puede abrir la cámara en esta conexión. Puedes usar la cámara del dispositivo o elegir un archivo.';
      return;
    }

    this.estadoCamara = 'abriendo';
    try {
      const flujo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 } },
        audio: false
      });
      if (solicitud !== this.solicitud) {
        flujo.getTracks().forEach(track => track.stop());
        return;
      }
      this.flujo = flujo;
      const video = this.video.nativeElement;
      video.muted = true;
      video.srcObject = flujo;
      await video.play();
      this.camaraLista();
    } catch (error) {
      if (solicitud !== this.solicitud) return;
      this.detenerCamara();
      this.errorCamara = (error as DOMException)?.name === 'NotAllowedError'
        ? 'Permite el acceso a la cámara para tomar la foto o elige un archivo.'
        : 'No se pudo abrir la cámara. Puedes reintentar o elegir un archivo.';
    }
  }

  camaraLista(): void {
    if (this.flujo && this.video.nativeElement.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      this.estadoCamara = 'lista';
    }
  }

  capturar(): void {
    const video = this.video.nativeElement;
    if (this.estadoCamara !== 'lista' || !video.videoWidth || !video.videoHeight) return;

    const captura = document.createElement('canvas');
    captura.width = video.videoWidth;
    captura.height = video.videoHeight;
    const contexto = captura.getContext('2d');
    if (!contexto) {
      this.errorImagen = 'No se pudo capturar la foto.';
      return;
    }
    contexto.drawImage(video, 0, 0);
    this.solicitud += 1;
    this.detenerCamara();
    this.errorImagen = '';
    this.imagen = captura;
    this.centrar();
  }

  async elegirArchivo(evento: Event): Promise<void> {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';
    if (!archivo) return;

    const problema = validarArchivoFoto(archivo);
    if (problema) {
      this.errorImagen = problema;
      return;
    }
    const solicitud = ++this.solicitud;
    this.detenerCamara();
    this.errorImagen = '';
    this.errorCamara = '';
    this.procesando = true;
    try {
      const imagen = await createImageBitmap(archivo, { imageOrientation: 'from-image' });
      if (solicitud !== this.solicitud) {
        imagen.close();
        return;
      }
      this.liberarImagen();
      this.imagen = imagen;
      this.centrar();
    } catch {
      if (solicitud === this.solicitud) this.errorImagen = 'No se pudo leer la imagen. Elige otro archivo.';
    } finally {
      if (solicitud === this.solicitud) this.procesando = false;
    }
  }

  ajustar(campo: keyof EncuadreFoto, evento: Event): void {
    this.encuadre[campo] = (evento.target as HTMLInputElement).valueAsNumber;
    this.actualizarEncuadre();
  }

  centrar(): void {
    this.encuadre = { ...ENCUADRE_INICIAL };
    this.actualizarEncuadre();
  }

  async guardar(): Promise<void> {
    if (!this.imagen || this.procesando || this.guardando) return;
    const solicitud = this.solicitud;
    this.procesando = true;
    this.errorImagen = '';
    try {
      const foto = await lienzoAJpeg(this.lienzo.nativeElement, this.formato.calidad);
      if (solicitud === this.solicitud) this.confirmar.emit(foto);
    } catch {
      if (solicitud === this.solicitud) this.errorImagen = 'No se pudo preparar la foto.';
    } finally {
      if (solicitud === this.solicitud) this.procesando = false;
    }
  }

  private actualizarEncuadre(): void {
    if (!this.imagen) return;
    const lienzo = this.lienzo.nativeElement;
    dibujarEncuadre(lienzo, this.imagen, this.encuadre);
    this.vistaPrevia.emit(lienzo);
  }

  private detenerCamara(): void {
    this.flujo?.getTracks().forEach(track => track.stop());
    this.flujo = null;
    this.video.nativeElement.srcObject = null;
    this.estadoCamara = 'cerrada';
  }

  private liberarImagen(): void {
    if (this.imagen && 'close' in this.imagen) this.imagen.close();
    this.imagen = null;
  }
}
