import { Component, OnInit } from '@angular/core';
import { forkJoin } from 'rxjs';
import { Ambulancia, PersonalAmbulancia, ServicioAmbulancia, TipoServicioAmbulancia } from '../../../core/models/ambulancia.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { AsignacionDisponible, SalidaVehiculo } from '../../../core/models/vehiculo.model';
import { AuthService } from '../../../core/services/auth.service';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { RastreoVehiculoService } from '../../../core/services/rastreo-vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_FLOTA = {
  slv_asignacion_id: null as number | null,
  slv_kilometraje_salida: null as number | null,
  slv_destino: '', slv_motivo: '', slv_unidad_solicitante: '', slv_nombre_autoriza: '',
  slv_vale_combustible: '', slv_litros_combustible: '' as string | number, slv_observaciones: ''
};

const FORM_AMBULANCIA = {
  ambulanciaId: null as number | null,
  personalId: null as number | null,
  tipoServicio: 'emergencia' as TipoServicioAmbulancia,
  paciente: '', ci: '', origen: '', destino: '', observaciones: ''
};

type TipoMovimiento = 'flota' | 'ambulancia';
type EstadoMovimiento = 'en_curso' | 'finalizada' | 'cancelado';
interface Movimiento {
  tipo: TipoMovimiento;
  placa: string;
  unidad: string;
  conductor?: string;
  detalle: string;
  ruta: string;
  fechaSalida: string;
  fechaRetorno: string | null;
  estado: EstadoMovimiento;
  kmSalida?: number;
  kmEntrada?: number | null;
  kmTotal?: number | null;
  salidaFlota?: SalidaVehiculo;
  servicioAmbulancia?: ServicioAmbulancia;
}

const ETIQUETAS_TIPO: Record<TipoServicioAmbulancia, string> = {
  emergencia: 'Emergencia', traslado_interhospitalario: 'Traslado interhospitalario',
  traslado_programado: 'Traslado programado', otro: 'Otro'
};

