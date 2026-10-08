import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

type Empleado = { id: number; codigo: string; nombres: string; apellidos: string; ci: string; cargo: string; servicio: string; estado: string; fechaIngreso: string };
type Api<T> = { data: T };

@Component({ selector: 'app-rrhh', templateUrl: './rrhh.page.html', styleUrls: ['./rrhh.page.scss'], standalone: false })
export class RrhhPage implements OnInit {
  seccion: 'personal' | 'contratos' | 'asistencia' | 'vacaciones' = 'personal';
  empleados: Empleado[] = [];
  contratos: any[] = [];
  asistencias: any[] = [];
  vacaciones: any[] = [];
  q = '';
  qContrato = '';
  qAsistencia = '';
  qVacaciones = '';
  qEmpleadoSelector = '';
  selectorEmpleadoAbierto = false;
  cargando = false;
  mensaje = '';
  formulario: any = null;
  editandoId: number | null = null;
  hoy = new Date().toISOString().slice(0, 10);

  get contratosFiltrados(): any[] { return this.filtrar(this.contratos, this.qContrato, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.tipo} ${x.numero ?? ''} ${x.estado}`); }
  get asistenciasFiltradas(): any[] { return this.filtrar(this.asistencias, this.qAsistencia, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.empleado?.servicio ?? ''} ${x.fecha ?? ''} ${x.observaciones ?? ''}`); }
  get vacacionesFiltradas(): any[] { return this.filtrar(this.vacaciones, this.qVacaciones, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.empleado?.servicio ?? ''} ${x.fechaInicio ?? ''} ${x.fechaFin ?? ''} ${x.motivo ?? ''} ${x.estado}`); }
  get empleadosParaSelector(): Empleado[] { return this.filtrar(this.empleados.filter(e => e.estado === 'activo'), this.qEmpleadoSelector, e => `${this.nombre(e)} ${e.ci} ${e.codigo} ${e.cargo} ${e.servicio}`); }

  constructor(private http: HttpClient) {}
  ngOnInit(): void { this.cargar(); }
  cargar(): void {
    this.cargando = true;
    this.http.get<Api<Empleado[]>>(`${environment.apiUrl}/rrhh/empleados`, { params: this.q ? { q: this.q } : {} }).subscribe({
      next: r => { this.empleados = r.data; this.cargarRegistros(); }, error: e => { this.mensaje = e?.error?.message || 'No se pudo cargar el personal.'; this.cargando = false; }
    });
  }
  private cargarRegistros(): void {
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/contratos`).subscribe(r => this.contratos = r.data);
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/asistencias`).subscribe(r => this.asistencias = r.data);
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/vacaciones`).subscribe({ next: r => { this.vacaciones = r.data; this.cargando = false; }, error: () => this.cargando = false });
  }
  nuevo(): void {
    const base = { personal: { codigo: '', nombres: '', apellidos: '', ci: '', cargo: '', servicio: '', fechaIngreso: this.hoy }, contratos: { empleadoId: '', tipo: 'Plazo fijo', fechaInicio: this.hoy, fechaFin: '', salario: '' }, asistencia: { empleadoId: '', fecha: this.hoy, horaEntrada: '08:00', horaSalida: '', observaciones: '' }, vacaciones: { empleadoId: '', fechaInicio: this.hoy, fechaFin: this.hoy, motivo: '' } };
    this.editandoId = null;
    this.formulario = { ...base[this.seccion] };
  }
  editar(e: Empleado): void { this.seccion = 'personal'; this.editandoId = e.id; this.formulario = { ...e, fechaIngreso: e.fechaIngreso?.slice(0, 10) }; }
  cancelar(): void { this.formulario = null; this.editandoId = null; }
  guardar(): void {
    const endpoint: Record<string, string> = { personal: 'empleados', contratos: 'contratos', asistencia: 'asistencias', vacaciones: 'vacaciones' };
    const method = this.seccion === 'personal' && this.editandoId ? 'put' : 'post';
    const url = this.seccion === 'personal' && this.editandoId ? `${environment.apiUrl}/rrhh/empleados/${this.editandoId}` : `${environment.apiUrl}/rrhh/${endpoint[this.seccion]}`;
    this.http.request<Api<any>>(method, url, { body: this.formulario }).subscribe({
      next: () => { this.formulario = null; this.editandoId = null; this.mensaje = 'Registro guardado.'; this.cargar(); },
      error: e => this.mensaje = e?.error?.message || 'No se pudo guardar. Revisa los datos.'
    });
  }
  resolver(id: number, estado: 'aprobada' | 'rechazada'): void {
    this.http.put(`${environment.apiUrl}/rrhh/vacaciones/${id}`, { estado }).subscribe({ next: () => this.cargar(), error: e => this.mensaje = e?.error?.message || 'No se pudo actualizar la solicitud.' });
  }
  cambiar(seccion: string): void { this.seccion = seccion as any; this.formulario = null; this.mensaje = ''; this.q = ''; this.cargar(); }
  nombre(e: any): string { return `${e?.nombres ?? ''} ${e?.apellidos ?? ''}`.trim(); }
  private filtrar<T>(lista: T[], texto: string, valor: (fila: T) => string): T[] {
    const busqueda = this.normalizar(texto);
    return busqueda ? lista.filter(fila => this.normalizar(valor(fila)).includes(busqueda)) : lista;
  }
  private normalizar(valor: string): string { return String(valor ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim(); }
  abrirSelectorEmpleado(): void {
    this.selectorEmpleadoAbierto = !this.selectorEmpleadoAbierto;
    this.qEmpleadoSelector = '';
    if (this.selectorEmpleadoAbierto && this.q) { this.q = ''; this.cargar(); }
  }
  seleccionarEmpleado(e: Empleado): void { this.formulario.empleadoId = e.id; this.selectorEmpleadoAbierto = false; this.qEmpleadoSelector = ''; }
  empleadoElegido(): Empleado | undefined { return this.empleados.find(e => Number(e.id) === Number(this.formulario?.empleadoId)); }
}
