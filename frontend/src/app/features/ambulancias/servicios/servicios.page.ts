import { Component, OnInit } from '@angular/core';
import { Ambulancia, PersonalAmbulancia, ServicioAmbulancia, TipoServicioAmbulancia } from '../../../core/models/ambulancia.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { RastreoVehiculoService } from '../../../core/services/rastreo-vehiculo.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  ambulanciaId: null as number | null,
  personalId: null as number | null,
  tipoServicio: 'emergencia' as TipoServicioAmbulancia,
  paciente: '',
  ci: '',
  origen: '',
  destino: '',
  observaciones: '',
};

const MENSAJES_ERROR: Record<string, string> = {
  ambulancia_no_disponible: 'Esa ambulancia ya está en servicio o no está disponible. Elige otra unidad.',
  estado_invalido: 'El servicio ya fue procesado por otra operación. Actualiza la lista.',
};

@Component({
  standalone: false,
  selector: 'app-ambulancias-servicios',
  templateUrl: './servicios.page.html',
  styleUrls: ['./servicios.page.scss']
})
export class ServiciosAmbulanciaPage implements OnInit {
  cargando = true;
  guardando = false;
  procesandoId: number | null = null;
  vista: 'listado' | 'nuevo' = 'listado';

  readonly tipos: { valor: TipoServicioAmbulancia; etiqueta: string }[] = [
    { valor: 'emergencia', etiqueta: 'Emergencia' },
    { valor: 'traslado_interhospitalario', etiqueta: 'Traslado interhospitalario' },
    { valor: 'traslado_programado', etiqueta: 'Traslado programado' },
    { valor: 'otro', etiqueta: 'Otro' },
  ];

  servicios: ServicioAmbulancia[] = [];
  filtrados: ServicioAmbulancia[] = [];
  pagina = 1;
  readonly porPagina = 50;
  filtroEstado: ServicioAmbulancia['sva_estado'] | 'todos' = 'todos';

  ambulanciasDisponibles: Ambulancia[] = [];
  personal: PersonalAmbulancia[] = [];
  motivoCancelacion = '';

  form = { ...FORM_VACIO };

  constructor(
    private ambulanciaService: AmbulanciaService,
    private rastreo: RastreoVehiculoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.ambulanciaService.listarPersonal().subscribe(lista => this.personal = lista.filter(p => p.pam_estado === 'activo'));
  }

  private cargar(): void {
    this.cargando = true;
    this.ambulanciaService.listarServicios().subscribe({
      next: lista => {
        this.servicios = lista;
        this.aplicarFiltro();
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toastService.error('No se pudo cargar la lista de servicios');
      }
    });
  }

  aplicarFiltro(): void {
    this.filtrados = this.servicios.filter(s => this.filtroEstado === 'todos' || s.sva_estado === this.filtroEstado);
    this.pagina = 1;
  }

  get serviciosPagina(): ServicioAmbulancia[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtrados.slice(inicio, inicio + this.porPagina);
  }

  get paginasTotales(): number {
    return Math.max(1, Math.ceil(this.filtrados.length / this.porPagina));
  }

  get ambulanciaSeleccionada(): string {
    const a = this.ambulanciasDisponibles.find(x => x.amb_id === this.form.ambulanciaId);
    return a ? `${a.amb_placa} · ${a.amb_marca} ${a.amb_modelo}` : '';
  }

  get personalSeleccionado(): string {
    const p = this.personal.find(x => x.pam_id === this.form.personalId);
    return p ? `${p.pam_nombre} ${p.pam_apellido_paterno}` : '';
  }

  etiquetaTipo(valor: TipoServicioAmbulancia): string {
    return this.tipos.find(t => t.valor === valor)?.etiqueta ?? valor;
  }

  claseEstado(estado: ServicioAmbulancia['sva_estado']): string {
    return ({ en_curso: 'estado-warning', completado: 'estado-success', cancelado: 'estado-danger' } as const)[estado];
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.ambulanciaService.listar().subscribe(lista => this.ambulanciasDisponibles = lista.filter(a => a.amb_estado === 'disponible'));
    this.vista = 'nuevo';
  }

  cancelar(): void {
    this.vista = 'listado';
  }

  guardar(): void {
    if (!this.form.ambulanciaId || !this.form.paciente.trim() || !this.form.origen.trim() || !this.form.destino.trim()) {
      this.toastService.advertencia('Completa ambulancia, paciente, origen y destino');
      return;
    }
    this.guardando = true;
    this.ambulanciaService.crearServicio({
      ambulanciaId: this.form.ambulanciaId,
      personalId: this.form.personalId,
      tipoServicio: this.form.tipoServicio,
      paciente: this.form.paciente.trim(),
      ci: this.form.ci.trim() || undefined,
      origen: this.form.origen.trim(),
      destino: this.form.destino.trim(),
      observaciones: this.form.observaciones.trim() || undefined,
    }).subscribe({
      next: servicio => {
        this.guardando = false;
        this.toastService.exito('Servicio de ambulancia registrado');
        if (servicio.sva_vehiculo_id) {
          this.rastreo.iniciar(servicio.sva_vehiculo_id, mensaje => this.toastService.advertencia(mensaje));
          this.toastService.advertencia('Rastreo activo mientras INTEGRA permanezca abierto en este dispositivo');
        }
        this.cargar();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(this.mensajeError(err));
      }
    });
  }

  finalizarServicio(s: ServicioAmbulancia): void {
    this.procesandoId = s.sva_id;
    this.ambulanciaService.finalizarServicio(s.sva_id).subscribe({
      next: () => {
        this.procesandoId = null;
        if (s.sva_vehiculo_id) this.rastreo.detener(s.sva_vehiculo_id);
        this.toastService.exito('Servicio finalizado; la ambulancia vuelve a estar disponible');
        this.cargar();
      },
      error: err => {
        this.procesandoId = null;
        this.toastService.error(this.mensajeError(err));
        this.cargar();
      }
    });
  }

  cancelarServicio(s: ServicioAmbulancia): void {
    const motivo = window.prompt('Motivo de cancelación del servicio');
    if (motivo === null) return;
    if (!motivo.trim()) {
      this.toastService.advertencia('Indica el motivo de cancelación');
      return;
    }
    this.procesandoId = s.sva_id;
    this.ambulanciaService.cancelarServicio(s.sva_id, motivo.trim()).subscribe({
      next: () => {
        this.procesandoId = null;
        if (s.sva_vehiculo_id) this.rastreo.detener(s.sva_vehiculo_id);
        this.toastService.exito('Servicio cancelado');
        this.cargar();
      },
      error: err => {
        this.procesandoId = null;
        this.toastService.error(this.mensajeError(err));
        this.cargar();
      }
    });
  }

  private mensajeError(err: any): string {
    const codigo = err?.error?.error?.code;
    const mensaje = err?.error?.error?.message;
    return (codigo && MENSAJES_ERROR[codigo]) || mensaje || 'No se pudo completar la operación';
  }
}
