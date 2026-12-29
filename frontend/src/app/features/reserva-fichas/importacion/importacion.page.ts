import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../shared/services/toast.service';

interface FilaPreview {
  hoja: string;
  fila: number;
  clave: string;
  detalle: string;
  accion: 'CREAR' | 'ACTUALIZAR';
  estado: 'OK' | 'ERROR';
  compartido?: boolean | null;
  presenciales?: number | null;
  virtuales?: number | null;
  cuposMax?: number | null;
  errores: string[];
}

interface ResultadoImportacion {
  tipo: string;
  dryRun: boolean;
  aplicado: boolean;
  bloquesCreados?: number;
  resumen: {
    total: number;
    validas: number;
    errores: number;
    nuevos: number;
    actualizaciones: number;
  };
  filas: FilaPreview[];
}

type TabImportacion = 'medicos-consultorios' | 'horarios';

@Component({
  standalone: false,
  selector: 'app-importacion-reserva',
  templateUrl: './importacion.page.html',
  styleUrls: ['./importacion.page.scss'],
})
export class ImportacionReservaPage {
  tab: TabImportacion = 'medicos-consultorios';
  archivoMc: File | null = null;
  archivoHor: File | null = null;
  previewMc: ResultadoImportacion | null = null;
  previewHor: ResultadoImportacion | null = null;
  cargando = false;
  descargando = false;

  private readonly base = `${environment.apiUrl}/reservas/importacion`;

  constructor(private http: HttpClient, private toast: ToastService) {}

  cambiarTab(valor: string | number | undefined): void {
    this.tab = valor === 'horarios' ? 'horarios' : 'medicos-consultorios';
  }

