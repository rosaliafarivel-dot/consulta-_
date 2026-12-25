import { Component } from '@angular/core';
import { PaginaAlp } from '../pagina-alp';

interface Fila { linea: number; codigo: string; nombre: string; unidad: string; partida: string; precio: number; error: string; }

@Component({ standalone: false, selector: 'app-alp-importar', templateUrl: './importar.page.html' })
export class ImportarPage extends PaginaAlp {
  archivo: File | null = null;
  previa: { total: number; con_error: number; filas: Fila[] } | null = null;

  protected async traer() { return () => undefined; }

  formato(): void { this.api.descargar('importar/formato', 'formato_importacion_productos.xlsx'); }

  async elegir(ev: Event): Promise<void> {
    const entrada = ev.target as HTMLInputElement;
    this.archivo = entrada.files?.[0] ?? null;
    this.previa = null;
    if (!this.archivo) return;
    this.guardando = true;
    try { this.previa = await this.api.post('importar/previsualizar', this.cuerpo()); } catch (err) { this.api.avisarError(err); entrada.value = ''; } finally { this.guardando = false; }
  }

  async importar(): Promise<void> {
    const validas = this.previa!.total - this.previa!.con_error;
    if (await this.guardar(() => this.api.post('importar/aplicar', this.cuerpo()), `Se importaron ${validas} productos.`)) { this.previa = null; this.archivo = null; }
  }

  private cuerpo(): FormData { const datos = new FormData(); datos.append('archivo', this.archivo as File); return datos; }
}
