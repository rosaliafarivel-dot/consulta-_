import { Injectable } from '@angular/core';
import type { jsPDF } from 'jspdf';
import {
  CONTACTO_INSTITUCIONAL, FIRMA_AFILIACIONES, JEFE_MEDICO_POR_DEFECTO,
  QR_CORRECCION, RECURSOS_CARNET, VarianteLetra,
} from './carnet.config';
import { construirPdf, FondoCarnet, RecursosPdf } from './carnet-pdf';
import { DatosCarnet, matrizQr, tramosQr } from './carnet.util';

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
      const [frente, reverso, fondoFrente, fondoReverso, regular, semibold, bold] = await Promise.all([
        bajar(RECURSOS_CARNET.frente), bajar(RECURSOS_CARNET.reverso),
        bajarFuente(RECURSOS_CARNET.fondoFrente), bajarFuente(RECURSOS_CARNET.fondoReverso),
        bajarFuente(RECURSOS_CARNET.fuenteRegular), bajarFuente(RECURSOS_CARNET.fuenteSemibold),
        bajarFuente(RECURSOS_CARNET.fuenteBold),
      ]);
      const fuentes = `<style>@font-face{font-family:IntegraSaira;src:url(data:font/ttf;base64,${aBase64(regular)}) format('truetype');font-weight:400}
        @font-face{font-family:IntegraSaira;src:url(data:font/ttf;base64,${aBase64(semibold)}) format('truetype');font-weight:600}
        @font-face{font-family:IntegraSaira;src:url(data:font/ttf;base64,${aBase64(bold)}) format('truetype');font-weight:700}</style>`;
      const preparar = (svg: string, fondo: ArrayBuffer) => svg
        .replace('<defs>', `<defs>${fuentes}`)
        .replace('<!-- FONDO_CARNET -->', `<image x="0" y="0" width="856" height="540" preserveAspectRatio="none" href="data:image/jpeg;base64,${aBase64(fondo)}"/>`);
      return { frente: preparar(frente, fondoFrente), reverso: preparar(reverso, fondoReverso) };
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
    const titular = datos.tipo === 'asegurado' ? datos.nombreCompleto : (datos.titularNombre ?? datos.nombreCompleto);
    const numero = datos.numeroEmision || datos.matricula || datos.documento || 'SIN NÚMERO';
    const jefeConfigurado = datos.firmaRegional?.jefeMedico?.trim() ?? '';
    const jefeMedico = !jefeConfigurado || /boris\s+h\.?\s+delgado\s+bernal/i.test(jefeConfigurado)
      ? JEFE_MEDICO_POR_DEFECTO : jefeConfigurado;
    const escala = variante === 'grande' ? 1.12 : 1;
    const campos = lado === 'frente'
      ? [
          ['TIPO_CARNET', this.texto(datos.rotulo), 220],
          ['NOMBRE_COMPLETO', this.texto(datos.nombreCompleto), 560],
          ['MATRICULA', this.texto(datos.matricula), 520],
          ['DOCUMENTO', this.texto(datos.documento), 240],
          ['REGIONAL', this.texto(datos.regional, 'SIN REGIONAL'), 290],
          ['EMPRESA', this.texto(datos.empresa, 'SIN EMPRESA'), 570],
          ['PATRONAL', this.texto(datos.numeroPatronal), 240],
          ['SANGRE', this.texto(datos.grupoSanguineo), 190],
          ['CONTACTO', this.texto(datos.telefonoReferencia), 280],
          ['DIRECCION', this.texto(datos.direccion), 550],
          ['CORREO', this.texto(datos.correo), 450],
          ['EMITIDO', this.texto(datos.emitido), 200],
          ['VALIDO', this.texto(datos.valido), 200],
          ['FECHA_BAJA', this.texto(datos.fechaBaja), 190],
          ['FECHA_CESANTIA', this.texto(datos.fechaCesantia), 210],
          ['NUMERO', this.texto(`N°: ${numero}`), 150],
        ] as const
      : [
          ['NOMBRE_TITULAR', this.texto(titular), 500],
          ['MATRICULA_TITULAR', this.texto(datos.tipo === 'asegurado' ? datos.matricula : datos.titularMatricula), 260],
          ['NUMERO', this.texto(`N°: ${numero}`), 150],
          ['ENCARGADO_AFILIACIONES', this.texto(`Lic. ${FIRMA_AFILIACIONES.nombre}`), 300],
          ['JEFE_MEDICO', this.texto(jefeMedico), 300],
          ['DOCUMENTO_ENCARGADO', this.texto(FIRMA_AFILIACIONES.documento), 180],
          ['TELEFONO_FIJO', this.texto(CONTACTO_INSTITUCIONAL.telefonoFijo), 180],
        ] as const;

    let rellenado = campos.reduce((salida, [campo, valor, ancho]) => this.reemplazarCampo(salida, campo, valor, ancho, escala), svg);
    if (lado === 'reverso') {
      return rellenado.replace('<!-- QR_CARNET -->', this.marcarQr(datos));
    }
    if (!datos.fechaBaja && !datos.fechaCesantia) {
      rellenado = rellenado
        .replace(/<g id="FECHAS_BAJA_CESANTIA">[\s\S]*?<\/g>/, '')
        .replace('<g id="CONTACTO_DIRECCION">', '<g id="CONTACTO_DIRECCION" transform="translate(0 -12)">');
    }
    return rellenado;
  }

  private marcarQr(datos: DatosCarnet): string {
    if (!datos.qrTexto) return '';
    const matriz = matrizQr(datos.qrTexto, QR_CORRECCION);
    const x = 34;
    const y = 60;
    const tamano = 184;
    const modulo = tamano / matriz.length;
    const segmentos = tramosQr(matriz).map(tramo => {
      const px = x + tramo.col * modulo;
      const py = y + tramo.fila * modulo;
      const ancho = tramo.largo * modulo;
      return `M${px.toFixed(2)} ${py.toFixed(2)}h${ancho.toFixed(2)}v${modulo.toFixed(2)}H${px.toFixed(2)}z`;
    }).join('');
    return `<rect x="26" y="53" width="200" height="198" fill="#fff"/><path d="${segmentos}" fill="#111827"/>`;
  }

  private async rasterizar(svg: string, datos: DatosCarnet, lado: 'frente' | 'reverso', variante: VarianteLetra): Promise<string> {
    const contenido = this.rellenar(svg, datos, lado, variante);
    const firma = datos.firmaRegional?.firmaDataUrl?.trim() ?? '';
    const firmaSegura = /^data:image\/(?:png|jpe?g|webp);base64,[a-z\d+/=]+$/i.test(firma) ? firma : '';
    const jefeGuardado = datos.firmaRegional?.jefeMedico?.trim() ?? '';
    const usaFirmaClasica = !jefeGuardado
      || /boris\s+h\.?\s+delgado\s+bernal|endhir\s+manuel\s+valle\s+larrea/i.test(jefeGuardado);
    const imagenFirma = !usaFirmaClasica
      ? `<rect x="556" y="103" width="224" height="82" fill="#fff"/>${firmaSegura ? `<image x="562" y="106" width="210" height="72" preserveAspectRatio="xMidYMid meet" href="${firmaSegura}"/>` : ''}`
      : '';
    const conFirma = lado === 'reverso' ? contenido.replace('<!-- FIRMA_JEFE_MEDICO -->', imagenFirma) : contenido;
    const blob = new Blob([conFirma], { type: 'image/svg+xml;charset=utf-8' });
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
