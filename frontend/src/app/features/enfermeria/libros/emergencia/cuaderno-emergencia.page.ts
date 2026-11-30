import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { LibrosService } from '../libros.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { escaparImpresion, imprimirDocumento } from '../../print-document';
import { descargarCsv, fechaLocal, mensajeError, sumarDias } from '../utilidades';

const CONDUCTAS: Record<string, string> = { ambulatorio: 'Ambulatorio', observacion: 'Observación', internacion: 'Internación', referencia: 'Referencia', otro: 'Otro' };

@Component({ standalone: false, selector: 'app-cuaderno-emergencia', templateUrl: './cuaderno-emergencia.page.html', styleUrls: ['../../gestion-turnos/gestion-turnos.page.scss'] })
export class CuadernoEmergenciaPage implements OnInit {
  conductas = CONDUCTAS;
  fecha = fechaLocal(0);
  registros: any[] = [];
  resumen: any = { total: 0, porConducta: {}, porMedico: {} };
  q = '';
  conductaFiltro = '';
  form: any = null;
  cargando = false;

  constructor(private api: LibrosService, private toast: ToastService, private router: Router) {}
  ngOnInit(): void { this.cargar(); }

  cargar(): void {
    this.cargando = true;
    this.api.emergencia({ fecha: this.fecha, q: this.q, conducta: this.conductaFiltro }).subscribe({ next: r => { this.registros = r; this.cargando = false; }, error: e => { this.cargando = false; this.toast.error(mensajeError(e, 'No se pudo cargar el cuaderno')); } });
    this.api.resumenEmergencia(this.fecha).subscribe({ next: r => { this.resumen = r; }, error: () => {} });
  }
  cambiarDia(delta: number): void { this.fecha = sumarDias(this.fecha, delta); this.cargar(); }
  get medicos(): { nombre: string; total: number }[] { return Object.entries(this.resumen.porMedico || {}).map(([nombre, total]) => ({ nombre, total: total as number })); }
  nuevo(): void {
    const ahora = new Date();
    this.form = { fecha: this.fecha, hora: `${String(ahora.getHours()).padStart(2, '0')}:${String(ahora.getMinutes()).padStart(2, '0')}`, paciente: '', edad: '', edadUnidad: 'años', matricula: '', matriculaBeneficiario: '', empresa: '', diagnostico: '', tratamiento: '', conducta: 'ambulatorio', medico: '' };
  }
  editar(r: any): void { this.form = { ...r }; }
  guardar(): void {
    const f = this.form;
    if (!f.paciente?.trim() || !f.diagnostico?.trim() || !f.hora) { this.toast.advertencia('Completa la hora, el paciente y el diagnóstico'); return; }
    const cuerpo = { ...f, edad: f.edad === '' || f.edad === null ? null : Number(f.edad) };
    const req = f.id ? this.api.actualizarEmergencia(f.id, cuerpo) : this.api.registrarEmergencia(cuerpo);
    req.subscribe({ next: () => { this.toast.exito('Atención registrada'); const sigue = !f.id; this.form = null; this.cargar(); if (sigue) setTimeout(() => this.nuevo(), 0); }, error: e => this.toast.error(mensajeError(e, 'No se pudo guardar')) });
  }
  internar(r: any): void { this.router.navigate(['/enfermeria/cuaderno-internacion'], { state: { desdeEmergencia: r } }); }
  edadTexto(r: any): string { return r.edad === null || r.edad === undefined ? '' : `${r.edad} ${r.edadUnidad === 'años' ? 'a' : r.edadUnidad === 'meses' ? 'm' : 'd'}`; }
  imprimir(): void {
    const x = escaparImpresion;
    const filas = this.registros.map(r => `<tr><td>${x(r.fecha.split('-').reverse().join('/'))}</td><td>${x(r.hora)}</td><td class="left">${x(r.paciente)}</td><td>${x(this.edadTexto(r))}</td><td>${x(r.matricula)}${r.matriculaBeneficiario ? '<br>' + x(r.matriculaBeneficiario) : ''}</td><td>${x(r.empresa)}</td><td class="left">${x(r.diagnostico)}</td><td class="left">${x(r.tratamiento)}</td><td>${x(CONDUCTAS[r.conducta])}</td><td>${x(r.medico)}</td></tr>`).join('');
    imprimirDocumento('Cuaderno de emergencia', `<main class="document"><header class="document-head"><div class="institution">CAJA DE SALUD<br>DE CAMINOS Y R.A.</div><h1>CUADERNO DE ATENCIÓN DE PACIENTES EN EMERGENCIA</h1><div class="brand">FECHA: ${x(this.fecha.split('-').reverse().join('/'))}</div></header>
      <table><thead><tr><th>Fecha</th><th>Hora</th><th>Apellidos y nombres</th><th>Edad</th><th>Matrícula</th><th>Empresa</th><th>Diagnóstico</th><th>Tratamiento</th><th>Conducta</th><th>Médico</th></tr></thead><tbody>${filas || '<tr><td colspan="10">Sin atenciones registradas.</td></tr>'}</tbody></table>
      <p style="margin-top:12px">Total de atenciones: <b>${this.resumen.total}</b></p></main>`, 'landscape');
  }
  csv(): void {
    descargarCsv(`cuaderno-emergencia-${this.fecha}.csv`, ['Fecha', 'Hora', 'Apellidos y nombres', 'Edad', 'Matrícula', 'Matrícula beneficiario', 'Empresa', 'Diagnóstico', 'Tratamiento', 'Conducta', 'Médico'],
      this.registros.map(r => [r.fecha, r.hora, r.paciente, this.edadTexto(r), r.matricula, r.matriculaBeneficiario, r.empresa, r.diagnostico, r.tratamiento, CONDUCTAS[r.conducta], r.medico]));
  }
}
