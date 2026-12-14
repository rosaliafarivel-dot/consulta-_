import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';

export interface ItemRecetaPdf {
  nombre: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  via: string;
  cantidadTotal?: string | null;
  indicaciones?: string | null;
}

export interface DatosRecetaPdf {
  codigo: string;
  paciente: string;
  ci?: string;
  matricula?: string | null;
  especialidad?: string;
  medico: string;
  fecha: string;
  diagnostico?: string;
  alergias?: string[];
  items: ItemRecetaPdf[];
}

/**
 * Genera o previsualiza el PDF de una receta médica con diseño institucional CSCyRA.
 */
@Injectable({ providedIn: 'root' })
export class PdfPrescripcionService {

  private construirDocumento(datos: DatosRecetaPdf): jsPDF {
    const doc = new jsPDF();
    const margenX = 15;
    let y = 18;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(180, 83, 9);
    doc.text('CAJA DE SALUD DE CAMINOS Y R.A.', margenX, y);

    doc.setFontSize(10);
    doc.setTextColor(90, 90, 90);
    doc.setFont('helvetica', 'normal');
    doc.text('INTEGRA — Receta Médica de Consulta Externa', margenX, y + 6);

    y += 14;
    doc.setDrawColor(210, 160, 100);
    doc.line(margenX, y, 195, y);

    y += 9;
    doc.setFontSize(13);
    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold');
    doc.text('RECETA MÉDICA', margenX, y);
    doc.setFontSize(10);
    doc.text(`N° ${datos.codigo}`, 195, y, { align: 'right' });

    y += 8;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.text(`Asegurado: ${datos.paciente}`, margenX, y);
    y += 5.5;
    const lineaIdentidad = [
      datos.ci ? `CI: ${datos.ci}` : null,
      datos.matricula ? `Matrícula: ${datos.matricula}` : null,
      datos.especialidad ? `Especialidad: ${datos.especialidad}` : null,
    ].filter(Boolean).join('   ·   ');
    if (lineaIdentidad) {
      doc.text(lineaIdentidad, margenX, y);
      y += 5.5;
    }
    doc.text(`Médico prescriptor: ${datos.medico}`, margenX, y);
    doc.text(`Fecha: ${datos.fecha}`, 195, y, { align: 'right' });
    if (datos.diagnostico) {
      y += 5.5;
      const diagLines = doc.splitTextToSize(`Diagnóstico CIE-10: ${datos.diagnostico}`, 180);
      doc.text(diagLines, margenX, y);
      y += (diagLines.length - 1) * 5;
    }

    if (datos.alergias && datos.alergias.length > 0) {
      y += 7;
      doc.setTextColor(185, 28, 28);
      doc.setFont('helvetica', 'bold');
      const alergiaLines = doc.splitTextToSize(`ALERTA ALERGIAS: ${datos.alergias.join(' | ')}`, 180);
      doc.text(alergiaLines, margenX, y);
      y += (alergiaLines.length - 1) * 5;
      doc.setTextColor(20, 20, 20);
      doc.setFont('helvetica', 'normal');
    }

    y += 9;
    doc.setDrawColor(220, 220, 220);
    doc.line(margenX, y, 195, y);
    y += 7;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('Rp/ Medicamentos prescritos', margenX, y);
    y += 7;

    doc.setFontSize(10);
    datos.items.forEach((item, i) => {
      if (y > 260) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'bold');
      const encabezado = item.cantidadTotal
        ? `${i + 1}. ${item.nombre}  —  Cantidad total: ${item.cantidadTotal}`
        : `${i + 1}. ${item.nombre}`;
      const encLines = doc.splitTextToSize(encabezado, 180);
      doc.text(encLines, margenX, y);
      y += encLines.length * 5;

      doc.setFont('helvetica', 'normal');
      const detalle = `Dosis: ${item.dosis}  |  Vía: ${item.via || 'Oral'}  |  Frecuencia: ${item.frecuencia}  |  Duración: ${item.duracion}`;
      const detLines = doc.splitTextToSize(detalle, 175);
      doc.text(detLines, margenX + 4, y);
      y += detLines.length * 4.8;

      if (item.indicaciones) {
        doc.setTextColor(70, 70, 70);
        const indLines = doc.splitTextToSize(`Indicaciones: ${item.indicaciones}`, 175);
        doc.text(indLines, margenX + 4, y);
        y += indLines.length * 4.8;
        doc.setTextColor(20, 20, 20);
      }
      y += 4;
    });

    const firmaY = Math.min(272, Math.max(y + 16, 235));
    if (firmaY > 275) {
      doc.addPage();
    }
    doc.setDrawColor(160, 160, 160);
    doc.line(125, firmaY, 190, firmaY);
    doc.setFontSize(9);
    doc.setTextColor(80, 80, 80);
    doc.text('Firma y Sello Médico', 157.5, firmaY + 5, { align: 'center' });

    return doc;
  }

  generarBlob(datos: DatosRecetaPdf): Blob {
    const doc = this.construirDocumento(datos);
    return doc.output('blob');
  }

  generar(datos: DatosRecetaPdf): void {
    const doc = this.construirDocumento(datos);
    doc.save(`receta-${datos.codigo}.pdf`);
  }
}
