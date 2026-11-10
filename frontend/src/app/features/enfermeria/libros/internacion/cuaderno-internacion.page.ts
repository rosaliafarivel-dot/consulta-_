import { Component, OnInit } from '@angular/core';
import { LibrosService } from '../libros.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../../print-document';
import { ahoraLocalInput, aInputLocal, descargarCsv, fechaHoraCorta, fechaLocal, mensajeError } from '../utilidades';

const TIPOS_EGRESO: Record<string, string> = { alta: 'Alta hospitalaria', transferencia: 'Transferencia', fallecido: 'Fallecido', abandono: 'Abandono' };

@Component({ standalone: false, selector: 'app-cuaderno-internacion', templateUrl: './cuaderno-internacion.page.html', styleUrls: ['../../gestion-turnos/gestion-turnos.page.scss'] })
export class CuadernoInternacionPage implements OnInit {
  tiposEgreso = TIPOS_EGRESO;
  servicios: any[] = [];
  registros: any[] = [];
  resumen: any = { servicios: [] };
  cargando = false;
  filtro = { estado: 'internado', servicioId: '', desde: '', hasta: '', q: '' };
  form: any = null;
  egreso: any = null;
  fh = fechaHoraCorta;

  constructor(private api: LibrosService, private toast: ToastService) {}

  ngOnInit(): void {
    this.api.servicios().subscribe({ next: s => { this.servicios = s.filter(x => x.tipo === 'internacion'); this.prellenarDesdeEmergencia(); }, error: e => this.toast.error(mensajeError(e, 'No se pudieron cargar los servicios')) });
    this.cargar();
  }
  private prellenarDesdeEmergencia(): void {
    const datos = (history.state || {}).desdeEmergencia;
    if (!datos) return;
    this.nuevo();
    Object.assign(this.form, { asegurado: datos.paciente || '', edad: datos.edad ?? '', matricula: datos.matricula || '', diagnosticoIngreso: datos.diagnostico || '', medicoTratante: datos.medico || '', servicioId: this.servicios.find(s => s.codigo === 'EMERGENCIA')?.id || '' });
  }
  cargar(): void {
    this.cargando = true;
    this.api.internacion(this.filtro).subscribe({ next: r => { this.registros = r; this.cargando = false; }, error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el cuaderno')); } });
    this.api.resumenInternacion(fechaLocal(0)).subscribe({ next: r => { this.resumen = r; }, error: () => {} });
  }
  get totalInternados(): number { return (this.resumen.servicios || []).reduce((a: number, s: any) => a + s.internados, 0); }
  nuevo(): void { this.egreso = null; this.form = { servicioId: '', pieza: '', asegurado: '', beneficiario: '', matricula: '', edad: '', telefono: '', fechaIngreso: ahoraLocalInput(), diagnosticoIngreso: '', distrito: '', medicoTratante: '' }; }
  editar(r: any): void { this.egreso = null; this.form = { ...r, fechaIngreso: aInputLocal(r.fechaIngreso) }; }
  guardar(): void {
    const f = this.form;
    if (!f.servicioId || !f.pieza?.trim() || !f.asegurado?.trim() || !f.diagnosticoIngreso?.trim() || !f.fechaIngreso) { this.toast.advertencia('Completa servicio, pieza, asegurado, fecha de ingreso y diagnóstico'); return; }
    const cuerpo = { ...f, servicioId: Number(f.servicioId), edad: f.edad === '' ? null : Number(f.edad), fechaIngreso: new Date(f.fechaIngreso).toISOString() };
    const req = f.id ? this.api.actualizarInternacion(f.id, cuerpo) : this.api.registrarInternacion(cuerpo);
    req.subscribe({ next: () => { this.toast.exito('Registro guardado'); this.form = null; this.cargar(); }, error: e => this.toast.error(mensajeError(e, 'No se pudo guardar')) });
  }
  abrirEgreso(r: any): void { this.form = null; this.egreso = { id: r.id, paciente: r.asegurado, tipoEgreso: 'alta', fechaEgreso: ahoraLocalInput(), diagnosticoEgreso: r.diagnosticoIngreso, observaciones: '' }; }
  guardarEgreso(): void {
    const e = this.egreso;
    if (!e.diagnosticoEgreso?.trim() || !e.fechaEgreso) { this.toast.advertencia('Completa el diagnóstico y la fecha de egreso'); return; }
    this.api.registrarEgreso(e.id, { ...e, fechaEgreso: new Date(e.fechaEgreso).toISOString() }).subscribe({ next: () => { this.toast.exito('Egreso registrado'); this.egreso = null; this.cargar(); }, error: er => this.toast.error(mensajeError(er, 'No se pudo registrar el egreso')) });
  }
  imprimir(): void {
    const x = escaparImpresion;
    const bloques = this.registros.map(r => `<table style="margin:0 0 10px;page-break-inside:avoid"><tbody>
      <tr><td class="left" style="width:50%"><b>PIEZA:</b> ${x(r.pieza)} &nbsp; <b>SERVICIO:</b> ${x(r.servicio)}</td><td class="left"><b>Edad:</b> ${x(r.edad ?? '')} &nbsp; <b>Telf.:</b> ${x(r.telefono)}</td></tr>
      <tr><td class="left"><b>ASEGURADO:</b> ${x(r.asegurado)}</td><td class="left"><b>MATRÍCULA:</b> ${x(r.matricula)}</td></tr>
      <tr><td class="left" colspan="2"><b>BENEFICIARIO:</b> ${x(r.beneficiario)}</td></tr>
      <tr><td class="left"><b>FECHA Y HORA DE INGRESO:</b> ${x(this.fh(r.fechaIngreso))}</td><td class="left"><b>DISTRITO:</b> ${x(r.distrito)}</td></tr>
      <tr><td class="left"><b>DIAGNÓSTICO DE INGRESO:</b> ${x(r.diagnosticoIngreso)}</td><td class="left"><b>MÉDICO TRATANTE:</b> ${x(r.medicoTratante)}</td></tr>
      <tr><td class="left"><b>DIAGNÓSTICO DE EGRESO:</b> ${x(r.diagnosticoEgreso)}</td><td class="left"><b>FECHA Y HORA DE EGRESO:</b> ${x(this.fh(r.fechaEgreso))}</td></tr>
      <tr><td class="left" colspan="2"><b>OBSERVACIONES:</b> ${x(r.observaciones || (r.tipoEgreso ? TIPOS_EGRESO[r.tipoEgreso] : ''))}</td></tr></tbody></table>`).join('');
    imprimirDocumento('Cuaderno de internación', `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>CUADERNO DE INTERNACIÓN</h1><div class="brand">ENFERMERÍA</div></header>${bloques || '<p>Sin registros.</p>'}</main>`, 'portrait');
  }
  csv(): void {
    descargarCsv('cuaderno-internacion.csv', ['Pieza', 'Servicio', 'Asegurado', 'Beneficiario', 'Matrícula', 'Edad', 'Teléfono', 'Ingreso', 'Diagnóstico de ingreso', 'Distrito', 'Médico tratante', 'Egreso', 'Diagnóstico de egreso', 'Tipo de egreso', 'Observaciones'],
      this.registros.map(r => [r.pieza, r.servicio, r.asegurado, r.beneficiario, r.matricula, r.edad, r.telefono, this.fh(r.fechaIngreso), r.diagnosticoIngreso, r.distrito, r.medicoTratante, this.fh(r.fechaEgreso), r.diagnosticoEgreso, r.tipoEgreso ? TIPOS_EGRESO[r.tipoEgreso] : '', r.observaciones]));
  }
}
