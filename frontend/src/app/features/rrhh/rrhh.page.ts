import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

type Empleado = {
  id: number; codigo: string; nombres: string; apellidos: string; ci: string;
  cargo: string; servicio: string; estado: string; fechaIngreso: string;
  regional?: { nombre: string } | null; modalidadId?: number | null;
  modalidad?: string | null; numeroContrato?: string | null; numeroItem?: string | null; monto?: number | null;
};
type Api<T> = { data: T };
type SeccionRrhh = 'inicio' | 'personal' | 'contratos' | 'expedientes' | 'licencias' | 'cit' | 'adendas' | 'informes' | 'declaraciones' | 'asistencia' | 'vacaciones' | 'configuracion';
type TipoCatalogo = 'regionales' | 'tiposContrato' | 'tiposPermiso' | 'tiposDocumento';
type ListaPaginada = 'declaraciones' | 'asistencia' | 'vacaciones';

@Component({ selector: 'app-rrhh', templateUrl: './rrhh.page.html', styleUrls: ['./rrhh.page.scss'], standalone: false })
export class RrhhPage implements OnInit {
  seccion: SeccionRrhh = 'inicio';
  empleados: Empleado[] = [];
  contratos: any[] = [];
  asistencias: any[] = [];
  vacaciones: any[] = [];
  registrosAvanzados: any[] = [];
  dashboard: any = null;
  gestionSeleccionada = new Date().getFullYear();
  q = '';
  qContrato = '';
  filtroContratoModalidad = 'TODOS';
  paginaContratos = 1;
  readonly porPaginaContratos = 10;
  readonly porPaginaLista = 10;
  paginasLista: Record<ListaPaginada, number> = { declaraciones: 1, asistencia: 1, vacaciones: 1 };
  filtroExpedienteModalidad = 'TODOS';
  qAsistencia = '';
  qVacaciones = '';
  qEmpleadoSelector = '';
  selectorEmpleadoAbierto = false;
  cargando = false;
  mensaje = '';
  formulario: any = null;
  editandoId: number | null = null;
  hoy = new Date().toISOString().slice(0, 10);
  catalogos: any = { regionales: [], tiposContrato: [], tiposPermiso: [], tiposDocumento: [], configuracionAsistencia: null };
  feriados: any[] = [];
  tipoCatalogo: TipoCatalogo = 'regionales';
  formularioCatalogo: any = this.nuevoCatalogo();
  formularioFeriado: any = { fecha: this.hoy, descripcion: '', tipo: 'nacional', regionalId: '' };
  configuracionAsistencia: any = { horaEntrada: '08:00', horaSalida: '16:00', minutosTolerancia: 0 };
  mostrandoCatalogo = false;
  mostrandoFeriado = false;

