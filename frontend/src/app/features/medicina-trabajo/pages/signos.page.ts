import { Component } from '@angular/core';
import { Datos, Signos, Turno } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';

type Grupos = Record<'espera' | 'atendidos' | 'ausentes', Turno[]>;

@Component({ standalone: false, selector: 'app-mdt-signos', templateUrl: './signos.page.html' })
export class SignosPage extends PaginaMdt {
  readonly medidas = [
    { clave: 'peso', etiqueta: 'Peso (kg)', min: 20, max: 400, paso: 0.01 }, { clave: 'talla', etiqueta: 'Talla (m)', min: 0.5, max: 2.6, paso: 0.01 },
    { clave: 'sistolica', etiqueta: 'Presión sistólica (mmHg)', min: 40, max: 300, paso: 1 }, { clave: 'diastolica', etiqueta: 'Presión diastólica (mmHg)', min: 20, max: 200, paso: 1 },
    { clave: 'cardiaca', etiqueta: 'Frecuencia cardíaca (lpm)', min: 20, max: 250, paso: 1 }, { clave: 'respiratoria', etiqueta: 'Frecuencia respiratoria (rpm)', min: 5, max: 80, paso: 1 },
    { clave: 'temperatura', etiqueta: 'Temperatura (°C)', min: 30, max: 45, paso: 0.1 }, { clave: 'saturacion', etiqueta: 'Saturación de O₂ (%)', min: 30, max: 100, paso: 1 },
  ];
  grupos: Grupos = { espera: [], atendidos: [], ausentes: [] };
  grupo: keyof Grupos = 'espera';
  abierto: Turno | null = null;
  f: Datos = {};
  estadosCiviles: [string, string][] = [];
  derivando = false;
  observacion = '';
  avisos: string[] = [];
  avisosDe = '';

  protected async traer() { const r = await this.api.get<Grupos>('signos'); return () => { this.grupos = r; this.abierto = null; }; }

  get imc(): string {
    const { peso, talla } = this.f;
    return peso > 0 && talla > 0 ? (peso / (talla * talla)).toFixed(2) : '—';
  }

  async abrir(t: Turno): Promise<void> {
    try {
      const r = await this.api.get<{ signos: Signos | null; estados_civiles: [string, string][] }>(`signos/${t.id}`);
      this.f = { estado_civil: '', cargo: '', observaciones: '', ...r.signos };
      this.estadosCiviles = r.estados_civiles;
      Object.assign(this, { abierto: t, derivando: false, observacion: '', avisos: [] });
    } catch (err) { this.api.avisarError(err); }
  }

  async guardarSignos(): Promise<void> {
    const t = this.abierto;
    if (!t) return;
    const r = await this.guardar(() => this.api.put<{ fuera_de_rango: string[] }>(`signos/${t.id}`, this.f), 'Signos vitales guardados.');
    if (!r) return;
    this.avisos = r.fuera_de_rango;
    this.avisosDe = t.paciente.nombre;
    this.cargar();
  }

  async derivar(): Promise<void> { if (await this.guardar(() => this.api.post(`signos/${this.abierto?.id}/derivar`, { observacion: this.observacion }), 'Paciente derivado.')) this.cargar(); }
  async ausente(t: Turno): Promise<void> { if (await this.guardar(() => this.api.post(`turnos/${t.id}/ausente`), 'Asistencia actualizada.')) this.cargar(); }
}
