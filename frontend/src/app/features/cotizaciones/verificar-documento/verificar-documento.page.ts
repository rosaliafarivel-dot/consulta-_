import { Component, DestroyRef, inject } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { switchMap, catchError, of, tap } from 'rxjs';
import { ThemeService } from '../../../core/services/theme.service';
import { environment } from '../../../../environments/environment';

interface DocumentoPublico {
  uuid: string;
  titulo: string;
  institucion: string;
  codigo: string;
  version: number;
  sha256: string;
  emitidoEn: string;
  estado: 'VIGENTE' | 'SUSTITUIDO' | 'ANULADO';
  expediente: { codigo: string };
}

@Component({
  standalone: false,
  selector: 'app-verificar-documento',
  templateUrl: './verificar-documento.page.html',
  styleUrls: ['./verificar-documento.page.scss']
})
export class VerificarDocumentoPage {
  readonly tema = inject(ThemeService);
  private readonly http = inject(HttpClient);
  private readonly ruta = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  documento: DocumentoPublico | null = null;
  cargando = true;
  error = '';
  integridad = '';
  comprobando = false;
  private consultaArchivo = 0;
  readonly estados = {
    VIGENTE: 'Registrado y vigente',
    SUSTITUIDO: 'Documento sustituido',
    ANULADO: 'Documento anulado'
  };

  constructor() {
    this.ruta.paramMap.pipe(
      tap(() => {
        this.consultaArchivo++;
        this.documento = null;
        this.integridad = '';
        this.comprobando = false;
        this.error = '';
        this.cargando = true;
      }),
      switchMap(params => this.http.get<{ data: DocumentoPublico }>(
        environment.apiUrl + '/verificar/documento/' + encodeURIComponent(params.get('uuid') ?? '')
      ).pipe(catchError((error: HttpErrorResponse) => {
        this.error = error.status === 404 ? 'Documento no encontrado.' : 'La verificación no está disponible en este momento.';
        return of(null);
      }))),
      takeUntilDestroyed(this.destroyRef)
    ).subscribe(respuesta => {
      this.documento = respuesta?.data ?? null;
      this.cargando = false;
    });
  }

  async comprobarArchivo(input: HTMLInputElement): Promise<void> {
    const archivo = input.files?.item(0);
    const documento = this.documento;
    input.value = '';
    if (!archivo || !documento) return;
    const turno = ++this.consultaArchivo;
    this.comprobando = false;
    if (archivo.size > 30 * 1024 * 1024) {
      this.integridad = 'El PDF supera el límite de 30 MB.';
      return;
    }
    this.comprobando = true;
    this.integridad = '';
    try {
      const bytes = await archivo.arrayBuffer();
      if (new TextDecoder().decode(bytes.slice(0, 5)) !== '%PDF-') throw new Error('Formato inválido');
      const digest = await crypto.subtle.digest('SHA-256', bytes);
      const hash = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, '0')).join('');
      if (turno === this.consultaArchivo) {
        this.integridad = hash === documento.sha256
          ? 'Integridad verificada. El archivo coincide exactamente con el PDF emitido.'
          : 'Integridad no verificada. El archivo difiere del PDF almacenado.';
      }
    } catch {
      if (turno === this.consultaArchivo) this.integridad = 'No fue posible comprobar la integridad de este archivo.';
    } finally {
      if (turno === this.consultaArchivo) this.comprobando = false;
    }
  }
}