  get contratosFiltrados(): any[] {
    const filtrados = this.filtrar(this.contratos, this.qContrato, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.tipo} ${x.numero ?? ''} ${x.estado} ${this.modalidadContrato(x)}`);
    return this.filtroContratoModalidad === 'TODOS' ? filtrados : filtrados.filter(x => this.modalidadContrato(x) === this.filtroContratoModalidad);
  }
  get totalPaginasContratos(): number { return Math.max(1, Math.ceil(this.contratosFiltrados.length / this.porPaginaContratos)); }
  get contratosPaginados(): any[] {
    const pagina = Math.min(this.paginaContratos, this.totalPaginasContratos);
    const inicio = (pagina - 1) * this.porPaginaContratos;
    return this.contratosFiltrados.slice(inicio, inicio + this.porPaginaContratos);
  }
  get inicioContratoMostrado(): number { return this.contratosFiltrados.length ? ((this.paginaContratos - 1) * this.porPaginaContratos) + 1 : 0; }
  get finContratoMostrado(): number { return Math.min(this.paginaContratos * this.porPaginaContratos, this.contratosFiltrados.length); }
  get resumenContratos(): { modalidad: string; etiqueta: string; total: number; icono: string; color: string }[] {
    const tipos = [
      { modalidad: 'ITEM', etiqueta: 'Personal por ítem', icono: 'person-circle-outline', color: 'success' },
      { modalidad: 'EVENTUAL', etiqueta: 'Laboral eventual', icono: 'briefcase-outline', color: 'primary' },
      { modalidad: 'CONSULTOR', etiqueta: 'Consultores', icono: 'document-text-outline', color: 'warning' },
    ];
    return tipos.map(tipo => ({ ...tipo, total: this.contratos.filter(c => this.modalidadContrato(c) === tipo.modalidad).length }));
  }
  get expedientesFiltrados(): any[] {
    return this.filtroExpedienteModalidad === 'TODOS' ? this.registrosAvanzados : this.registrosAvanzados.filter(x => String(x.modalidad || '').toUpperCase() === this.filtroExpedienteModalidad);
  }
  get resumenExpedientes(): { modalidad: string; etiqueta: string; descripcion: string; icono: string; total: number }[] {
    return [
      { modalidad: 'ITEM', etiqueta: 'Personal por ítem', descripcion: 'Personal contratado bajo modalidad ÍTEM.', icono: 'id-card-outline' },
      { modalidad: 'EVENTUAL', etiqueta: 'Laboral eventual', descripcion: 'Personal contratado a plazo o modalidad eventual.', icono: 'briefcase-outline' },
      { modalidad: 'CONSULTORIA', etiqueta: 'Consultores', descripcion: 'Personal contratado por consultoría en línea.', icono: 'document-text-outline' },
    ].map(tipo => ({ ...tipo, total: this.registrosAvanzados.filter(x => String(x.modalidad || '').toUpperCase() === tipo.modalidad).length }));
  }
  get licenciasPendientes(): number { return this.registrosAvanzados.filter(x => ['PENDIENTE', 'PENDIENTE_REVISION', 'REGISTRADA'].includes(String(x.estado || '').toUpperCase())).length; }
  get asistenciasFiltradas(): any[] { return this.filtrar(this.asistencias, this.qAsistencia, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.empleado?.servicio ?? ''} ${x.fecha ?? ''} ${x.observaciones ?? ''}`); }
  get vacacionesFiltradas(): any[] { return this.filtrar(this.vacaciones, this.qVacaciones, (x) => `${this.nombre(x.empleado)} ${x.empleado?.ci ?? ''} ${x.empleado?.servicio ?? ''} ${x.fechaInicio ?? ''} ${x.fechaFin ?? ''} ${x.motivo ?? ''} ${x.estado}`); }
  private datosLista(tipo: ListaPaginada): any[] {
    return tipo === 'asistencia' ? this.asistenciasFiltradas : tipo === 'vacaciones' ? this.vacacionesFiltradas : this.registrosAvanzados;
  }
  paginacionLista(tipo: ListaPaginada): { total: number; paginas: number; pagina: number; inicio: number; fin: number } {
    const total = this.datosLista(tipo).length;
    const paginas = Math.max(1, Math.ceil(total / this.porPaginaLista));
    const pagina = Math.min(paginas, Math.max(1, this.paginasLista[tipo]));
    return { total, paginas, pagina, inicio: total ? (pagina - 1) * this.porPaginaLista + 1 : 0, fin: Math.min(pagina * this.porPaginaLista, total) };
  }
  filasLista(tipo: ListaPaginada): any[] {
    const { pagina } = this.paginacionLista(tipo);
    const inicio = (pagina - 1) * this.porPaginaLista;
    return this.datosLista(tipo).slice(inicio, inicio + this.porPaginaLista);
  }
  cambiarPaginaLista(tipo: ListaPaginada, delta: number): void {
    const p = this.paginacionLista(tipo);
    this.paginasLista[tipo] = Math.min(p.paginas, Math.max(1, p.pagina + delta));
  }
  get empleadosParaSelector(): Empleado[] { return this.filtrar(this.empleados.filter(e => e.estado === 'activo'), this.qEmpleadoSelector, e => `${this.nombre(e)} ${e.ci} ${e.codigo} ${e.cargo} ${e.servicio}`); }

  constructor(private http: HttpClient, private route: ActivatedRoute) {}
  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      const seccion = params.get('seccion') as SeccionRrhh | null;
      if (seccion && ['inicio', 'personal', 'contratos', 'expedientes', 'licencias', 'cit', 'adendas', 'informes', 'declaraciones', 'asistencia', 'vacaciones', 'configuracion'].includes(seccion)) {
        this.seccion = seccion;
      }
      this.formulario = null;
      this.cargar();
    });
  }
  cargar(): void {
    this.paginasLista = { declaraciones: 1, asistencia: 1, vacaciones: 1 };
    this.cargando = true;
    this.http.get<Api<Empleado[] | { items: Empleado[] }>>(`${environment.apiUrl}/rrhh/empleados`, { params: this.q ? { q: this.q } : {} }).subscribe({
      next: r => {
        this.empleados = Array.isArray(r.data) ? r.data : r.data.items;
        this.cargarRegistros(); this.cargarFundaciones(); this.cargarAvanzado();
      }, error: e => { this.mensaje = e?.error?.message || 'No se pudo cargar el personal.'; this.cargando = false; }
    });
  }
  private cargarRegistros(): void {
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/contratos`).subscribe(r => { this.contratos = r.data; this.paginaContratos = 1; });
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/asistencias`).subscribe(r => this.asistencias = r.data);
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/vacaciones`).subscribe({ next: r => { this.vacaciones = r.data; this.cargando = false; }, error: () => this.cargando = false });
  }
  private cargarAvanzado(): void {
    const api: Partial<Record<SeccionRrhh, string>> = { expedientes: 'expedientes', licencias: 'licencias', cit: 'cit', adendas: 'adendas', informes: 'consultoria/informes', declaraciones: 'declaraciones-juradas' };
    if (this.seccion === 'inicio') {
      this.http.get<Api<any>>(`${environment.apiUrl}/rrhh/dashboard`, { params: { gestion: String(this.gestionSeleccionada) } }).subscribe({
        next: r => { this.dashboard = r.data; this.cargando = false; },
        error: e => { this.dashboard = null; this.mensaje = e?.error?.message || 'No se pudo cargar el tablero de Recursos Humanos.'; this.cargando = false; }
      });
      return;
    }
    const destino = api[this.seccion];
    if (!destino) return;
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/${destino}`).subscribe({
      next: r => { this.registrosAvanzados = r.data; this.cargando = false; },
      error: e => { this.mensaje = e?.error?.message || 'No se pudo cargar esta sección.'; this.cargando = false; }
    });
  }
  nuevo(): void {
    const base: Record<Exclude<SeccionRrhh, 'configuracion' | 'inicio'>, any> = {
      personal: { codigo: '', nombres: '', apellidos: '', ci: '', cargo: '', servicio: '', fechaIngreso: this.hoy, telefono: '', correo: '', direccion: '', localizacion: '', regionalId: '', tipoContratoId: '', numeroContrato: '', numeroItem: '', monto: '' },
      contratos: { empleadoId: '', tipo: 'Plazo fijo', fechaInicio: this.hoy, fechaFin: '', salario: '' },
      asistencia: { empleadoId: '', fecha: this.hoy, horaEntrada: '08:00', horaSalida: '', observaciones: '' },
      vacaciones: { empleadoId: '', fechaInicio: this.hoy, fechaFin: this.hoy, motivo: '' },
      expedientes: { empleadoId: '', codigo: '', modalidad: 'ITEM', etapa: 'RECEPCION', observacion: '' },
      licencias: { empleadoId: '', tipoPermisoId: '', fechaInicio: this.hoy, fechaFin: this.hoy, dias: '', motivo: '' },
      cit: { empleadoId: '', numero: '', fechaInicio: this.hoy, fechaFin: this.hoy, dias: '', diagnostico: '', contingencia: 'ENFERMEDAD_COMUN', centroMedico: '', observacion: '' },
      adendas: { empleadoId: '', contratoId: '', numero: '', fechaInicio: this.hoy, fechaFin: this.hoy, montoAjustado: '', observacion: '' },
      informes: { empleadoId: '', periodo: this.hoy.slice(0, 7), honorarios: '', observacion: '' },
      declaraciones: { empleadoId: '', gestion: new Date().getFullYear(), fechaLimite: '', regimen: 'ADMINISTRATIVO', observacion: '' }
    };
    if (this.seccion === 'configuracion' || this.seccion === 'inicio') return;
    this.editandoId = null;
    this.formulario = { ...base[this.seccion] };
  }
  filtrarContratos(modalidad: string): void { this.filtroContratoModalidad = modalidad; this.paginaContratos = 1; }
  reiniciarPaginaContratos(): void { this.paginaContratos = 1; }
  cambiarPaginaContratos(delta: number): void { this.paginaContratos = Math.min(this.totalPaginasContratos, Math.max(1, this.paginaContratos + delta)); }
  verExpedientes(modalidad: string): void { this.filtroExpedienteModalidad = modalidad; }
  nuevaLicencia(): void { this.seccion = 'licencias'; this.nuevo(); }
  editar(e: Empleado): void {
    this.http.get<Api<any>>(`${environment.apiUrl}/rrhh/empleados/${e.id}`).subscribe({
      next: r => {
        const empleado = r.data;
        this.seccion = 'personal'; this.editandoId = empleado.id;
        this.formulario = {
          ...empleado,
          fechaIngreso: empleado.fechaIngreso?.slice(0, 10),
          fechaNacimiento: empleado.fechaNacimiento?.slice(0, 10),
          regionalId: empleado.regionalId ?? '', tipoContratoId: empleado.tipoContratoId ?? '',
          monto: empleado.monto ?? '',
        };
      },
      error: err => this.mensaje = err?.error?.error?.message || 'No se pudo abrir la ficha del empleado.'
    });
  }
  verFicha(e: Empleado): void {
    // La ficha conserva todos los datos del funcionario; desde ahí también se
    // puede pasar directamente a edición si se requiere corregir algo.
    this.editar(e);
  }
  cambiarEstadoEmpleado(e: Empleado): void {
    const activar = e.estado !== 'activo';
    const accion = activar ? 'reactivar' : 'dar de baja';
    if (!confirm(`¿Desea ${accion} a ${this.nombre(e)}?`)) return;
    this.http.put<Api<Empleado>>(`${environment.apiUrl}/rrhh/empleados/${e.id}`, { estado: activar ? 'activo' : 'inactivo' }).subscribe({
      next: () => { this.mensaje = activar ? 'Empleado reactivado.' : 'Empleado dado de baja.'; this.cargar(); },
      error: err => this.mensaje = err?.error?.message || `No se pudo ${accion} al empleado.`
    });
  }
  cancelar(): void { this.formulario = null; this.editandoId = null; }
  guardar(): void {
    const endpoint: Record<string, string> = { personal: 'empleados', contratos: 'contratos', asistencia: 'asistencias', vacaciones: 'vacaciones', expedientes: 'expedientes', licencias: 'licencias', cit: 'cit', adendas: 'adendas', informes: 'consultoria/informes', declaraciones: 'declaraciones-juradas' };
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
  resolverAvanzado(id: number, estado: string): void {
    const endpoint: Partial<Record<SeccionRrhh, string>> = { expedientes: 'expedientes', licencias: 'licencias', cit: 'cit', adendas: 'adendas', informes: 'consultoria/informes', declaraciones: 'declaraciones-juradas' };
    const destino = endpoint[this.seccion];
    if (!destino) return;
    this.http.put(`${environment.apiUrl}/rrhh/${destino}/${id}/estado`, { estado }).subscribe({
      next: () => { this.mensaje = 'Estado actualizado.'; this.cargar(); },
      error: e => this.mensaje = e?.error?.message || 'No se pudo actualizar el estado.'
    });
  }
  get esAvanzado(): boolean { return ['expedientes', 'licencias', 'cit', 'adendas', 'informes', 'declaraciones'].includes(this.seccion); }
  get tituloSeccion(): string {
    return ({ inicio: 'Panel de Recursos Humanos', personal: 'Gestión de personal', contratos: 'Gestión de contratos', expedientes: 'File y contrataciones', licencias: 'Licencias y papeletas', cit: 'Bajas médicas e incapacidad temporal', adendas: 'Adendas de consultoría', informes: 'Informes de consultoría', declaraciones: 'Declaraciones juradas', asistencia: 'Asistencia', vacaciones: 'Vacaciones anuales', configuracion: 'Configuración' } as Record<SeccionRrhh, string>)[this.seccion];
  }
  get maxContrataciones(): number { return Math.max(1, ...(this.dashboard?.contratacionesPorMes || []).map((x: any) => x.total)); }
  porcentajeMes(valor: number): number { return Math.max(4, Math.round((valor / this.maxContrataciones) * 100)); }
  cambiarGestion(gestion: number): void { this.gestionSeleccionada = Number(gestion); this.dashboard = null; this.cargando = true; this.cargarAvanzado(); }
  xMes(indice: number): number { return 52 + (indice * 98); }
  yMes(total: number): number { return 192 - ((total / this.maxContrataciones) * 145); }
  get puntosGrafico(): string { return (this.dashboard?.contratacionesPorMes || []).map((dato: any, indice: number) => `${this.xMes(indice)},${this.yMes(dato.total)}`).join(' '); }
  cambiar(seccion: string): void { this.seccion = seccion as SeccionRrhh; this.formulario = null; this.mensaje = ''; this.q = ''; this.cargar(); }
  nombre(e: any): string { return `${e?.nombres ?? ''} ${e?.apellidos ?? ''}`.trim(); }
  modalidadEmpleado(e: Empleado): string {
    const modalidad = String(e.modalidad || '').trim().toUpperCase();
    if (modalidad) return modalidad === 'CONSULTORIA' ? 'CONSULTOR' : modalidad;
    if (e.numeroItem) return 'ÍTEM';
    if (e.numeroContrato) return 'EVENTUAL';
    return '—';
  }
  modalidadContrato(contrato: any): string {
    const valor = String(contrato?.empleado?.modalidad || contrato?.tipo || '').trim().toUpperCase();
    if (valor.includes('CONSULT')) return 'CONSULTOR';
    if (valor.includes('ITEM') || valor.includes('ÍTEM') || valor.includes('INDEFIN')) return 'ITEM';
    return 'EVENTUAL';
  }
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

  get tituloCatalogo(): string {
    return ({ regionales: 'Regionales', tiposContrato: 'Tipos de contrato', tiposPermiso: 'Tipos de permiso', tiposDocumento: 'Tipos de documento' } as Record<TipoCatalogo, string>)[this.tipoCatalogo];
  }
  get catalogoActual(): any[] { return this.catalogos?.[this.tipoCatalogo] || []; }

  cargarFundaciones(): void {
    this.http.get<Api<any>>(`${environment.apiUrl}/rrhh/catalogos`, { params: { incluirInactivos: 'true' } }).subscribe({
      next: r => {
        this.catalogos = r.data;
        const c = r.data?.configuracionAsistencia;
        if (c) this.configuracionAsistencia = { horaEntrada: this.hora(c.horaEntrada), horaSalida: this.hora(c.horaSalida), minutosTolerancia: c.minutosTolerancia };
      },
      error: () => { /* La pantalla operativa sigue disponible si el parche aún no fue migrado. */ }
    });
    this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/feriados`, { params: { gestion: String(new Date().getFullYear()), incluirInactivos: 'true' } }).subscribe({ next: r => this.feriados = r.data, error: () => this.feriados = [] });
  }

  abrirNuevoCatalogo(): void { this.formularioCatalogo = this.nuevoCatalogo(); this.mostrandoCatalogo = true; }
  cambiarTipoCatalogo(): void { this.formularioCatalogo = this.nuevoCatalogo(); }
  guardarCatalogo(): void {
    this.http.post<Api<any>>(`${environment.apiUrl}/rrhh/catalogos/${this.tipoCatalogo}`, this.formularioCatalogo).subscribe({
      next: () => { this.mostrandoCatalogo = false; this.mensaje = `${this.tituloCatalogo}: registro guardado.`; this.cargarFundaciones(); },
      error: e => this.mensaje = e?.error?.error?.message || e?.error?.message || 'No se pudo guardar el catálogo.'
    });
  }
  cambiarEstadoCatalogo(item: any): void {
    this.http.put<Api<any>>(`${environment.apiUrl}/rrhh/catalogos/${this.tipoCatalogo}/${item.id}`, { ...item, activo: !item.activo }).subscribe({
      next: () => this.cargarFundaciones(), error: e => this.mensaje = e?.error?.error?.message || 'No se pudo actualizar el registro.'
    });
  }
  guardarFeriado(): void {
    this.http.post<Api<any>>(`${environment.apiUrl}/rrhh/feriados`, this.formularioFeriado).subscribe({
      next: () => { this.mostrandoFeriado = false; this.formularioFeriado = { fecha: this.hoy, descripcion: '', tipo: 'nacional', regionalId: '' }; this.mensaje = 'Feriado registrado.'; this.cargarFundaciones(); },
      error: e => this.mensaje = e?.error?.error?.message || e?.error?.message || 'No se pudo registrar el feriado.'
    });
  }
  guardarConfiguracionAsistencia(): void {
    this.http.put<Api<any>>(`${environment.apiUrl}/rrhh/configuracion-asistencia`, this.configuracionAsistencia).subscribe({
      next: () => { this.mensaje = 'Horario de referencia actualizado.'; this.cargarFundaciones(); },
      error: e => this.mensaje = e?.error?.error?.message || e?.error?.message || 'No se pudo actualizar el horario.'
    });
  }
  private nuevoCatalogo(): any {
    if (this.tipoCatalogo === 'tiposContrato') return { codigo: '', nombre: '', duracionMeses: '', activo: true };
    if (this.tipoCatalogo === 'tiposPermiso') return { codigo: '', nombre: '', conGoceHaberes: true, descuentaVacacion: false, diasMaximos: '', activo: true };
    if (this.tipoCatalogo === 'tiposDocumento') return { codigo: '', nombre: '', obligatorio: false, activo: true };
    return { codigo: '', nombre: '', activo: true };
  }
  private hora(valor: string): string { return String(valor || '').match(/T(\d{2}:\d{2})|^(\d{2}:\d{2})/)?.[1] || String(valor || '').slice(0, 5) || '08:00'; }
}
