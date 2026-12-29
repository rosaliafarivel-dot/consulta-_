import { Component, OnDestroy, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ConfirmService } from '../../../shared/services/confirm.service';
import { SIGNOS, imprimirCertificado, imprimirInforme } from '../documentos';
import { fueraDeRango, valorDe } from '../formato';
import { Certificado, Diagnostico, Informe, InformeAbierto, Signos } from '../medicina-trabajo.service';
import { PaginaMdt } from '../pagina-mdt';
import { Clase } from './informes.page';

interface InformeVisto { clase: Clase; nombre: string; informe: Informe; campos: { etiqueta: string; valor: string; fuera: string }[]; }
const NOMBRES: [Clase, string][] = [['LAB', 'Laboratorio'], ['HEMO', 'Hemograma'], ['RX', 'Rayos X de tórax']];

/** Certificado de Pre, Post y Control, o revisión médica de incapacidad. */
@Component({ standalone: false, selector: 'app-mdt-certificado', templateUrl: './certificado.page.html' })
export class CertificadoPage extends PaginaMdt implements OnDestroy {
  private readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');
  private readonly confirm = inject(ConfirmService);
  x: Certificado | null = null;
  informes: InformeVisto[] = [];
  q = '';
  encontrados: { id: number; nombre: string; detalle: string }[] = [];
  private espera?: ReturnType<typeof setTimeout>;

  get incap(): boolean { return this.x?.paciente.tipo === 'INCAP'; }

  protected async traer() {
    const r = await this.api.get<Certificado>(`certificados/${this.id}`);
    const abiertos = await Promise.all(NOMBRES.filter(([k]) => r.informes[k]).map(([k]) => this.api.get<InformeAbierto>(`informe/${this.id}/${k}`)));
    return () => {
      this.x = r;
      this.informes = abiertos.map(a => {
        const clase = a.informe.clase;
        return {
          clase, nombre: NOMBRES.find(([k]) => k === clase)?.[1] ?? '', informe: r.informes[clase] as Informe,
          campos: a.secciones.reduce<InformeVisto['campos']>((t, s) => t.concat(s.campos.map(f => ({ etiqueta: f.etiqueta, valor: valorDe(f, a.informe.datos[f.clave]), fuera: fueraDeRango(f, a.informe.datos[f.clave]) }))), []),
        };
      });
    };
  }

  override ngOnDestroy(): void { clearTimeout(this.espera); super.ngOnDestroy(); }

  signos(s: Signos) { return SIGNOS.map(([clave, etiqueta, valor]) => ({ etiqueta, valor: valor(s), ...(s.valoracion[clave] ?? { nivel: 'normal', texto: '' }) })); }

  buscar(): void {
    clearTimeout(this.espera);
    this.encontrados = [];
    const q = this.q.trim();
    if (q.length < 2) return;
    this.espera = setTimeout(async () => {
      try {
        const r = await this.api.get<CertificadoPage['encontrados']>('diagnosticos', { q });
        if (q === this.q.trim()) this.encontrados = r;
      } catch (err) { this.api.avisarError(err); }
    }, 300);
  }

  agregar(d: Omit<Diagnostico, 'observacion'>): void {
    const lista = this.x?.documento.diagnosticos;
    if (lista?.some(g => g.descripcion.toUpperCase() === d.descripcion.toUpperCase())) this.toast.error('Ese diagnóstico ya está en la lista.');
    else lista?.push({ ...d, observacion: '' });
    this.q = '';
    this.encontrados = [];
  }

  async enviar(finalizar: boolean): Promise<void> {
    const r = await this.guardar(() => this.api.put<Certificado>(`certificados/${this.id}`, { ...this.x?.documento, finalizar }), finalizar ? 'Revisión finalizada.' : 'Documento guardado.');
    if (r) this.x = r;
  }

  async finalizar(): Promise<void> {
    if (await this.confirm.confirmar({ titulo: 'Finalizar revisión', mensaje: 'Después de finalizar ya no se podrá modificar.', textoConfirmar: 'Finalizar' })) await this.enviar(true);
  }

  imprimir(): void { if (this.x) imprimirCertificado(this.x); }
  async imprimirInforme(clase: Clase): Promise<void> {
    try { imprimirInforme(await this.api.get<InformeAbierto>(`informe/${this.id}/${clase}`)); } catch (err) { this.api.avisarError(err); }
  }
}