@Component({
  standalone: false,
  selector: 'app-vehiculos-salidas',
  templateUrl: './salidas.page.html',
  styleUrls: ['../vehiculos.shared.scss', './salidas.page.scss']
})
export class SalidasPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nueva' | 'nuevoServicio' = 'listado';

  salidas: SalidaVehiculo[] = [];
  serviciosAmbulancia: ServicioAmbulancia[] = [];
  filtroTipo: 'todos' | TipoMovimiento = 'todos';
  busquedaMovimientos = '';
  fechaDesde = '';
  fechaHasta = '';
  filtroResumen: '' | 'en_curso' | 'finalizada' | 'cancelado' = '';
  filasPorPagina = 50;
  paginaActual = 0;
  ordenPor: 'placa' | 'conductor' | 'fechaSalida' | 'kmTotal' = 'fechaSalida';
  ordenDireccion: 1 | -1 = -1;
  detalleMovimientoAbierto: string | null = null;

  asignaciones: AsignacionDisponible[] = [];
  ambulanciasDisponibles: Ambulancia[] = [];
  personalAmbulancia: PersonalAmbulancia[] = [];
  form = { ...FORM_FLOTA };
  formServicio = { ...FORM_AMBULANCIA };

  registrando: SalidaVehiculo | null = null;
  procesandoServicioId: number | null = null;
  formEntrada = { etv_kilometraje_entrada: null as number | null, etv_observaciones: '' };

  readonly tiposServicio: { valor: TipoServicioAmbulancia; etiqueta: string }[] = [
    { valor: 'emergencia', etiqueta: 'Emergencia' },
    { valor: 'traslado_interhospitalario', etiqueta: 'Traslado interhospitalario' },
    { valor: 'traslado_programado', etiqueta: 'Traslado programado' },
    { valor: 'otro', etiqueta: 'Otro' }
  ];

  constructor(
    private vehiculoService: VehiculoService,
    private ambulanciaService: AmbulanciaService,
    private authService: AuthService,
    private rastreo: RastreoVehiculoService,
    private toastService: ToastService
  ) {}

  get puedeGestionar(): boolean {
    return ['admin', 'transporte'].includes(this.authService.obtenerRolActual()?.rls_codigo ?? '');
  }

  get mostrarColumnaAcciones(): boolean {
    return this.puedeGestionar || this.movimientos.some(m => m.tipo === 'ambulancia');
  }

  get ambulanciaSeleccionada(): string {
    const a = this.ambulanciasDisponibles.find(x => x.amb_id === this.formServicio.ambulanciaId);
    return a ? `${a.amb_placa} · ${a.amb_marca} ${a.amb_modelo}` : '';
  }

  get personalSeleccionado(): string {
    const p = this.personalAmbulancia.find(x => x.pam_id === this.formServicio.personalId);
    return p ? `${p.pam_nombre} ${p.pam_apellido_paterno}` : '';
  }

  etiquetaTipoServicio(tipo: TipoServicioAmbulancia): string {
    return ETIQUETAS_TIPO[tipo];
  }

  get movimientos(): Movimiento[] {
    return this.movimientosBase
      .filter(m => !this.filtroResumen || (this.filtroResumen === 'finalizada' ? m.estado === 'finalizada' : m.estado === this.filtroResumen))
      .sort((a, b) => {
        const x = a[this.ordenPor];
        const y = b[this.ordenPor];
        if (x == null && y == null) return 0;
        if (x == null) return 1;
        if (y == null) return -1;
        const cmp = this.ordenPor === 'fechaSalida'
          ? new Date(x as string).getTime() - new Date(y as string).getTime()
          : typeof x === 'number' && typeof y === 'number'
            ? x - y
            : String(x).localeCompare(String(y), 'es');
        return cmp * this.ordenDireccion;
      });
  }

  private get movimientosOrigenFiltrado(): Movimiento[] {
    const query = this.busquedaMovimientos.trim().toLocaleLowerCase();
    const desde = this.fechaDesde ? new Date(`${this.fechaDesde}T00:00:00`) : null;
    const hasta = this.fechaHasta ? new Date(`${this.fechaHasta}T23:59:59`) : null;
    const base = [...this.todosLosMovimientos]
      .filter(m => this.filtroTipo === 'todos' || m.tipo === this.filtroTipo)
      .filter(m => {
        if (query && !`${m.placa} ${m.unidad} ${m.conductor ?? ''} ${m.detalle} ${m.ruta}`.toLocaleLowerCase().includes(query)) return false;
        const fecha = new Date(m.fechaSalida);
        return (!desde || fecha >= desde) && (!hasta || fecha <= hasta);
      });
    return base;
  }

  private get todosLosMovimientos(): Movimiento[] {
    const flota: Movimiento[] = this.salidas.map(s => ({
      tipo: 'flota', placa: s.veh_placa, unidad: `${s.veh_marca} ${s.veh_modelo}`,
      conductor: s.cnd_nombre_completo, detalle: s.slv_motivo, ruta: s.slv_destino, fechaSalida: s.slv_fecha_hora_salida,
      fechaRetorno: s.etv_fecha_hora_entrada,
      estado: s.slv_estado === 'en_curso' ? 'en_curso' : 'finalizada',
      kmSalida: s.slv_kilometraje_salida, kmEntrada: s.etv_kilometraje_entrada, kmTotal: s.slv_total_km, salidaFlota: s
    }));
    const ambulancias: Movimiento[] = this.serviciosAmbulancia.map(s => ({
      tipo: 'ambulancia', placa: s.sva_ambulancia_placa ?? '—', unidad: ETIQUETAS_TIPO[s.sva_tipo_servicio],
      detalle: `${s.sva_paciente}${s.sva_ci ? ` · CI ${s.sva_ci}` : ''}`,
      ruta: `${s.sva_origen} → ${s.sva_destino}`, fechaSalida: s.sva_fecha_salida,
      fechaRetorno: s.sva_fecha_llegada,
      estado: s.sva_estado === 'en_curso' ? 'en_curso' : s.sva_estado === 'cancelado' ? 'cancelado' : 'finalizada',
      servicioAmbulancia: s
    }));
    return [...flota, ...ambulancias];
  }

  get movimientosPagina(): Movimiento[] {
    const inicio = this.paginaActual * this.filasPorPagina;
    return this.movimientos.slice(inicio, inicio + this.filasPorPagina);
  }

  get paginasTotales(): number {
    return Math.max(1, Math.ceil(this.movimientos.length / this.filasPorPagina));
  }

  get movimientosBase(): Movimiento[] {
    return this.movimientosOrigenFiltrado;
  }

  get movimientosEnCurso(): number { return this.movimientosBase.filter(m => m.estado === 'en_curso').length; }
  get movimientosFinalizados(): number { return this.movimientosBase.filter(m => m.estado === 'finalizada').length; }
  get movimientosCancelados(): number { return this.movimientosBase.filter(m => m.estado === 'cancelado').length; }

  claveMovimiento(m: Movimiento): string {
    return `${m.tipo}-${m.salidaFlota?.slv_id ?? m.servicioAmbulancia?.sva_id ?? m.fechaSalida}`;
  }

  alternarDetalle(m: Movimiento): void {
    const clave = this.claveMovimiento(m);
    this.detalleMovimientoAbierto = this.detalleMovimientoAbierto === clave ? null : clave;
  }

  detalleAbierto(m: Movimiento): boolean {
    return this.detalleMovimientoAbierto === this.claveMovimiento(m);
  }

  ordenarPor(campo: 'placa' | 'conductor' | 'fechaSalida' | 'kmTotal'): void {
    this.ordenDireccion = this.ordenPor === campo ? (this.ordenDireccion === 1 ? -1 : 1) : 1;
    this.ordenPor = campo;
    this.paginaActual = 0;
  }

  limpiarFiltros(): void {
    this.busquedaMovimientos = '';
    this.fechaDesde = '';
    this.fechaHasta = '';
    this.filtroTipo = 'todos';
    this.filtroResumen = '';
    this.paginaActual = 0;
  }

  cambiarTamanoPagina(valor: string | number): void {
    this.filasPorPagina = Number(valor) || 50;
    this.paginaActual = 0;
  }

  get indiceInicio(): number {
    return this.movimientos.length ? this.paginaActual * this.filasPorPagina + 1 : 0;
  }

  get indiceFin(): number {
    return Math.min(this.movimientos.length, (this.paginaActual + 1) * this.filasPorPagina);
  }

  ngOnInit(): void {
    this.ambulanciaService.listarPersonal().subscribe({
      next: lista => this.personalAmbulancia = lista.filter(p => p.pam_estado === 'activo'),
      error: () => this.personalAmbulancia = []
    });
    this.cargar();
  }

  cargar(): void {
    this.cargando = true;
    forkJoin({
      salidas: this.vehiculoService.listarSalidas(),
      servicios: this.ambulanciaService.listarServicios()
    }).subscribe({
      next: ({ salidas, servicios }) => {
        this.salidas = salidas;
        this.serviciosAmbulancia = servicios;
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.toastService.error('No se pudieron cargar las salidas y servicios'); }
    });
  }

  abrirNueva(): void {
    this.form = { ...FORM_FLOTA };
    this.vehiculoService.listarAsignacionesDisponibles().subscribe(l => this.asignaciones = l);
    this.vista = 'nueva';
  }

  abrirNuevoServicio(): void {
    this.formServicio = { ...FORM_AMBULANCIA };
    this.ambulanciaService.listar().subscribe({
      next: lista => this.ambulanciasDisponibles = lista.filter(a => a.amb_estado === 'disponible'),
      error: () => this.ambulanciasDisponibles = []
    });
    this.vista = 'nuevoServicio';
  }

  alElegirAsignacion(): void {
    const a = this.asignaciones.find(x => x.asv_id === this.form.slv_asignacion_id);
    if (a) this.form.slv_kilometraje_salida = a.veh_kilometraje;
  }

  volver(): void { this.vista = 'listado'; }

  guardar(): void {
    const f = this.form;
    if (!f.slv_asignacion_id || f.slv_kilometraje_salida === null || !f.slv_destino.trim() || !f.slv_motivo.trim()) {
      this.toastService.advertencia('Completa asignación, kilometraje, destino y motivo');
      return;
    }
    this.guardando = true;
    this.vehiculoService.crearSalida({ ...f }).subscribe({
      next: salida => {
        this.guardando = false;
        this.toastService.exito('Salida registrada');
        this.rastreo.iniciar(salida.slv_vehiculo_id, mensaje => this.toastService.advertencia(mensaje));
        this.toastService.advertencia('Rastreo activo mientras INTEGRA permanezca abierto en este dispositivo');
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la salida');
      }
    });
  }

  guardarServicioAmbulancia(): void {
    const f = this.formServicio;
    if (!f.ambulanciaId || !f.paciente.trim() || !f.origen.trim() || !f.destino.trim()) {
      this.toastService.advertencia('Completa ambulancia, paciente, origen y destino');
      return;
    }
    this.guardando = true;
    this.ambulanciaService.crearServicio({
      ambulanciaId: f.ambulanciaId, personalId: f.personalId, tipoServicio: f.tipoServicio,
      paciente: f.paciente.trim(), ci: f.ci.trim() || undefined,
      origen: f.origen.trim(), destino: f.destino.trim(), observaciones: f.observaciones.trim() || undefined
    }).subscribe({
      next: servicio => {
        this.guardando = false;
        this.toastService.exito('Servicio de ambulancia registrado en salidas');
        if (servicio.sva_vehiculo_id) {
          this.rastreo.iniciar(servicio.sva_vehiculo_id, mensaje => this.toastService.advertencia(mensaje));
          this.toastService.advertencia('Rastreo activo mientras INTEGRA permanezca abierto en este dispositivo');
        }
        this.cargar();
        this.vista = 'listado';
      },
      error: err => {
        this.guardando = false;
        const codigo = err?.error?.error?.code;
        const mensaje = codigo === 'ambulancia_no_disponible'
          ? 'Esa ambulancia ya está en servicio o no está disponible. Elige otra unidad.'
          : err?.error?.error?.message ?? 'No se pudo registrar el servicio';
        this.toastService.error(mensaje);
      }
    });
  }

  abrirEntrada(s: SalidaVehiculo): void {
    this.registrando = s;
    this.formEntrada = { etv_kilometraje_entrada: s.slv_kilometraje_salida, etv_observaciones: '' };
  }

  confirmarEntrada(): void {
    if (!this.registrando || this.formEntrada.etv_kilometraje_entrada === null) {
      this.toastService.advertencia('Ingresa el kilometraje de entrada');
      return;
    }
    const vehiculoId = this.registrando.slv_vehiculo_id;
    this.guardando = true;
    this.vehiculoService.registrarEntrada(this.registrando.slv_id, {
      etv_kilometraje_entrada: this.formEntrada.etv_kilometraje_entrada,
      etv_observaciones: this.formEntrada.etv_observaciones.trim() || null
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.registrando = null;
        this.rastreo.detener(vehiculoId);
        this.toastService.exito('Entrada registrada');
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la entrada');
      }
    });
  }

  finalizarServicio(s: ServicioAmbulancia): void {
    this.procesandoServicioId = s.sva_id;
    this.ambulanciaService.finalizarServicio(s.sva_id).subscribe({
      next: () => { this.procesandoServicioId = null; if (s.sva_vehiculo_id) this.rastreo.detener(s.sva_vehiculo_id); this.toastService.exito('Servicio finalizado; la ambulancia vuelve a estar disponible'); this.cargar(); },
      error: err => { this.procesandoServicioId = null; this.toastService.error(err?.error?.error?.message ?? 'No se pudo finalizar'); this.cargar(); }
    });
  }

  cancelarServicio(s: ServicioAmbulancia): void {
    this.procesandoServicioId = s.sva_id;
    this.ambulanciaService.cancelarServicio(s.sva_id, 'Cancelado desde Salidas y Entradas').subscribe({
      next: () => { this.procesandoServicioId = null; if (s.sva_vehiculo_id) this.rastreo.detener(s.sva_vehiculo_id); this.toastService.exito('Servicio cancelado'); this.cargar(); },
      error: err => { this.procesandoServicioId = null; this.toastService.error(err?.error?.error?.message ?? 'No se pudo cancelar'); this.cargar(); }
    });
  }

  estadoTexto(estado: EstadoMovimiento): string {
    return estado === 'en_curso' ? 'En curso' : estado === 'cancelado' ? 'Cancelado' : 'Finalizada';
  }

  claseEstado(estado: EstadoMovimiento): string {
    return estado === 'en_curso' ? 'estado-warning' : estado === 'cancelado' ? 'estado-danger' : 'estado-success';
  }
}
