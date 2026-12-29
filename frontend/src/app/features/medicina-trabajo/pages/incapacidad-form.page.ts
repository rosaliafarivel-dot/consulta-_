import { Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { opcionesEmpresa } from '../lista-mdt';
import { Datos } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { Incapacidad } from './incapacidades.page';

interface Opcion { id: number; nombre: string; }
interface Opciones { medicos: Opcion[]; enfermeras: Opcion[]; solicitudes: [string, string][]; }

@Component({ standalone: false, selector: 'app-mdt-incapacidad-form', templateUrl: './incapacidad-form.page.html' })
export class IncapacidadFormPage extends PaginaMdt {
  private readonly router = inject(Router);
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id')) || null;
  readonly volver = ['/medicina-trabajo/incapacidades', ...(this.id ? [this.id] : [])];
  empresas: OpcionBuscable[] = [];
  medicos: Opcion[] = [];
  enfermeras: Opcion[] = [];
  solicitudes: [string, string][] = [];
  f: Datos = {
    tipo_solicitud: '', fecha_recepcion: this.ctx.hoy, cite_nota: '', quien_deriva: '', referencia: '', matricula: '', apellido_paterno: '', apellido_materno: '', nombres: '', sexo: '', fecha_nacimiento: '', telefono: '',
    empresa_id: null, derivado_id: null, enfermera_id: null, laboratorio: false, rayos_x: false, observaciones: '', motivo: '',
  };

  protected async traer() {
    const [empresas, o, previo] = await Promise.all([opcionesEmpresa(this.api), this.api.get<Opciones>('incapacidades/opciones'), this.id ? this.api.get<Incapacidad>(`incapacidades/${this.id}`) : null]);
    return () => {
      Object.assign(this, { empresas, medicos: o.medicos, enfermeras: o.enfermeras, solicitudes: o.solicitudes });
      if (!previo) return;
      for (const clave of Object.keys(this.f)) if (clave !== 'motivo') this.f[clave] = (previo as Datos)[clave];
      // Lo que ya no está en los catálogos sigue apareciendo en su propio registro.
      if (!empresas.some(e => e.valor === previo.empresa_id)) this.empresas.unshift({ valor: previo.empresa_id, etiqueta: previo.empresa });
      if (!o.medicos.some(m => m.id === previo.derivado_id)) this.medicos.push({ id: previo.derivado_id, nombre: previo.derivado });
      if (previo.enfermera_id && !o.enfermeras.some(m => m.id === previo.enfermera_id)) this.enfermeras.push({ id: previo.enfermera_id, nombre: previo.enfermera });
    };
  }

  async buscarAsegurado(): Promise<void> {
    if (this.id || this.f['matricula'].trim().length < 3 || this.f['apellido_paterno']) return;
    try {
      const { persona } = await this.api.get<{ persona: Datos | null }>('asegurado', { matricula: this.f['matricula'] });
      if (!persona || this.f['apellido_paterno']) return;
      for (const clave of ['apellido_paterno', 'apellido_materno', 'nombres', 'sexo', 'fecha_nacimiento', 'telefono']) this.f[clave] = persona[clave];
      if (this.empresas.some(e => e.valor === persona['empresa_id'])) this.f['empresa_id'] = persona['empresa_id'];
      this.toast.exito('Se completaron los datos de su último trámite. Revísalos.');
    } catch { /* se puede escribir a mano */ }
  }

  async enviar(): Promise<void> {
    const r = await this.guardar(() => (this.id ? this.api.put<Incapacidad>(`incapacidades/${this.id}`, this.f) : this.api.post<Incapacidad>('incapacidades', this.f)), this.id ? 'Cambios guardados.' : 'Recepción registrada.');
    if (r) await this.router.navigate(['/medicina-trabajo/incapacidades', r.id]);
  }
}
