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
  filasFiltradas: PersonalAmbulancia[] = [];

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
      this.aplicarFiltro();
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltro();
  }

  aplicarFiltros(): void {
    this.aplicarFiltro();
  }

  private aplicarFiltro(): void {
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.personal.filter(p => {
      const nombreCompleto = `${p.pam_nombre} ${p.pam_apellido_paterno} ${p.pam_apellido_materno}`.toLowerCase();
      const coincideTexto = !t || nombreCompleto.includes(t) || p.pam_ci.toLowerCase().includes(t);
      const coincideTipo = this.filtroTipo === 'todos' || p.pam_tipo === this.filtroTipo;
      return coincideTexto && coincideTipo;
    });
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
