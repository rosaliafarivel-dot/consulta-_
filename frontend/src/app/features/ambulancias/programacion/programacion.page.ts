import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { AmbulanciaProgramacion, PersonalAmbulancia, DiaSemana, DIAS_SEMANA } from '../../../core/models/ambulancia.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { EstadoVehiculo, TipoVehiculo, Vehiculo } from '../../../core/models/vehiculo.model';
import { VehiculoService } from '../../../core/services/vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

export const ETIQUETA_DIA: Record<DiaSemana, string> = {
  lunes: 'Lunes', martes: 'Martes', miercoles: 'Miércoles', jueves: 'Jueves',
  viernes: 'Viernes', sabado: 'Sábado', domingo: 'Domingo'
};

const DIA_POR_INDICE: DiaSemana[] = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
const ETIQUETA_TIPO: Record<TipoVehiculo, string> = {
  ambulancia: 'Ambulancia', automovil: 'Automóvil', camioneta: 'Camioneta',
  motocicleta: 'Motocicleta', furgon: 'Furgón', otro: 'Otro'
};
const ETIQUETA_ESTADO: Record<EstadoVehiculo, string> = {
  disponible: 'Disponible', asignado: 'Asignado', en_mantenimiento: 'En mantenimiento', fuera_de_servicio: 'Fuera de servicio'
};

interface DiaCalendario {
  fecha: Date;
  clave: string;
  numero: number;
  delMes: boolean;
  hoy: boolean;
  seleccionado: boolean;
  cantidad: number;
}

const FORM_VACIO = {
  apg_dia_semana: 'lunes' as DiaSemana,
  apg_fecha: '',
  apg_hora_inicio: '07:00',
  apg_hora_fin: '19:00',
  apg_destino: '',
  apg_motivo: '',
  apg_personal_ids: [] as number[],
  apg_activo: true
};

