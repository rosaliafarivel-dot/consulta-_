import { Component } from '@angular/core';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { PaginaAlp } from '../pagina-alp';

interface Persona { id: number; nombre: string; usuario: string; cargo: string | null; rol: string; admin: boolean; funcion: string | null; puede_importar: boolean; }

@Component({ standalone: false, selector: 'app-alp-funciones', templateUrl: './funciones.page.html' })
export class FuncionesPage extends PaginaAlp {
  personas: Persona[] = [];
  funciones: { codigo: string; nombre: string }[] = [];
  disponibles: OpcionBuscable[] = [];
  nueva: number | null = null;
  funcionNueva = '';

  protected async traer() {
    const r = await this.api.get<{ personas: Persona[]; funciones: { codigo: string; nombre: string }[] }>('funciones');
    return () => { this.personas = r.personas; this.funciones = r.funciones; this.actualizarDisponibles(); };
  }

  /** Solo quienes ya trabajan en este almacén; a los demás se los agrega con el buscador. */
  get visibles(): Persona[] { return this.personas.filter(p => p.funcion || p.puede_importar); }

  async agregar(): Promise<void> {
    const persona = this.personas.find(p => p.id === this.nueva);
    if (!persona || !this.funcionNueva) { this.toast.advertencia('Elige la persona y su función.'); return; }
    await this.asignar(persona, { funcion: this.funcionNueva });
    this.nueva = null;
    this.funcionNueva = '';
  }

  private actualizarDisponibles(): void {
    this.disponibles = this.personas.filter(p => !p.funcion && !p.puede_importar).map(p => ({ valor: p.id, etiqueta: p.nombre, detalle: `${p.usuario} · ${p.rol}` }));
  }

  /** Guarda al momento, sin volver a dibujar la lista. */
  async asignar(p: Persona, cambio: { funcion?: string | null; puede_importar?: boolean }): Promise<void> {
    const antes = { funcion: p.funcion, puede_importar: p.puede_importar };
    Object.assign(p, cambio);
    try {
      await this.api.put(`funciones/${p.id}`, { funcion: p.funcion, puede_importar: p.puede_importar });
      this.toast.exito(`Función de ${p.nombre} actualizada.`);
      await this.api.refrescar();
    } catch (err) { Object.assign(p, antes); this.api.avisarError(err); }
    this.actualizarDisponibles();
  }
}
