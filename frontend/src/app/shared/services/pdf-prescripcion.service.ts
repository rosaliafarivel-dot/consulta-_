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

/** Genera recetas en PDF con la marca institucional vigente de Integra. */
@Injectable({ providedIn: 'root' })
export class PdfPrescripcionService {

  async generar(datos: DatosRecetaPdf): Promise<void> {
    const doc = new jsPDF();
    const margenX = 15;
    let y = 34;

    const logo = await this.cargarLogo();
    if (logo) {
      doc.addImage(logo, 'PNG', margenX, 8, 55, 10);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(20);
      doc.setTextColor(20, 50, 100);
      doc.text('INTEGRA', margenX, 19);
    }

    doc.setFontSize(9);
    doc.setTextColor(90, 90, 90);
    doc.setFont('helvetica', 'normal');
    doc.text('Sistema de Gestión en Salud · Caja de Salud de Caminos y R.A.', margenX, 25);

    doc.setDrawColor(200, 200, 200);
    doc.line(margenX, 29, 195, 29);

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

  private async cargarLogo(): Promise<string | null> {
    try {
      const url = new URL('assets/brand/integra-logo.png', document.baseURI).toString();
      const respuesta = await fetch(url);
      if (!respuesta.ok) return null;
      const blob = await respuesta.blob();
      const archivo = new FileReader();
      return await new Promise(resolve => {
        archivo.onload = () => resolve(typeof archivo.result === 'string' ? archivo.result : null);
        archivo.onerror = () => resolve(null);
        archivo.readAsDataURL(blob);
      });
    } catch {
      return null;
    }
  }
}