@Component({
  standalone: false,
  selector: 'app-ambulancias-programacion',
  templateUrl: './programacion.page.html',
  styleUrls: ['./programacion.page.scss']
})
export class ProgramacionPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';
  modoProgramacion: 'fecha' | 'semanal' = 'fecha';

  dias = DIAS_SEMANA;
  etiquetaDia = ETIQUETA_DIA;
  readonly tiposUnidad: { valor: 'todos' | 'ambulancia' | 'flota'; etiqueta: string }[] = [
    { valor: 'todos', etiqueta: 'Todos' }, { valor: 'flota', etiqueta: 'Flota' }, { valor: 'ambulancia', etiqueta: 'Ambulancias' }
  ];
  readonly estadosVehiculo: { valor: 'todos' | EstadoVehiculo; etiqueta: string }[] = [
    { valor: 'todos', etiqueta: 'Todos los estados' },
    { valor: 'disponible', etiqueta: 'Disponible' }, { valor: 'asignado', etiqueta: 'Asignado' },
    { valor: 'en_mantenimiento', etiqueta: 'En mantenimiento' }, { valor: 'fuera_de_servicio', etiqueta: 'Fuera de servicio' }
  ];

  vehiculos: Vehiculo[] = [];
  personal: PersonalAmbulancia[] = [];
  programacion: AmbulanciaProgramacion[] = [];
  tipoUnidad: 'todos' | 'ambulancia' | 'flota' = 'todos';
  filtroTipo: 'todos' | TipoVehiculo = 'todos';
  filtroEstado: 'todos' | EstadoVehiculo = 'todos';
  busquedaVehiculo = '';
  vehiculoSeleccionadoId = 0;
  mesActual = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  fechaSeleccionada = this.fechaClave(new Date());

  form = { ...FORM_VACIO };

  constructor(
    private ambulanciaService: AmbulanciaService,
    private vehiculoService: VehiculoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.vehiculoService.listarVehiculos(),
      this.ambulanciaService.listarPersonal()
    ]).subscribe({
      next: ([vehiculos, personal]) => {
        this.vehiculos = vehiculos;
        this.personal = personal.filter(p => p.pam_estado === 'activo');
        this.reconciliarSeleccion();
        this.cargarProgramacion();
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar la flota');
      }
    });
  }

  get vehiculosFiltrados(): Vehiculo[] {
    const q = this.busquedaVehiculo.trim().toLocaleLowerCase();
    return this.vehiculos.filter(v => {
      const esAmbulancia = v.veh_tipo === 'ambulancia';
      const coincideGrupo = this.tipoUnidad === 'todos' || (this.tipoUnidad === 'ambulancia' ? esAmbulancia : !esAmbulancia);
      const coincideTipo = this.filtroTipo === 'todos' || v.veh_tipo === this.filtroTipo;
      const coincideEstado = this.filtroEstado === 'todos' || v.veh_estado === this.filtroEstado;
      const coincideBusqueda = !q || `${v.veh_placa} ${v.veh_marca} ${v.veh_modelo}`.toLocaleLowerCase().includes(q);
      return coincideGrupo && coincideTipo && coincideEstado && coincideBusqueda;
    });
  }

  get opcionesTipo(): { valor: 'todos' | TipoVehiculo; etiqueta: string }[] {
    const q = this.busquedaVehiculo.trim().toLocaleLowerCase();
    const tipos = [...new Set(this.vehiculos.filter(v => {
      const coincideGrupo = this.tipoUnidad === 'todos' || (this.tipoUnidad === 'ambulancia' ? v.veh_tipo === 'ambulancia' : v.veh_tipo !== 'ambulancia');
      const coincideEstado = this.filtroEstado === 'todos' || v.veh_estado === this.filtroEstado;
      const coincideBusqueda = !q || `${v.veh_placa} ${v.veh_marca} ${v.veh_modelo}`.toLocaleLowerCase().includes(q);
      return coincideGrupo && coincideEstado && coincideBusqueda;
    }).map(v => v.veh_tipo))];
    return [{ valor: 'todos', etiqueta: 'Todos los tipos' }, ...tipos.map(tipo => ({ valor: tipo, etiqueta: ETIQUETA_TIPO[tipo] }))];
  }

  get vehiculoSeleccionado(): Vehiculo | undefined {
    return this.vehiculos.find(v => v.veh_id === this.vehiculoSeleccionadoId);
  }

  get esAmbulanciaSeleccionada(): boolean {
    return this.vehiculoSeleccionado?.veh_tipo === 'ambulancia';
  }

  get etiquetaMes(): string {
    return new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric' }).format(this.mesActual);
  }

  get etiquetaFechaSeleccionada(): string {
    const f = this.parseFecha(this.fechaSeleccionada);
    return new Intl.DateTimeFormat('es-BO', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(f);
  }

  get calendario(): DiaCalendario[] {
    const primerDia = new Date(this.mesActual.getFullYear(), this.mesActual.getMonth(), 1);
    const inicio = new Date(primerDia);
    inicio.setDate(primerDia.getDate() - ((primerDia.getDay() + 6) % 7));
    const hoy = this.fechaClave(new Date());
    return Array.from({ length: 42 }, (_, i) => {
      const fecha = new Date(inicio);
      fecha.setDate(inicio.getDate() + i);
      const clave = this.fechaClave(fecha);
      return {
        fecha, clave, numero: fecha.getDate(), delMes: fecha.getMonth() === this.mesActual.getMonth(),
        hoy: clave === hoy, seleccionado: clave === this.fechaSeleccionada,
        cantidad: this.programacionesDeFecha(clave).length
      };
    });
  }

  get programacionDelDia(): AmbulanciaProgramacion[] {
    return this.programacionesDeFecha(this.fechaSeleccionada);
  }

  get programacionSemanal(): AmbulanciaProgramacion[] {
    return this.programacion.filter(p => !p.apg_fecha);
  }

  cambiarFiltrosVehiculo(): void {
    this.filtroTipo = 'todos';
    if (this.reconciliarSeleccion()) this.cargarProgramacion();
  }

  cambiarTipoVehiculo(): void {
    if (this.reconciliarSeleccion()) this.cargarProgramacion();
  }

  cambiarEstadoVehiculo(): void {
    if (this.reconciliarSeleccion()) this.cargarProgramacion();
  }

  cambiarBusquedaVehiculo(): void {
    if (this.reconciliarSeleccion()) this.cargarProgramacion();
  }

  cambiarVehiculo(): void { this.cargarProgramacion(); }

  private reconciliarSeleccion(): boolean {
    if (!this.vehiculosFiltrados.some(v => v.veh_id === this.vehiculoSeleccionadoId)) {
      const nuevaSeleccion = this.vehiculosFiltrados[0]?.veh_id ?? 0;
      if (nuevaSeleccion !== this.vehiculoSeleccionadoId) {
        this.vehiculoSeleccionadoId = nuevaSeleccion;
        return true;
      }
    }
    return false;
  }

  private cargarProgramacion(): void {
    if (!this.vehiculoSeleccionadoId) {
      this.programacion = [];
      this.cargando = false;
      return;
    }
    this.cargando = true;
    this.vehiculoService.listarProgramacionVehiculos(this.vehiculoSeleccionadoId).subscribe({
      next: lista => { this.programacion = lista; this.cargando = false; },
      error: () => { this.programacion = []; this.cargando = false; this.toastService.error('No se pudo cargar la programación'); }
    });
  }

  private programacionesDeFecha(clave: string): AmbulanciaProgramacion[] {
    const dia = DIA_POR_INDICE[this.parseFecha(clave).getDay()];
    return this.programacion.filter(p => p.apg_fecha ? p.apg_fecha === clave : p.apg_dia_semana === dia);
  }

  seleccionarFecha(dia: DiaCalendario): void {
    this.fechaSeleccionada = dia.clave;
    if (!dia.delMes) this.mesActual = new Date(dia.fecha.getFullYear(), dia.fecha.getMonth(), 1);
  }

  moverMes(cantidad: number): void {
    const seleccionado = this.parseFecha(this.fechaSeleccionada);
    const nuevoMes = new Date(this.mesActual.getFullYear(), this.mesActual.getMonth() + cantidad, 1);
    const ultimoDia = new Date(nuevoMes.getFullYear(), nuevoMes.getMonth() + 1, 0).getDate();
    nuevoMes.setDate(Math.min(seleccionado.getDate(), ultimoDia));
    this.mesActual = new Date(nuevoMes.getFullYear(), nuevoMes.getMonth(), 1);
    this.fechaSeleccionada = this.fechaClave(nuevoMes);
  }

  irAHoy(): void {
    const hoy = new Date();
    this.mesActual = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
    this.fechaSeleccionada = this.fechaClave(hoy);
  }

  tipoDeVehiculo(tipo: TipoVehiculo): string { return ETIQUETA_TIPO[tipo] ?? tipo; }
  estadoDeVehiculo(estado: EstadoVehiculo): string { return ETIQUETA_ESTADO[estado] ?? estado; }

  nombrePersonal(id: number): string {
    const p = this.personal.find(x => x.pam_id === id);
    return p ? `${p.pam_nombre} ${p.pam_apellido_paterno}` : '—';
  }

  abrirNuevo(fecha = this.fechaSeleccionada): void {
    const d = this.parseFecha(fecha);
    this.fechaSeleccionada = fecha;
    this.mesActual = new Date(d.getFullYear(), d.getMonth(), 1);
    this.modoProgramacion = 'fecha';
    this.form = { ...FORM_VACIO, apg_fecha: fecha, apg_dia_semana: DIA_POR_INDICE[d.getDay()], apg_personal_ids: [] };
    this.vista = 'nuevo';
  }

  guardar(): void {
    const esAmbulancia = this.esAmbulanciaSeleccionada;
    if (!this.vehiculoSeleccionadoId || !this.form.apg_hora_inicio || !this.form.apg_hora_fin
      || (this.modoProgramacion === 'fecha' && (!this.form.apg_fecha || !this.form.apg_destino.trim() || !this.form.apg_motivo.trim()))
      || (esAmbulancia && this.form.apg_personal_ids.length === 0)) {
      this.toastService.advertencia(this.modoProgramacion === 'fecha'
        ? 'Completa la fecha, horario, destino y motivo; agrega la tripulación si es ambulancia'
        : 'Completa el horario y agrega la tripulación si es ambulancia');
      return;
    }
    const datos: Record<string, unknown> = {
      ...this.form,
      apg_fecha: this.modoProgramacion === 'fecha' ? this.form.apg_fecha : null,
      apg_destino: this.modoProgramacion === 'fecha' ? this.form.apg_destino.trim() : null,
      apg_motivo: this.modoProgramacion === 'fecha' ? this.form.apg_motivo.trim() : null
    };
    this.guardando = true;
    this.vehiculoService.crearProgramacionVehiculo(this.vehiculoSeleccionadoId, datos).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito(this.modoProgramacion === 'fecha' ? 'Salida programada correctamente' : 'Horario semanal guardado');
        this.cargarProgramacion();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la programación');
      }
    });
  }

  eliminar(p: AmbulanciaProgramacion): void {
    this.vehiculoService.eliminarProgramacionVehiculo(p.apg_id).subscribe({
      next: () => { this.toastService.exito('Programación eliminada'); this.cargarProgramacion(); },
      error: () => this.toastService.error('No se pudo eliminar la programación')
    });
  }

  togglePersonal(id: number): void {
    const i = this.form.apg_personal_ids.indexOf(id);
    if (i >= 0) this.form.apg_personal_ids.splice(i, 1);
    else this.form.apg_personal_ids.push(id);
  }

  personalSeleccionado(id: number): boolean { return this.form.apg_personal_ids.includes(id); }
  cancelar(): void { this.vista = 'listado'; }

  private fechaClave(fecha: Date): string {
    return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
  }

  private parseFecha(clave: string): Date {
    const [anio, mes, dia] = clave.split('-').map(Number);
    return new Date(anio, mes - 1, dia, 12);
  }
}
