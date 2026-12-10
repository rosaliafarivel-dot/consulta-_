import { Component, OnInit } from '@angular/core';
import { PersonalAmbulancia, TipoPersonalAmbulancia } from '../../../core/models/ambulancia.model';
import { Establecimiento } from '../../../core/models/medico.model';
import { AmbulanciaService } from '../../../core/services/ambulancia.service';
import { EstablecimientoService } from '../../../core/services/establecimiento.service';
import { ToastService } from '../../../shared/services/toast.service';

const FORM_VACIO = {
  pam_ci: '',
  pam_nombre: '',
  pam_apellido_paterno: '',
  pam_apellido_materno: '',
  pam_tipo: 'chofer' as TipoPersonalAmbulancia,
  pam_especialidad: '',
  pam_licencia_conducir: '',
  pam_telefono: '',
  pam_establecimiento_id: 0,
  pam_estado: 'activo' as 'activo' | 'inactivo'
};

export const ETIQUETA_TIPO_PERSONAL: Record<TipoPersonalAmbulancia, string> = {
  chofer: 'Chofer',
  chofer_paramedico: 'Chofer y Paramédico',
  paramedico: 'Solo Paramédico',
  otro: 'Otro'
};

@Component({
  standalone: false,
  selector: 'app-ambulancias-personal',
  templateUrl: './personal.page.html',
  styleUrls: ['./personal.page.scss']
})
export class PersonalAmbulanciaPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'nuevo' = 'listado';

  etiquetaTipo = ETIQUETA_TIPO_PERSONAL;

  personal: PersonalAmbulancia[] = [];
  establecimientos: Establecimiento[] = [];
  terminoBusqueda = '';
  filtroTipo: TipoPersonalAmbulancia | 'todos' = 'todos';
  filtroEstado: 'todos' | 'activo' | 'inactivo' = 'todos';
  filtroEstablecimiento: number | null = null;
  filasFiltradas: PersonalAmbulancia[] = [];
  filasPorPagina = 50;
  paginaActual = 0;
  ordenPor: 'nombre' | 'ci' | 'tipo' | 'establecimiento' = 'nombre';
  ordenDireccion: 1 | -1 = 1;

  form = { ...FORM_VACIO };

  constructor(
    private ambulanciaService: AmbulanciaService,
    private establecimientoService: EstablecimientoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
    this.establecimientoService.listarEstablecimientos().subscribe(lista => this.establecimientos = lista);
  }

  private cargar(): void {
    this.ambulanciaService.listarPersonal().subscribe(lista => {
      this.personal = lista;
      this.paginaActual = 0;
      this.aplicarFiltro();
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.paginaActual = 0;
    this.aplicarFiltro();
  }

  aplicarFiltros(): void {
    this.paginaActual = 0;
    this.aplicarFiltro();
  }

  private aplicarFiltro(): void {
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.personal.filter(p => {
      const nombreCompleto = `${p.pam_nombre} ${p.pam_apellido_paterno} ${p.pam_apellido_materno}`.toLowerCase();
      const coincideTexto = !t || nombreCompleto.includes(t) || p.pam_ci.toLowerCase().includes(t);
      const coincideTipo = this.filtroTipo === 'todos' || p.pam_tipo === this.filtroTipo;
      const coincideEstado = this.filtroEstado === 'todos' || p.pam_estado === this.filtroEstado;
      const coincideEstablecimiento = this.filtroEstablecimiento === null || p.pam_establecimiento_id === this.filtroEstablecimiento;
      return coincideTexto && coincideTipo && coincideEstado && coincideEstablecimiento;
    });
  }

  get filasOrdenadas(): PersonalAmbulancia[] {
    return [...this.filasFiltradas].sort((a, b) => {
      const valor = (p: PersonalAmbulancia): string => this.ordenPor === 'nombre'
        ? `${p.pam_nombre} ${p.pam_apellido_paterno} ${p.pam_apellido_materno}`.trim()
        : this.ordenPor === 'ci' ? p.pam_ci
        : this.ordenPor === 'tipo' ? this.etiquetaTipo[p.pam_tipo]
        : this.nombreEstablecimiento(p.pam_establecimiento_id);
      return valor(a).localeCompare(valor(b), 'es') * this.ordenDireccion;
    });
  }

  get filasPagina(): PersonalAmbulancia[] {
    const inicio = this.paginaActual * this.filasPorPagina;
    return this.filasOrdenadas.slice(inicio, inicio + this.filasPorPagina);
  }

  get paginasTotales(): number { return Math.max(1, Math.ceil(this.filasFiltradas.length / this.filasPorPagina)); }
  get indiceInicio(): number { return this.filasFiltradas.length ? this.paginaActual * this.filasPorPagina + 1 : 0; }
  get indiceFin(): number { return Math.min(this.filasFiltradas.length, (this.paginaActual + 1) * this.filasPorPagina); }

  filtrarEstado(estado: 'todos' | 'activo' | 'inactivo'): void {
    this.filtroEstado = estado;
    this.aplicarFiltros();
  }

  limpiarFiltros(): void {
    this.terminoBusqueda = '';
    this.filtroTipo = 'todos';
    this.filtroEstado = 'todos';
    this.filtroEstablecimiento = null;
    this.aplicarFiltros();
  }

  ordenarPor(campo: 'nombre' | 'ci' | 'tipo' | 'establecimiento'): void {
    this.ordenDireccion = this.ordenPor === campo ? (this.ordenDireccion === 1 ? -1 : 1) : 1;
    this.ordenPor = campo;
  }

  cambiarTamanoPagina(valor: string | number): void {
    this.filasPorPagina = Number(valor) || 50;
    this.paginaActual = 0;
  }

  iniciales(nombre: string, apellido: string): string {
    return `${nombre.trim()[0] ?? ''}${apellido.trim()[0] ?? ''}`.toLocaleUpperCase() || '—';
  }

  claseTipo(tipo: TipoPersonalAmbulancia | ''): string {
    if (tipo === 'chofer') return 'chofer';
    if (tipo === 'paramedico') return 'para';
    if (tipo === 'chofer_paramedico') return 'ambos';
    return 'none';
  }

  nombreEstablecimiento(id: number): string {
    return this.establecimientos.find(e => e.stb_id === id)?.stb_nombre ?? '—';
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO, pam_establecimiento_id: this.establecimientos[0]?.stb_id ?? 0 };
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.pam_ci || !this.form.pam_nombre || !this.form.pam_apellido_paterno || !this.form.pam_establecimiento_id) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    const datos = {
      ...this.form,
      pam_especialidad: this.form.pam_especialidad || null,
      pam_licencia_conducir: this.form.pam_licencia_conducir || null,
      pam_telefono: this.form.pam_telefono || null
    };
    this.ambulanciaService.crearPersonal(datos as any).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Personal registrado correctamente');
        this.cargar();
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar al personal');
      }
    });
  }

  cambiarEstado(p: PersonalAmbulancia): void {
    const nuevoEstado = p.pam_estado === 'activo' ? 'inactivo' : 'activo';
    this.ambulanciaService.actualizarPersonal(p.pam_id, { pam_estado: nuevoEstado }).subscribe({
      next: () => {
        this.toastService.exito('Estado actualizado');
        this.cargar();
      },
      error: () => this.toastService.error('No se pudo actualizar el estado')
    });
  }

  cancelar(): void {
    this.vista = 'listado';
  }
}
