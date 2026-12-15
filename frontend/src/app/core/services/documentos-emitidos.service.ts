import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface DocumentoRegistrado {
  uuid: string;
  codigo: string;
  titulo: string;
  version: number;
  emitidoEn: string;
  estado: 'VIGENTE' | 'SUSTITUIDO' | 'ANULADO';
  emisor: string;
  usuario?: { nombre: string; apellido: string } | null;
  expediente: { codigo: string };
}

@Injectable({ providedIn: 'root' })
export class DocumentosEmitidosService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl;

  portal(codigo: string, tipo: string): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/documentos/${encodeURIComponent(tipo)}`,
      {}, { observe: 'response', responseType: 'blob' });
  }

  portalConvenioOrdenCuota(convenioId: number, cuotaId: number, fechaPago: string): Observable<HttpResponse<Blob>> {
    return this.http.post(
      `${this.base}/portal-empleador/convenios/${convenioId}/cuotas/${cuotaId}/documentos/orden-deposito`,
      { fechaPago },
      { observe: 'response', responseType: 'blob' }
    );
  }

  ventanilla(id: string, tipo: string, operacionId?: string): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.base}/cotizaciones/gestion-planillas/${encodeURIComponent(id)}/documentos-portal/${encodeURIComponent(tipo)}`,
      {}, { params: operacionId ? { operacionId } : {}, observe: 'response', responseType: 'blob' });
  }

  cotizaciones(ruta: string, datos: object = {}): Observable<HttpResponse<Blob>> {
    return this.http.post(`${this.base}/cotizaciones/${ruta}`, datos, { observe: 'response', responseType: 'blob' });
  }

  documentosTramite(codigo: string): Observable<{ data: DocumentoRegistrado[] }> {
    return this.http.get<{ data: DocumentoRegistrado[] }>(
      `${this.base}/portal-empleador/tramites/${encodeURIComponent(codigo)}/documentos-emitidos`);
  }

  relacionados(uuid: string): Observable<{ data: DocumentoRegistrado[] }> {
    return this.http.get<{ data: DocumentoRegistrado[] }>(
      `${this.base}/cotizaciones/trazabilidad-documental/${encodeURIComponent(uuid)}/relacionados`);
  }

  copia(uuid: string, portal = false): Observable<HttpResponse<Blob>> {
    const alcance = portal ? 'portal-empleador' : 'cotizaciones';
    return this.http.get(`${this.base}/${alcance}/trazabilidad-documental/${encodeURIComponent(uuid)}/archivo`,
      { observe: 'response', responseType: 'blob' });
  }

  archivo(respuesta: HttpResponse<Blob>, respaldo: string): { blob: Blob; nombre: string; uuid: string } {
    const uuid = respuesta.headers.get('X-Documento-UUID');
    if (!respuesta.body || !uuid) {
      throw new Error('El servidor no devolvió un PDF inscrito en el registro documental.');
    }
    const codificado = /filename\*=UTF-8''([^;]+)/i.exec(respuesta.headers.get('Content-Disposition') || '')?.[1];
    return { blob: respuesta.body, nombre: codificado ? decodeURIComponent(codificado) : respaldo, uuid };
  }

  descargar(blob: Blob, nombre: string): void {
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  imprimir(blob: Blob, error: () => void): void {
    const url = URL.createObjectURL(blob);
    const marco = document.createElement('iframe');
    marco.title = 'Documento PDF para impresión';
    marco.style.cssText = 'position:fixed;width:0;height:0;border:0;right:0;bottom:0';
    const limpiar = () => { marco.remove(); URL.revokeObjectURL(url); };
    marco.onerror = () => { limpiar(); error(); };
    marco.onload = () => {
      setTimeout(() => {
        try { marco.contentWindow?.focus(); marco.contentWindow?.print(); }
        catch { error(); }
        setTimeout(limpiar, 60000);
      }, 150);
    };
    marco.src = url;
    document.body.appendChild(marco);
  }
}
