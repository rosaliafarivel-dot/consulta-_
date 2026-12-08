import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { Injectable } from '@angular/core';
import type { jsPDF } from 'jspdf';
import { RECURSOS_CARNET, VarianteLetra } from './carnet.config';
import { construirPdf, RecursosPdf } from './carnet-pdf';
import { DatosCarnet } from './carnet.util';

const aBase64 = (bytes: ArrayBuffer): string => {
  // Por tramos: `String.fromCharCode(...bytes)` de una sola vez revienta la pila con archivos de ~90 KB.
  const u8 = new Uint8Array(bytes);
  let binario = '';
  for (let i = 0; i < u8.length; i += 0x8000) binario += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(binario);
};

/** Carga los recursos del carnet (una sola vez) y arma el PDF. */
@Injectable({ providedIn: 'root' })
export class CarnetPdfService {
  private recursos?: Promise<RecursosPdf>;
  private motor?: Promise<typeof jsPDF>;

  constructor(private http: HttpClient) {}

  /** jsPDF pesa ~350 KB: se baja recién cuando se genera el primer carnet, no al abrir la aplicación. */
  private cargarMotor(): Promise<typeof jsPDF> {
    this.motor ??= import('jspdf').then(m => m.jsPDF);
    return this.motor;
  }

  private cargarRecursos(): Promise<RecursosPdf> {
    this.recursos ??= (async () => {
      const bajar = async (ruta: string): Promise<ArrayBuffer> => {
        const respuesta = await fetch(new URL(ruta, document.baseURI).href);
        if (!respuesta.ok) throw new Error(`No se pudo cargar ${ruta} (${respuesta.status})`);
        return respuesta.arrayBuffer();
      };
      const [frente, reverso, logo, firma] = await Promise.all([
        bajar(RECURSOS_CARNET.frente), bajar(RECURSOS_CARNET.reverso), bajar(RECURSOS_CARNET.logo),
        firstValueFrom(this.http.get(`${environment.apiUrl}/carnets/firma-afiliaciones`, { responseType: 'arraybuffer' })),
      ]);
      return {
        fondoFrente: `data:image/jpeg;base64,${aBase64(frente)}`,
        fondoReverso: `data:image/jpeg;base64,${aBase64(reverso)}`,
        logoCaja: `data:image/png;base64,${aBase64(logo)}`,
        firmaAfiliaciones: firma?.byteLength ? `data:image/png;base64,${aBase64(firma)}` : undefined,
      };
    })().catch(err => {
      this.recursos = undefined; // si falló la red, el próximo intento vuelve a probar
      throw err;
    });
    return this.recursos;
  }

  /** PDF con frente y reverso de cada carnet, en el orden recibido. */
  async generar(carnets: DatosCarnet[], variante: VarianteLetra, vistaPrevia = false): Promise<Blob> {
    const [JsPdf, recursos] = await Promise.all([this.cargarMotor(), this.cargarRecursos()]);
    return new Blob([construirPdf(JsPdf, recursos, carnets, variante, vistaPrevia)], { type: 'application/pdf' });
  }
}