  seleccionarArchivo(tipo: TabImportacion, event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] ?? null;
    if (tipo === 'medicos-consultorios') {
      this.archivoMc = file;
      this.previewMc = null;
    } else {
      this.archivoHor = file;
      this.previewHor = null;
    }
  }

  descargarPlantilla(tipo: TabImportacion): void {
    if (this.descargando) return;
    this.descargando = true;
    const url = tipo === 'medicos-consultorios'
      ? `${this.base}/plantilla-medicos-consultorios`
      : `${this.base}/plantilla-horarios`;
    const nombre = tipo === 'medicos-consultorios'
      ? 'Plantilla_Medicos_Consultorios.xlsx'
      : 'Plantilla_Horarios_Medicos_Consultorios.xlsx';

    this.http.get(url, { responseType: 'blob', observe: 'response' }).subscribe({
      next: resp => {
        this.descargando = false;
        const blob = resp.body;
        if (!blob) return;
        const disp = resp.headers.get('Content-Disposition') || '';
        const match = /filename="([^"]+)"/.exec(disp);
        const archivoNombre = match ? match[1] : nombre;
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = archivoNombre;
        a.click();
        URL.revokeObjectURL(a.href);
        this.toast.exito(`Plantilla ${archivoNombre} descargada.`);
      },
      error: err => {
        this.descargando = false;
        this.mostrarErrorBlob(err, 'No se pudo descargar la plantilla Excel.');
      },
    });
  }

  private mostrarErrorBlob(err: unknown, fallback: string): void {
    const e = err as { error?: unknown; message?: string; status?: number };
    if (e?.error instanceof Blob) {
      e.error.text().then(texto => {
        try {
          const parsed = JSON.parse(texto);
          const msg = parsed?.error?.message || parsed?.message || texto;
          this.toast.error(msg || fallback);
        } catch {
          this.toast.error(texto?.trim() || `${fallback} (HTTP ${e.status ?? '?'})`);
        }
      }).catch(() => this.toast.error(fallback));
      return;
    }
    const nested = (e?.error as { error?: { message?: string } } | undefined)?.error?.message;
    this.toast.error(nested ?? e?.message ?? fallback);
  }

  validar(tipo: TabImportacion): void {
    const archivo = tipo === 'medicos-consultorios' ? this.archivoMc : this.archivoHor;
    if (!archivo || this.cargando) {
      this.toast.advertencia('Seleccione primero un archivo Excel (.xlsx).');
      return;
    }
    this.cargando = true;
    const form = new FormData();
    form.append('archivo', archivo);

    this.http.post<{ data: ResultadoImportacion }>(`${this.base}/${tipo}/validar`, form).subscribe({
      next: ({ data }) => {
        this.cargando = false;
        if (tipo === 'medicos-consultorios') this.previewMc = data;
        else this.previewHor = data;
        if (data.resumen.errores > 0) {
          this.toast.advertencia(`Se encontraron ${data.resumen.errores} fila(s) con errores.`);
        } else {
          this.toast.exito(`Validación exitosa: ${data.resumen.validas} fila(s) lista(s) para importar.`);
        }
      },
      error: err => {
        this.cargando = false;
        this.toast.error(err?.error?.error?.message ?? 'Error al validar el archivo Excel.');
      },
    });
  }

  confirmarImportacion(tipo: TabImportacion): void {
    const archivo = tipo === 'medicos-consultorios' ? this.archivoMc : this.archivoHor;
    const preview = tipo === 'medicos-consultorios' ? this.previewMc : this.previewHor;
    if (!archivo || !preview || preview.resumen.errores > 0 || preview.resumen.validas === 0 || this.cargando) {
      return;
    }
    this.cargando = true;
    const form = new FormData();
    form.append('archivo', archivo);

    this.http.post<{ data: ResultadoImportacion }>(`${this.base}/${tipo}/importar`, form).subscribe({
      next: ({ data }) => {
        this.cargando = false;
        if (tipo === 'medicos-consultorios') this.previewMc = data;
        else this.previewHor = data;
        if (data.aplicado) {
          const extra = data.bloquesCreados ? ` (${data.bloquesCreados} bloques de agenda creados)` : '';
          this.toast.exito(`Importación completada${extra}.`);
        } else {
          this.toast.advertencia('No se importaron datos por errores de validación.');
        }
      },
      error: err => {
        this.cargando = false;
        this.toast.error(err?.error?.error?.message ?? 'Error al importar el archivo Excel.');
      },
    });
  }

  get previewActual(): ResultadoImportacion | null {
    return this.tab === 'medicos-consultorios' ? this.previewMc : this.previewHor;
  }

  get filasConsultorios(): FilaPreview[] {
    return (this.previewMc?.filas ?? []).filter(f => f.hoja === 'Consultorios');
  }

  get filasMedicos(): FilaPreview[] {
    return (this.previewMc?.filas ?? []).filter(f => f.hoja === 'Medicos');
  }

  get filasHorarios(): FilaPreview[] {
    return (this.previewHor?.filas ?? []);
  }

  nombreConsultorio(f: FilaPreview): string {
    const partes = String(f.detalle ?? '')
      .split('·')
      .map(p => p.trim())
      .filter(p => p && !/^COMPARTIDO:/i.test(p));
    return partes[0] || '—';
  }

  esCompartido(f: FilaPreview): 'SI' | 'NO' {
    if (f.compartido === true) return 'SI';
    if (f.compartido === false) return 'NO';
    return /COMPARTIDO:\s*SI/i.test(String(f.detalle ?? '')) ? 'SI' : 'NO';
  }

  nombreMedico(f: FilaPreview): string {
    const partes = String(f.detalle ?? '').split('·').map(p => p.trim()).filter(Boolean);
    return partes[0] || '—';
  }

  especialidadMedico(f: FilaPreview): string {
    const partes = String(f.detalle ?? '').split('·').map(p => p.trim()).filter(p => p && !/^EXTRANJERO:/i.test(p));
    return partes[1] || '—';
  }

  extranjeroMedico(f: FilaPreview): 'SI' | 'NO' {
    return /EXTRANJERO:\s*SI/i.test(String(f.detalle ?? '')) ? 'SI' : 'NO';
  }

  cancelarPreview(): void {
    if (this.tab === 'medicos-consultorios') {
      this.previewMc = null;
      this.archivoMc = null;
    } else {
      this.previewHor = null;
      this.archivoHor = null;
    }
  }

  get puedeImportar(): boolean {
    const p = this.previewActual;
    return !!p && !p.aplicado && p.resumen.validas > 0 && p.resumen.errores === 0 && !this.cargando;
  }
}
