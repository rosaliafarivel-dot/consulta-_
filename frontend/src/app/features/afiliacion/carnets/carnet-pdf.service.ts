import { Injectable } from '@angular/core';
import type { jsPDF } from 'jspdf';
import { RECURSOS_CARNET, VarianteLetra } from './carnet.config';
import { construirPdf, FondoCarnet, RecursosPdf } from './carnet-pdf';
import { DatosCarnet } from './carnet.util';

interface PlantillasCarnet {
  frente: string;
  reverso: string;
}

const ANCHO_RASTER = 1712;
const ALTO_RASTER = 1080;

function aBase64(bytes: ArrayBuffer): string {
  const u8 = new Uint8Array(bytes);
  let binario = '';
  for (let i = 0; i < u8.length; i += 0x8000) binario += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(binario);
}

/** Carga las plantillas oficiales y genera el PDF horizontal de cada carnet. */
@Injectable({ providedIn: 'root' })
export class CarnetPdfService {
  private plantillas?: Promise<PlantillasCarnet>;
  private motor?: Promise<typeof jsPDF>;

  private cargarMotor(): Promise<typeof jsPDF> {
    this.motor ??= import('jspdf').then(m => m.jsPDF);
    return this.motor;
  }

  private cargarPlantillas(): Promise<PlantillasCarnet> {
    this.plantillas ??= (async () => {
      const bajar = async (ruta: string): Promise<string> => {
        const respuesta = await fetch(new URL(ruta, document.baseURI).href);
        if (!respuesta.ok) throw new Error(`No se pudo cargar ${ruta} (${respuesta.status})`);
        return respuesta.text();
      };
      const bajarFuente = async (ruta: string): Promise<ArrayBuffer> => {
        const respuesta = await fetch(new URL(ruta, document.baseURI).href);
        if (!respuesta.ok) throw new Error(`No se pudo cargar la fuente ${ruta} (${respuesta.status})`);
        return respuesta.arrayBuffer();
      };
      const [frente, reverso, regular, semibold, bold] = await Promise.all([
        bajar(RECURSOS_CARNET.frente), bajar(RECURSOS_CARNET.reverso),
        bajarFuente(RECURSOS_CARNET.fuenteRegular), bajarFuente(RECURSOS_CARNET.fuenteSemibold),
        bajarFuente(RECURSOS_CARNET.fuenteBold),
      ]);
      const fuentes = `<style>@font-face{font-family:IntegraInter;src:url(data:font/woff2;base64,${aBase64(regular)}) format('woff2');font-weight:400}
        @font-face{font-family:IntegraInter;src:url(data:font/woff2;base64,${aBase64(semibold)}) format('woff2');font-weight:600}
        @font-face{font-family:IntegraInter;src:url(data:font/woff2;base64,${aBase64(bold)}) format('woff2');font-weight:700}</style>`;
      const preparar = (svg: string) => svg
        .replace('<defs>', `<defs>${fuentes}`)
        .replace(/font-family="'(?:Montserrat|Source Sans 3)'"/g, 'font-family="IntegraInter, Arial, sans-serif"');
      return { frente: preparar(frente), reverso: preparar(reverso) };
    })().catch(err => {
      this.plantillas = undefined;
      throw err;
    });
    return this.plantillas;
  }

  private reemplazarCampo(svg: string, campo: string, valor: string, anchoMaximo: number, escala: number, tamMinimo = 12): string {
    const token = `{{${campo}}}`;
    const tokenSeguro = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const patron = new RegExp(`(<text\\b[^>]*>)${tokenSeguro}(</text>)`);
    return svg.replace(patron, (_coincidencia, apertura: string, cierre: string) => {
      const base = Number(apertura.match(/font-size="([\d.]+)"/)?.[1] || 18) * escala;
      const caracteres = Math.max(1, valor.length);
      const tam = Math.max(tamMinimo, Math.min(base, anchoMaximo / (caracteres * 0.62)));
      const etiqueta = apertura.replace(/font-size="[\d.]+"/, `font-size="${tam.toFixed(1)}"`);
      return `${etiqueta}${this.escaparXml(valor)}${cierre}`;
    });
  }

