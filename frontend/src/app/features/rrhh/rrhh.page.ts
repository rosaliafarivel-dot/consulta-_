import { Component, OnInit } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { environment } from '../../../environments/environment';
import { AlertController } from '@ionic/angular';
import { AuthService } from '../../core/services/auth.service';

type Empleado = {
  id: number; codigo: string; nombres: string; apellidos: string; ci: string;
  cargo: string; servicio: string; estado: string; fechaIngreso: string;
  regional?: { nombre: string } | null; modalidadId?: number | null;
  modalidad?: string | null; numeroContrato?: string | null; numeroItem?: string | null; monto?: number | null;
  saldosVacacion?: { diasAsignados: number; diasUsados: number }[];
};
type Api<T> = { data: T };
type SeccionRrhh = 'inicio' | 'personal' | 'contratos' | 'expedientes' | 'licencias' | 'cit' | 'adendas' | 'informes' | 'declaraciones' | 'asistencia' | 'vacaciones' | 'configuracion' | 'consultoria';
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
  fichaEmpleado: any = null;
  accionEmpleadoId: number | null = null;
  mesActivo: number | null = null;
  registroDetalle: any = null;
  guardando = false;
  busquedaTabla = '';
  filtroEstado = '';
  filtroModalidad = '';
  filtroRegimen = '';
  filtroMes = '';
  filtroGestion = '';
  paginaTabla = 1;
  licenciasAbiertas = false;
  resumenConsultoria = { adendas: 0, informes: 0 };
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

  constructor(private http: HttpClient, private route: ActivatedRoute, private alertCtrl: AlertController, private router: Router, private auth: AuthService) {}
  get puedeGestionarCuentas(): boolean { return this.auth.obtenerRolActual()?.rls_codigo === 'admin'; }
  ngOnInit(): void {
    this.route.queryParamMap.subscribe(params => {
      const seccion = params.get('seccion') as SeccionRrhh | null;
      if (seccion && ['inicio', 'personal', 'contratos', 'expedientes', 'licencias', 'cit', 'adendas', 'informes', 'declaraciones', 'asistencia', 'vacaciones', 'configuracion', 'consultoria'].includes(seccion)) {
        this.seccion = seccion;
      } else this.seccion = 'inicio';
      this.formulario = null;
      this.limpiarFiltros(); this.licenciasAbiertas = false;
      this.cargar();
    });
  }
  cargar(): void {
    this.paginasLista = { declaraciones: 1, asistencia: 1, vacaciones: 1 };
    this.cargando = true;
    this.http.get<Api<Empleado[] | { items: Empleado[]; total: number }>>(`${environment.apiUrl}/rrhh/empleados`, { params: { limit: '100' } }).pipe(
      switchMap(r => {
        if (Array.isArray(r.data)) return of(r.data);
        const primero = r.data;
        const paginas = Math.ceil(primero.total / 100);
        if (paginas <= 1) return of(primero.items);
        return forkJoin(Array.from({ length: paginas - 1 }, (_, i) => this.http.get<Api<{ items: Empleado[] }>>(`${environment.apiUrl}/rrhh/empleados`, { params: { limit: '100', page: String(i + 2) } })))
          .pipe(map(resto => resto.reduce((items, p) => items.concat(p.data.items), primero.items)));
      })
    ).subscribe({
      next: r => {
        this.empleados = r;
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
    if (this.seccion === 'consultoria') {
      forkJoin([this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/adendas`), this.http.get<Api<any[]>>(`${environment.apiUrl}/rrhh/consultoria/informes`)]).subscribe({
        next: ([a, i]) => this.resumenConsultoria = { adendas: a.data.length, informes: i.data.length },
        error: e => this.mensaje = this.errorApi(e, 'No se pudo cargar el resumen de consultoría.')
      });
      return;
    }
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
    this.mensaje = ''; this.selectorEmpleadoAbierto = false;
    const base: Record<Exclude<SeccionRrhh, 'configuracion' | 'inicio' | 'consultoria'>, any> = {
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
    if (this.seccion === 'configuracion' || this.seccion === 'inicio' || this.seccion === 'consultoria') return;
    this.editandoId = null;
    this.formulario = { ...base[this.seccion] };
  }
  filtrarContratos(modalidad: string): void { this.filtroContratoModalidad = modalidad; this.paginaContratos = 1; }
  reiniciarPaginaContratos(): void { this.paginaContratos = 1; }
  cambiarPaginaContratos(delta: number): void { this.paginaContratos = Math.min(this.totalPaginasContratos, Math.max(1, this.paginaContratos + delta)); }
  verExpedientes(modalidad: string): void { this.filtroExpedienteModalidad = modalidad; }
  nuevaLicencia(): void { this.licenciasAbiertas = true; this.paginaTabla = 1; }
  editar(e: Empleado): void {
    this.accionEmpleadoId = e.id;
    this.http.get<Api<any>>(`${environment.apiUrl}/rrhh/empleados/${e.id}`).subscribe({
      next: r => {
        const empleado = r.data;
        this.accionEmpleadoId = null;
        this.fichaEmpleado = null;
        this.seccion = 'personal'; this.editandoId = empleado.id;
        this.formulario = {
          ...empleado,
          fechaIngreso: empleado.fechaIngreso?.slice(0, 10),
          fechaNacimiento: empleado.fechaNacimiento?.slice(0, 10),
          regionalId: empleado.regionalId ?? '', tipoContratoId: empleado.tipoContratoId ?? '',
          monto: empleado.monto ?? '',
          modalidad: this.modalidadCanonica(empleado),
        };
      },
      error: err => { this.accionEmpleadoId = null; this.mensaje = this.errorApi(err, 'No se pudo abrir el empleado.'); }
    });
  }
  verFicha(e: Empleado): void {
    this.accionEmpleadoId = e.id;
    this.http.get<Api<any>>(`${environment.apiUrl}/rrhh/empleados/${e.id}`).subscribe({
      next: r => { this.fichaEmpleado = r.data; this.accionEmpleadoId = null; },
      error: err => { this.accionEmpleadoId = null; this.mensaje = this.errorApi(err, 'No se pudo cargar la ficha.'); }
    });
  }
  async cambiarEstadoEmpleado(e: Empleado): Promise<void> {
    const activar = e.estado !== 'activo';
    const accion = activar ? 'reactivar' : 'dar de baja';
    const alerta = await this.alertCtrl.create({
      header: activar ? 'Reactivar empleado' : 'Dar de baja al empleado',
      message: `¿Desea ${accion} a ${this.nombre(e)}? Se conservará su historial.`,
      buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: activar ? 'Reactivar' : 'Dar de baja', role: 'confirm' }]
    });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role !== 'confirm') return;
    this.accionEmpleadoId = e.id;
    this.http.put<Api<Empleado>>(`${environment.apiUrl}/rrhh/empleados/${e.id}`, { estado: activar ? 'activo' : 'inactivo' }).subscribe({
      next: () => { this.accionEmpleadoId = null; if (this.editandoId === e.id) this.cancelar(); this.mensaje = activar ? 'Empleado reactivado.' : 'Empleado dado de baja.'; this.cargar(); },
      error: err => { this.accionEmpleadoId = null; this.mensaje = this.errorApi(err, `No se pudo ${accion} al empleado.`); }
    });
  }
  cancelar(): void { if (this.guardando) return; this.formulario = null; this.editandoId = null; this.selectorEmpleadoAbierto = false; }
  guardar(): void {
    if (this.guardando || !this.formulario) return;
    this.guardando = true;
    const endpoint: Record<string, string> = { personal: 'empleados', contratos: 'contratos', asistencia: 'asistencias', vacaciones: 'vacaciones', expedientes: 'expedientes', licencias: 'licencias', cit: 'cit', adendas: 'adendas', informes: 'consultoria/informes', declaraciones: 'declaraciones-juradas' };
    const method = this.seccion === 'personal' && this.editandoId ? 'put' : 'post';
    const url = this.seccion === 'personal' && this.editandoId ? `${environment.apiUrl}/rrhh/empleados/${this.editandoId}` : `${environment.apiUrl}/rrhh/${endpoint[this.seccion]}`;
    this.http.request<Api<any>>(method, url, { body: this.formulario }).subscribe({
      next: () => { this.guardando = false; this.formulario = null; this.editandoId = null; this.mensaje = 'Registro guardado.'; this.cargar(); },
      error: e => { this.guardando = false; this.mensaje = this.errorApi(e, 'No se pudo guardar. Revisa los datos.'); }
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
    return ({ inicio: 'Panel de Recursos Humanos', personal: 'Nómina de personal', contratos: 'Gestión y control de contratos', expedientes: 'File y contrataciones', licencias: 'Gestión de licencias y vacaciones', cit: 'Bajas médicas y certificados de incapacidad temporal', adendas: 'Adendas de consultoría', informes: 'Verificación de informes de consultoría', declaraciones: 'Declaraciones juradas', asistencia: 'Control de asistencia', vacaciones: 'Vacaciones anuales', configuracion: 'Configuración de Recursos Humanos', consultoria: 'Consultoría en línea' } as Record<SeccionRrhh, string>)[this.seccion];
  }
  get maxContrataciones(): number { const max = Math.max(1, ...(this.dashboard?.contratacionesPorMes || []).map((x: any) => x.total)); return Math.ceil(max / 4) * 4; }
  get marcasGrafico(): number[] { return [0, 1, 2, 3, 4].map(n => this.maxContrataciones * n / 4); }
  get totalContrataciones(): number { return (this.dashboard?.contratacionesPorMes || []).reduce((total: number, x: any) => total + x.total, 0); }
  readonly meses = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic'];
  get areaGrafico(): string { return `52,192 ${this.puntosGrafico} 1130,192`; }
  porcentajeMes(valor: number): number { return Math.max(4, Math.round((valor / this.maxContrataciones) * 100)); }
  cambiarGestion(gestion: number): void { this.gestionSeleccionada = Number(gestion); this.dashboard = null; this.cargando = true; this.cargarAvanzado(); }
  xMes(indice: number): number { return 52 + (indice * 1078 / 11); }
  yMes(total: number): number { return 192 - ((total / this.maxContrataciones) * 145); }
  get puntosGrafico(): string { return (this.dashboard?.contratacionesPorMes || []).map((dato: any, indice: number) => `${this.xMes(indice)},${this.yMes(dato.total)}`).join(' '); }
  cambiar(seccion: string): void { void this.router.navigate([], { relativeTo: this.route, queryParams: { seccion } }); }
  nombre(e: any): string { return `${e?.nombres ?? ''} ${e?.apellidos ?? ''}`.trim(); }
  modalidadEmpleado(e: Empleado): string {
    const modalidad = this.modalidadCanonica(e);
    return modalidad === 'CONSULTORIA' ? 'CONSULTOR' : modalidad === 'ITEM' ? 'ÍTEM' : modalidad || '—';
  }
  modalidadContrato(contrato: any): string {
    const modalidad = this.modalidadCanonica(contrato?.empleado || {}, contrato);
    return modalidad === 'CONSULTORIA' ? 'CONSULTOR' : modalidad || 'SIN DEFINIR';
  }
  private modalidadCanonica(e: any, contrato: any = {}): string {
    for (const valor of [contrato.modalidad, contrato.tipo, e.modalidad, e.modalidadId, e.tipoContrato?.nombre]) {
      const v = this.normalizar(String(valor ?? '')).toUpperCase();
      if (v === '3' || /CONSULT|EN LINEA|PRODUCTO/.test(v)) return 'CONSULTORIA';
      if (v === '1' || /ITEM|INDEFIN|PERMANENTE/.test(v)) return 'ITEM';
      if (v === '2' || /EVENTUAL|PLAZO|LABORAL/.test(v)) return 'EVENTUAL';
    }
    const numero = String(contrato.numero || e.numeroContrato || '').toUpperCase();
    return /^CON[-/]/.test(numero) ? 'CONSULTORIA' : /^LAB[-/]/.test(numero) ? 'EVENTUAL' : e.numeroItem ? 'ITEM' : '';
  }
  private errorApi(err: any, alternativa: string): string { return err?.error?.error?.message || err?.error?.message || alternativa; }
  get iconoSeccion(): string {
    return ({ inicio: 'grid-outline', personal: 'people-outline', contratos: 'document-text-outline', expedientes: 'folder-open-outline', licencias: 'calendar-outline', cit: 'medkit-outline', adendas: 'document-attach-outline', informes: 'shield-checkmark-outline', declaraciones: 'ribbon-outline', asistencia: 'time-outline', vacaciones: 'sunny-outline', configuracion: 'settings-outline', consultoria: 'briefcase-outline' })[this.seccion];
  }
  get descripcionSeccion(): string {
    return ({ inicio: 'Indicadores de personal y seguimiento de la gestión.', personal: 'Personal por ítem, laboral eventual y consultoría en un solo padrón.', contratos: 'Consulte vigencias, montos y modalidad contractual de cada funcionario.', expedientes: 'Expedientes organizados por modalidad de contratación.', licencias: 'Seleccione el trámite que necesita gestionar.', cit: 'Reposos médicos, contingencias y recepción física de certificados.', adendas: 'Ampliaciones de plazo y montos de contratos de consultoría.', informes: 'Revisión de los documentos y honorarios de cada período.', declaraciones: 'Seguimiento de fechas de presentación y entrega por gestión.', asistencia: 'Entradas, salidas y observaciones del personal.', vacaciones: 'Solicitudes, días disponibles y aprobación de descansos.', configuracion: 'Catálogos y parámetros institucionales compartidos.', consultoria: 'Contratos, adendas e informes mensuales de consultores en línea.' })[this.seccion];
  }
  get textoNuevo(): string { return ({ personal: 'Nuevo funcionario', contratos: 'Registrar contrato', cit: 'Registrar CIT', adendas: 'Nueva adenda', informes: 'Registrar informe', declaraciones: 'Programar declaración', asistencia: 'Registrar asistencia', vacaciones: 'Solicitar vacaciones', licencias: 'Registrar licencia', expedientes: 'Nuevo expediente' } as any)[this.seccion] || 'Nuevo registro'; }
  get tituloModal(): string { return this.seccion === 'personal' && this.editandoId ? 'Editar datos del funcionario' : this.textoNuevo; }
  get mostrarListado(): boolean {
    return !['inicio', 'configuracion', 'consultoria'].includes(this.seccion)
      && (this.seccion !== 'licencias' || this.licenciasAbiertas)
      && (this.seccion !== 'expedientes' || this.filtroExpedienteModalidad !== 'TODOS');
  }
  private get datosActuales(): any[] {
    if (this.seccion === 'personal') return this.empleados;
    if (this.seccion === 'contratos') return this.contratosFiltrados;
    if (this.seccion === 'asistencia') return this.asistencias;
    if (this.seccion === 'vacaciones') return this.vacaciones;
    if (this.seccion === 'expedientes') return this.expedientesFiltrados;
    return this.registrosAvanzados;
  }
  get estadosTabla(): string[] { return [...new Set(this.datosActuales.map(r => String(r.estado || '')).filter(Boolean))].sort(); }
  get gestionesTabla(): number[] { return [...new Set(this.datosActuales.map(r => Number(r.gestion)).filter(Boolean))].sort((a, b) => b - a); }
  get registrosFiltrados(): any[] {
    const buscados = this.filtrar(this.datosActuales, this.busquedaTabla, r => {
      const e = this.seccion === 'personal' ? r : r.empleado;
      return `${this.nombre(e)} ${e?.ci || ''} ${e?.cargo || ''} ${e?.servicio || ''} ${r.numero || r.codigo || ''} ${r.motivo || r.observacion || ''} ${r.fecha || ''} ${r.diagnostico || ''}`;
    });
    return buscados.filter(r => {
      const e = this.seccion === 'personal' ? r : r.empleado;
      return (!this.filtroEstado || r.estado === this.filtroEstado)
        && (!this.filtroModalidad || this.modalidadCanonica(e || {}) === this.filtroModalidad)
        && (!this.filtroRegimen || r.regimen === this.filtroRegimen)
        && (!this.filtroGestion || String(r.gestion) === String(this.filtroGestion))
        && (!this.filtroMes || Number(String(e?.fechaNacimiento || '').slice(5, 7)) === Number(this.filtroMes));
    });
  }
  get paginacionActual(): { total: number; pagina: number; paginas: number; inicio: number; fin: number } {
    const total = this.registrosFiltrados.length, paginas = Math.max(1, Math.ceil(total / 10)), pagina = Math.min(Math.max(this.paginaTabla, 1), paginas);
    return { total, pagina, paginas, inicio: total ? (pagina - 1) * 10 + 1 : 0, fin: Math.min(pagina * 10, total) };
  }
  get filasActuales(): any[] { const p = this.paginacionActual; return this.registrosFiltrados.slice((p.pagina - 1) * 10, p.pagina * 10); }
  paginaActual(delta: number): void { const p = this.paginacionActual; this.paginaTabla = Math.min(p.paginas, Math.max(1, p.pagina + delta)); }
  filtrarTabla(): void { this.paginaTabla = 1; }
  limpiarFiltros(): void { this.busquedaTabla = ''; this.filtroEstado = ''; this.filtroModalidad = ''; this.filtroRegimen = ''; this.filtroMes = ''; this.filtroGestion = ''; this.paginaTabla = 1; }
  saldoEmpleado(e: Empleado): string { const s = e.saldosVacacion?.[0]; return s ? `${s.diasAsignados - s.diasUsados} días` : 'Sin saldo registrado'; }
  iniciales(e: any): string { return `${e?.nombres?.[0] || ''}${e?.apellidos?.[0] || ''}`.toUpperCase(); }
  etiquetaEstado(valor: string): string { return String(valor || 'Sin estado').replace(/_/g, ' ').toLowerCase(); }
  tonoEstado(valor: string): string {
    const v = String(valor).toUpperCase();
    return /ANUL|RECHAZ|INACTIV/.test(v) ? 'danger' : /PENDIENTE|BORRADOR|REVISION/.test(v) ? 'warning' : /APROBAD|VIGENTE|ACTIV|PRESENTADO|RECIBIDO|COMPLET/.test(v) ? 'success' : 'medium';
  }
  get columnasTramite(): { clave: string; titulo: string }[] {
    const pares: Record<string, string[][]> = {
      contratos: [['numero','N° contrato'], ['modalidad','Modalidad'], ['fechaInicio','Inicio'], ['fechaFin','Fin'], ['salario','Monto mensual']],
      cit: [['numero','N° CIT'], ['reposo','Período de reposo'], ['dias','Días'], ['diagnostico','Diagnóstico / contingencia'], ['centroMedico','Centro médico'], ['recepcionFisica','Recepción física']],
      adendas: [['numero','N° adenda'], ['contrato','Contrato de origen'], ['reposo','Ampliación de plazo'], ['montoAjustado','Monto ajustado']],
      declaraciones: [['cumpleanos','Cumpleaños'], ['cargo','Cargo / unidad'], ['regimen','Régimen'], ['gestion','Gestión'], ['fechaLimite','Fecha programada'], ['fechaEntrega','Entrega RR.HH.']],
      informes: [['periodo','Período'], ['honorarios','Honorarios'], ['documentos','Documentos registrados']],
      asistencia: [['fecha','Fecha'], ['servicio','Servicio / unidad'], ['horaEntrada','Entrada'], ['horaSalida','Salida'], ['observaciones','Observaciones']],
      vacaciones: [['reposo','Fechas'], ['diasSolicitados','Días'], ['saldo','Saldo disponible'], ['motivo','Motivo']],
      licencias: [['tipoPermiso','Tipo de licencia'], ['reposo','Período'], ['dias','Días'], ['motivo','Motivo'], ['recibidoFisico','Recepción física']],
      expedientes: [['codigo','Código'], ['modalidad','Modalidad'], ['etapa','Etapa'], ['observacion','Observación']],
    };
    return (pares[this.seccion] || []).map(([clave, titulo]) => ({ clave, titulo }));
  }
  fechaTexto(valor: any): string { return valor ? new Intl.DateTimeFormat('es-BO', { timeZone: 'UTC' }).format(new Date(valor)) : '—'; }
  valorTramite(r: any, clave: string): string {
    if (['fechaInicio','fechaFin','fecha','fechaLimite','fechaEntrega'].includes(clave)) return this.fechaTexto(r[clave]);
    if (clave === 'reposo') return `${this.fechaTexto(r.fechaInicio)} – ${this.fechaTexto(r.fechaFin)}`;
    if (clave === 'cumpleanos') return this.fechaTexto(r.empleado?.fechaNacimiento);
    if (clave === 'periodo') return r.periodo ? new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(r.periodo)) : '—';
    if (['salario','montoAjustado','honorarios'].includes(clave)) return r[clave] != null ? `Bs. ${Number(r[clave]).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}` : '—';
    if (clave === 'horaEntrada' || clave === 'horaSalida') return r[clave] ? String(r[clave]).slice(11,16) : '—';
    if (clave === 'contrato') return r.contrato?.numero || 'Sin vincular';
    if (clave === 'tipoPermiso') return r.tipoPermiso?.nombre || 'Sin clasificar';
    if (clave === 'cargo' || clave === 'servicio') return r.empleado?.[clave] || '—';
    if (clave === 'recibidoFisico') return r.recibidoFisico ? 'RECIBIDO' : 'PENDIENTE';
    if (clave === 'modalidad') return this.seccion === 'contratos' ? this.modalidadContrato(r) : r.modalidad;
    if (clave === 'documentos') return `${Array.isArray(r.documentos) ? r.documentos.length : 0} documento(s)`;
    if (clave === 'saldo') { const s = r.empleado?.saldosVacacion?.[0]; return s ? String(s.diasAsignados - s.diasUsados) : '—'; }
    return r[clave] == null || r[clave] === '' ? '—' : String(r[clave]).replace(/_/g, ' ');
  }
  get indicadoresTramite(): { etiqueta: string; valor: number; icono: string }[] {
    const lista = this.registrosAvanzados;
    if (this.seccion === 'adendas') return [
      { etiqueta: 'Total de adendas', valor: lista.length, icono: 'documents-outline' },
      { etiqueta: 'Vigentes', valor: lista.filter(r => r.estado === 'VIGENTE').length, icono: 'checkmark-circle-outline' },
      { etiqueta: 'Concluidas / cerradas', valor: lista.filter(r => ['CONCLUIDA','CERRADA','FINALIZADA'].includes(r.estado)).length, icono: 'archive-outline' },
      { etiqueta: 'Consultores con adenda', valor: new Set(lista.map(r => r.empleadoId)).size, icono: 'people-outline' },
    ];
    return [];
  }
  async confirmarTramite(r: any, estado: string): Promise<void> {
    const alerta = await this.alertCtrl.create({ header: 'Confirmar actualización', message: `Se registrará el estado ${this.etiquetaEstado(estado)} para ${this.nombre(r.empleado)}.`, buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Confirmar', role: 'confirm' }] });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role !== 'confirm') return;
    if (this.seccion === 'vacaciones') this.resolver(r.id, estado as 'aprobada' | 'rechazada');
    else this.resolverAvanzado(r.id, estado);
  }
  async recibirDocumento(r: any): Promise<void> {
    const esCit = this.seccion === 'cit';
    const alerta = await this.alertCtrl.create({ header: 'Recepción física', message: '¿Confirma que recibió el documento original en Recursos Humanos?', buttons: [{ text: 'Cancelar', role: 'cancel' }, { text: 'Sí, recibido', role: 'confirm' }] });
    await alerta.present(); if ((await alerta.onDidDismiss()).role !== 'confirm') return;
    this.http.put(`${environment.apiUrl}/rrhh/${esCit ? 'cit' : 'licencias'}/${r.id}/estado`, { estado: r.estado, ...(esCit ? { recepcionFisica: 'RECIBIDO' } : { recibidoFisico: true }) }).subscribe({ next: () => { this.mensaje = 'Recepción registrada.'; this.cargar(); }, error: e => this.mensaje = this.errorApi(e, 'No se pudo registrar la recepción.') });
  }
  documentosInforme(r: any): any[] { return Array.isArray(r?.documentos) ? r.documentos : []; }
  nombreDocumento(d: any): string { const nombre = typeof d === 'string' ? d : d?.nombre || d?.nombreOriginal || d?.tipo || d?.titulo || 'Documento registrado'; return String(nombre).split(/[\\/]/).pop() || 'Documento registrado'; }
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
