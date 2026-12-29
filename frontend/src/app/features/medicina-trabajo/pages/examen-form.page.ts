import { Component, OnDestroy, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { imprimirBoletas } from '../boletas';
import { Datos, Examen, FilaExamen } from '../medicina-trabajo.service';
import { opcionesEmpresa } from '../lista-mdt';
import { PaginaMdt } from '../pagina-mdt';
import { GRUPOS, LAB_CONTROL, Tramite } from '../tramites';

interface Formulario {
  nro_recibo: string; nro_sigep: string; apellido_paterno: string; apellido_materno: string; nombres: string; sexo: '' | 'M' | 'F'; fecha_nacimiento: string; posible_embarazo: boolean;
  empresa_id: number | null; fecha_ingreso: string; telefono: string; telefono_encargado: string; fecha_programada: string; fecha_revision: string; fecha_caducidad: string;
  laboratorio: boolean; rayos_x: boolean; observaciones: string; motivo: string;
  matricula: string; nro_historia: string; lab_hemograma: boolean; lab_glicemia: boolean; lab_creatinina: boolean; lab_ego: boolean; lab_perfil_lipidico: boolean; lab_otro: string;
  interconsulta: boolean; especialidad: string; grupo_sanguineo: string;
}
interface Coincidencias { sigep: FilaExamen | null; tramites: FilaExamen[]; }

const VACIO: Formulario = {
  nro_recibo: '', nro_sigep: '', apellido_paterno: '', apellido_materno: '', nombres: '', sexo: '', fecha_nacimiento: '', posible_embarazo: false, empresa_id: null, fecha_ingreso: '',
  telefono: '', telefono_encargado: '', fecha_programada: '', fecha_revision: '', fecha_caducidad: '', laboratorio: true, rayos_x: true, observaciones: '', motivo: '',
  matricula: '', nro_historia: '', lab_hemograma: true, lab_glicemia: true, lab_creatinina: true, lab_ego: true, lab_perfil_lipidico: true, lab_otro: '', interconsulta: false, especialidad: '', grupo_sanguineo: '',
};

@Component({ standalone: false, selector: 'app-mdt-examen-form', templateUrl: './examen-form.page.html' })
export class ExamenFormPage extends PaginaMdt implements OnDestroy {
  private readonly ruta = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly id = Number(this.ruta.snapshot.paramMap.get('id')) || null;

  readonly t = this.ruta.snapshot.data['tramite'] as Tramite;
  readonly volver = ['/medicina-trabajo', this.t.ruta, ...(this.id ? [this.id] : [])];
  readonly analisis = LAB_CONTROL as [keyof Formulario, string][];
  readonly grupos = GRUPOS;

  f: Formulario = { ...VACIO };
  empresas: OpcionBuscable[] = [];
  solicitud = '';
  grupal = false;
  ultimo: Examen | null = null;
  avisos: Coincidencias = { sigep: null, tramites: [] };
  fichas: { libres: number; total: number } | null = null;
  private espera?: ReturnType<typeof setTimeout>;

  protected async traer() {
    const [empresas, examen] = await Promise.all([
      opcionesEmpresa(this.api),
      this.id ? this.api.get<Examen>(`${this.t.ruta}/${this.id}`) : null,
    ]);
    return () => {
      this.empresas = empresas;
      this.solicitud = examen?.fecha_solicitud ?? this.ctx.hoy;
      if (!examen) return;
      // Una empresa que después pasó a baja sigue apareciendo en su propio registro.
      if (!empresas.some(e => e.valor === examen.empresa_id)) this.empresas.unshift({ valor: examen.empresa_id, etiqueta: examen.empresa });
      const f: Datos = { ...VACIO };
      for (const clave of Object.keys(VACIO)) if (clave !== 'motivo') f[clave] = (examen as Datos)[clave] ?? '';
      this.f = f as Formulario;
      this.verFichas();
    };
  }

  override ngOnDestroy(): void { clearTimeout(this.espera); super.ngOnDestroy(); }

  get edad(): string {
    const [a, m, d] = this.f.fecha_nacimiento.split('-').map(Number);
    const [ha, hm, hd] = this.ctx.hoy.split('-').map(Number);
    if (!a || !m || !d || a < 1900) return '—';
    const edad = ha - a - (hm < m || (hm === m && hd < d) ? 1 : 0);
    return edad < 0 ? '—' : `${edad} años`;
  }

  /** Con posible embarazo no se pide la placa de tórax. */
  cambiarEmbarazo(): void {
    if (this.f.sexo !== 'F') this.f.posible_embarazo = false;
    if (this.f.posible_embarazo) this.f.rayos_x = false;
  }

  /** Avisa, sin impedir guardar, si la persona o el SIGEP ya tienen un registro. */
  revisarCoincidencias(): void {
    clearTimeout(this.espera);
    this.espera = setTimeout(async () => {
      const { nro_sigep: sigep, apellido_paterno: ap, apellido_materno: am, nombres } = this.f;
      try {
        const r = await this.api.get<Coincidencias>(`${this.t.ruta}/coincidencias`, { sigep, ap, am, nombres, excluir: this.id });
        if (sigep === this.f.nro_sigep && ap === this.f.apellido_paterno && am === this.f.apellido_materno && nombres === this.f.nombres) this.avisos = r;
      } catch { /* es solo un aviso: no interrumpe el registro */ }
    }, 600);
  }

  /** Rellena con los datos de la última vez que vino el asegurado. */
  async buscarAsegurado(): Promise<void> {
    if (this.id || this.f.matricula.trim().length < 3 || this.f.apellido_paterno) return;
    try {
      const { persona } = await this.api.get<{ persona: Partial<Formulario> | null }>('asegurado', { matricula: this.f.matricula });
      if (!persona || this.f.apellido_paterno) return;
      if (!this.empresas.some(e => e.valor === persona.empresa_id)) delete persona.empresa_id;
      Object.assign(this.f, persona);
      this.toast.exito('Se completaron los datos de su último trámite. Revísalos.');
    } catch { /* se puede escribir a mano */ }
  }

  async verFichas(): Promise<void> {
    const fecha = this.f.fecha_programada;
    this.fichas = null;
    if (!fecha) return;
    try {
      const r = await this.api.get<{ libres: number; total: number }>('fichas', { fecha });
      if (fecha === this.f.fecha_programada) this.fichas = r;
    } catch { /* al guardar se vuelve a comprobar */ }
  }

  async enviar(): Promise<void> {
    const x = await this.guardar(
      () => (this.id ? this.api.put<Examen>(`${this.t.ruta}/${this.id}`, this.f) : this.api.post<Examen>(this.t.ruta, this.f)),
      this.id ? 'Cambios guardados.' : 'Programación registrada.');
    if (!x) return;
    if (this.id || !this.grupal) { await this.router.navigate(['/medicina-trabajo', this.t.ruta, x.id]); return; }
    // Programación grupal: se conserva lo que comparten los trabajadores de la misma empresa.
    const { nro_recibo, nro_sigep, empresa_id, fecha_ingreso, telefono_encargado, fecha_programada, fecha_revision, fecha_caducidad } = this.f;
    this.f = { ...VACIO, nro_recibo, nro_sigep, empresa_id, fecha_ingreso, telefono_encargado, fecha_programada, fecha_revision, fecha_caducidad };
    this.ultimo = x;
    this.avisos = { sigep: null, tramites: [] };
    this.verFichas();
  }

  imprimir(x: Examen): void { imprimirBoletas(x, { laboratorio: true, rayosX: true }); }
}
