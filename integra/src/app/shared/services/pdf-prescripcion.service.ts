import { Injectable } from '@angular/core';
import jsPDF from 'jspdf';

export interface ItemRecetaPdf {
  nombre: string;
  dosis: string;
  frecuencia: string;
  duracion: string;
  via: string;
}

export interface DatosRecetaPdf {
  codigo: string;
  paciente: string;
  medico: string;
  fecha: string;
  diagnostico?: string;
  items: ItemRecetaPdf[];
}

/**
 * Genera el PDF de una receta médica. El logo INTEGRA se dibuja como texto
 * estilizado (no hay asset de imagen del logo en el proyecto todavía);
 * reemplazar por doc.addImage() cuando exista un logo real en src/assets.
 */
@Injectable({ providedIn: 'root' })
export class PdfPrescripcionService {

  generar(datos: DatosRecetaPdf): void {
    const doc = new jsPDF();
    const margenX = 15;
    let y = 20;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(15, 98, 254);
    doc.text('INTEGRA', margenX, y);

    doc.setFontSize(11);
    doc.setTextColor(90, 90, 90);
    doc.setFont('helvetica', 'normal');
    doc.text('Sistema de Gestión en Salud', margenX, y + 6);

    y += 16;
    doc.setDrawColor(200, 200, 200);
    doc.line(margenX, y, 195, y);

    y += 10;
    doc.setFontSize(14);
    doc.setTextColor(20, 20, 20);
    doc.setFont('helvetica', 'bold');
    doc.text('Receta Médica', margenX, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.text(datos.codigo, 195, y, { align: 'right' });

    y += 10;
    doc.setFontSize(11);
    doc.text(`Paciente: ${datos.paciente}`, margenX, y);
    y += 6;
    doc.text(`Médico: ${datos.medico}`, margenX, y);
    y += 6;
    doc.text(`Fecha: ${datos.fecha}`, margenX, y);
    if (datos.diagnostico) {
      y += 6;
      doc.text(`Diagnóstico: ${datos.diagnostico}`, margenX, y);
    }

    y += 10;
    doc.setFont('helvetica', 'bold');
    doc.text('Medicamentos prescritos', margenX, y);
    y += 8;

    doc.setFont('helvetica', 'normal');
    datos.items.forEach((item, i) => {
      if (y > 270) {
        doc.addPage();
        y = 20;
      }
      doc.setFont('helvetica', 'bold');
      doc.text(`${i + 1}. ${item.nombre}`, margenX, y);
      doc.setFont('helvetica', 'normal');
      y += 6;
      doc.text(`${item.dosis} — ${item.frecuencia} — ${item.duracion} — Vía: ${item.via}`, margenX + 5, y);
      y += 8;
    });

    doc.save(`receta-${datos.codigo}.pdf`);
  }
}