  private escaparXml(valor: string): string {
    return valor.replace(/[&<>"']/g, caracter => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;',
    }[caracter] ?? caracter));
  }

  private texto(valor: string | null | undefined, alternativo = 'SIN DATO'): string {
    return (valor?.trim() || alternativo).replace(/\s+/g, ' ').toLocaleUpperCase('es-BO');
  }

  private rellenar(svg: string, datos: DatosCarnet, lado: 'frente' | 'reverso', variante: VarianteLetra): string {
    const apellidosTitular = datos.tipo === 'asegurado' ? datos.apellidos : datos.titularApellidos;
    const nombresTitular = datos.tipo === 'asegurado' ? datos.nombres : datos.titularNombres;
    const titular = [apellidosTitular, nombresTitular].filter(Boolean).join(' ').trim()
      || (datos.tipo === 'asegurado' ? datos.nombreCompleto : (datos.titularNombre ?? datos.nombreCompleto));
    const numero = datos.numeroEmision || datos.matricula || datos.documento || 'SIN NÚMERO';
    const escala = variante === 'grande' ? 1.12 : 1;
    const campos = lado === 'frente'
      ? [
          ['TIPO_CARNET', datos.tipo === 'asegurado' ? 'ASEGURADO' : 'BENEFICIARIO', 220],
          ['REGIONAL', this.texto(datos.regional, 'SIN REGIONAL'), 250],
          ['DOCUMENTO', this.texto(datos.documento), 190],
          ['APELLIDOS', this.texto(datos.apellidos || datos.nombreCompleto), 520],
          ['NOMBRES', this.texto(datos.nombres, ''), 520],
          ['MATRICULA', this.texto(datos.matricula), 520],
          ['SANGRE', this.texto(datos.grupoSanguineo), 190],
          ['EMPRESA', this.texto(datos.empresa, 'SIN EMPRESA'), 520],
          ['PATRONAL', this.texto(datos.numeroPatronal), 240],
          ['CONTACTO', this.texto(datos.telefonoReferencia), 280],
          ['NUMERO', this.texto(`N.º ${numero}`), 150],
        ] as const
      : [
          ['REGIONAL', this.texto(datos.regional, 'SIN REGIONAL'), 320],
          ['NOMBRE_TITULAR', this.texto(titular), 500],
          ['MATRICULA_TITULAR', this.texto(datos.tipo === 'asegurado' ? datos.matricula : datos.titularMatricula), 260],
        ] as const;

    return campos.reduce((salida, [campo, valor, ancho]) => this.reemplazarCampo(salida, campo, valor, ancho, escala), svg);
  }

  private async rasterizar(svg: string, datos: DatosCarnet, lado: 'frente' | 'reverso', variante: VarianteLetra): Promise<string> {
    const blob = new Blob([this.rellenar(svg, datos, lado, variante)], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const imagen = await new Promise<HTMLImageElement>((resolve, reject) => {
        const elemento = new Image();
        elemento.onload = () => resolve(elemento);
        elemento.onerror = () => reject(new Error(`No se pudo renderizar el ${lado} del carnet`));
        elemento.src = url;
      });
      const canvas = document.createElement('canvas');
      canvas.width = ANCHO_RASTER;
      canvas.height = ALTO_RASTER;
      const contexto = canvas.getContext('2d');
      if (!contexto) throw new Error('No se pudo preparar la impresión del carnet');
      contexto.fillStyle = '#FFFFFF';
      contexto.fillRect(0, 0, canvas.width, canvas.height);
      contexto.drawImage(imagen, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.96);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** PDF con el frente y el reverso de cada carnet, en el orden recibido. */
  async generar(carnets: DatosCarnet[], variante: VarianteLetra, vistaPrevia = false): Promise<Blob> {
    if (!carnets.length) throw new Error('No hay carnets para imprimir');
    const [JsPdf, plantillas] = await Promise.all([this.cargarMotor(), this.cargarPlantillas()]);
    const fondosPorCarnet: FondoCarnet[] = [];
    for (const datos of carnets) {
      const frente = await this.rasterizar(plantillas.frente, datos, 'frente', variante);
      const reverso = await this.rasterizar(plantillas.reverso, datos, 'reverso', variante);
      fondosPorCarnet.push({ frente, reverso });
    }
    const recursos: RecursosPdf = {
      fondoFrente: fondosPorCarnet[0].frente,
      fondoReverso: fondosPorCarnet[0].reverso,
      fondosPorCarnet,
    };
    return new Blob([construirPdf(JsPdf, recursos, carnets, variante, vistaPrevia)], { type: 'application/pdf' });
  }
}
