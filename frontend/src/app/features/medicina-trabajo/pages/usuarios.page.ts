import { Component } from '@angular/core';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { PaginaMdt } from '../pagina-mdt';

interface Persona { id: number; nombre: string; usuario: string; cargo: string | null; rol: string; funcion: string | null; }

@Component({ standalone: false, selector: 'app-mdt-usuarios', templateUrl: './usuarios.page.html' })
export class UsuariosPage extends PaginaMdt {
  personas: Persona[] = [];
  funciones: { codigo: string; nombre: string }[] = [];
  disponibles: OpcionBuscable[] = [];
  nueva: number | null = null;
  funcionNueva = '';

  protected async traer() {
    const r = await this.api.get<{ personas: Persona[]; funciones: UsuariosPage['funciones'] }>('usuarios');
    return () => { this.personas = r.personas; this.funciones = r.funciones; this.actualizarDisponibles(); };
  }

  get visibles(): Persona[] { return this.personas.filter(p => p.funcion); }

  async agregar(): Promise<void> {
    const persona = this.personas.find(p => p.id === this.nueva);
    if (!persona || !this.funcionNueva) { this.toast.advertencia('Elige la persona y su función.'); return; }
    if (await this.asignar(persona, this.funcionNueva)) { this.nueva = null; this.funcionNueva = ''; }
  }

  /** Guarda al momento, sin volver a dibujar la lista. */
  async asignar(p: Persona, funcion: string | null): Promise<boolean> {
    const antes = p.funcion;
    p.funcion = funcion;
    let hecho = true;
    try {
      await this.api.put(`usuarios/${p.id}`, { funcion });
      this.toast.exito(`Función de ${p.nombre} actualizada.`);
    } catch (err) { p.funcion = antes; hecho = false; this.api.avisarError(err); }
    this.actualizarDisponibles();
    return hecho;
  }

  private actualizarDisponibles(): void {
    this.disponibles = this.personas.filter(p => !p.funcion).map(p => ({ valor: p.id, etiqueta: p.nombre, detalle: `${p.usuario} · ${p.rol}` }));
  }
}
