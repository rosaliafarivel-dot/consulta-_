import { Component, OnInit } from '@angular/core';
import { CasoSocial, TipoVulnerabilidad, EstadoCasoSocial } from '../../../core/models/caso-social.model';
import { Paciente } from '../../../core/models/persona.model';
import { CasoSocialService } from '../../../core/services/caso-social.service';
import { PadronService } from '../../../core/services/padron.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';

export const ETIQUETA_VULNERABILIDAD: Record<TipoVulnerabilidad, string> = {
  abandono: 'Abandono',
  violencia_intrafamiliar: 'Violencia intrafamiliar',
  discapacidad: 'Discapacidad',
  pobreza_extrema: 'Pobreza extrema',
  adulto_mayor: 'Adulto mayor en riesgo',
  otro: 'Otro'
};

const FORM_VACIO = {
  cst_motivo: '',
  cst_tipo_vulnerabilidad: 'otro' as TipoVulnerabilidad,
  cst_valoracion_socioeconomica: '',
  cst_valoracion_familiar: '',
};

@Component({
  standalone: false,
  selector: 'app-trabajo-social-casos',
  templateUrl: './casos.page.html',
  styleUrls: ['./casos.page.scss']
})
export class CasosPage implements OnInit {
  cargando = true;
  guardando = false;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';

  etiquetaVulnerabilidad = ETIQUETA_VULNERABILIDAD;

  casos: CasoSocial[] = [];
  terminoBusqueda = '';
  filtroEstado: EstadoCasoSocial | 'todos' = 'todos';
  filasFiltradas: CasoSocial[] = [];
  seleccionado: CasoSocial | null = null;

  form = { ...FORM_VACIO };
  ciPaciente = '';
  pacienteEncontrado: Paciente | null = null;

  formSeguimiento = { nota: '' };
  formDerivacion = { institucion: '', motivo: '' };

  constructor(
    private casoSocialService: CasoSocialService,
    private padron: PadronService,
    private authService: AuthService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.casoSocialService.listar().subscribe(lista => {
      this.casos = lista;
      this.aplicarFiltro();
      this.cargando = false;
    });
  }

  private nombreTrabajadorSocial(): string {
    const u = this.authService.obtenerUsuarioActual();
    return u ? `${u.srs_nombre} ${u.srs_apellido}` : 'Usuario del sistema';
  }

  filtrar(evento: Event): void {
    this.terminoBusqueda = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.aplicarFiltro();
  }

  cambiarFiltroEstado(): void {
    this.aplicarFiltro();
  }

  private aplicarFiltro(): void {
    const t = this.terminoBusqueda;
    this.filasFiltradas = this.casos.filter(c => {
      const coincideTexto = !t || c.cst_motivo.toLowerCase().includes(t) || c.cst_trabajador_social.toLowerCase().includes(t);
      const coincideEstado = this.filtroEstado === 'todos' || c.cst_estado === this.filtroEstado;
      return coincideTexto && coincideEstado;
    });
  }

  colorEstado(estado: EstadoCasoSocial): string {
    return ({ abierto: 'warning', en_seguimiento: 'primary', cerrado: 'success' } as const)[estado];
  }

  abrirNuevo(): void {
    this.form = { ...FORM_VACIO };
    this.ciPaciente = '';
    this.pacienteEncontrado = null;
    this.vista = 'nuevo';
  }

  buscarPaciente(): void {
    if (!this.ciPaciente.trim()) { this.pacienteEncontrado = null; return; }
    this.padron.buscarPorDocumento(this.ciPaciente.trim()).subscribe({
      next: p => (this.pacienteEncontrado = p ?? null),
      error: () => (this.pacienteEncontrado = null)
    });
  }

  verDetalle(c: CasoSocial): void {
    this.formSeguimiento = { nota: '' };
    this.formDerivacion = { institucion: '', motivo: '' };
    this.vista = 'detalle';
    this.casoSocialService.obtener(c.cst_id).subscribe(actualizado => this.seleccionado = actualizado);
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
  }

  guardar(): void {
    if (!this.pacienteEncontrado || !this.form.cst_motivo.trim()) {
      this.toastService.advertencia('Busca al paciente y completa el motivo del caso');
      return;
    }
    this.guardando = true;
    const establecimientoId = this.authService.obtenerSesion()?.establecimientoSeleccionado?.stb_id ?? 1;
    const datos = {
      cst_persona_id: this.pacienteEncontrado.id,
      cst_establecimiento_id: establecimientoId,
      cst_motivo: this.form.cst_motivo,
      cst_tipo_vulnerabilidad: this.form.cst_tipo_vulnerabilidad,
      cst_valoracion_socioeconomica: this.form.cst_valoracion_socioeconomica || undefined,
      cst_valoracion_familiar: this.form.cst_valoracion_familiar || undefined,
      cst_trabajador_social: this.nombreTrabajadorSocial(),
    };
    this.casoSocialService.crear(datos).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Caso social registrado correctamente');
        this.cargar();
        this.volver();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el caso');
      }
    });
  }

  agregarSeguimiento(): void {
    if (!this.seleccionado || !this.formSeguimiento.nota.trim()) return;
    this.casoSocialService.agregarSeguimiento(this.seleccionado.cst_id, this.formSeguimiento.nota, this.nombreTrabajadorSocial()).subscribe({
      next: () => {
        this.formSeguimiento = { nota: '' };
        this.toastService.exito('Seguimiento registrado');
        this.casoSocialService.obtener(this.seleccionado!.cst_id).subscribe(actualizado => this.seleccionado = actualizado);
        this.cargar();
      },
      error: () => this.toastService.error('No se pudo registrar el seguimiento')
    });
  }

  crearDerivacion(): void {
    if (!this.seleccionado || !this.formDerivacion.institucion.trim() || !this.formDerivacion.motivo.trim()) return;
    this.casoSocialService.crearDerivacion(this.seleccionado.cst_id, this.formDerivacion.institucion, this.formDerivacion.motivo).subscribe({
      next: () => {
        this.formDerivacion = { institucion: '', motivo: '' };
        this.toastService.exito('Derivación registrada');
        this.casoSocialService.obtener(this.seleccionado!.cst_id).subscribe(actualizado => this.seleccionado = actualizado);
      },
      error: () => this.toastService.error('No se pudo registrar la derivación')
    });
  }

  marcarDerivacionAtendida(derivacionId: number): void {
    this.casoSocialService.actualizarDerivacion(derivacionId, 'atendida').subscribe({
      next: () => {
        this.toastService.exito('Derivación marcada como atendida');
        this.casoSocialService.obtener(this.seleccionado!.cst_id).subscribe(actualizado => this.seleccionado = actualizado);
      },
      error: () => this.toastService.error('No se pudo actualizar la derivación')
    });
  }

  cerrarCaso(): void {
    if (!this.seleccionado) return;
    this.casoSocialService.actualizarEstado(this.seleccionado.cst_id, 'cerrado').subscribe({
      next: actualizado => {
        this.seleccionado = actualizado;
        this.cargar();
        this.toastService.exito('Caso cerrado');
      },
      error: () => this.toastService.error('No se pudo cerrar el caso')
    });
  }

  reabrirCaso(): void {
    if (!this.seleccionado) return;
    this.casoSocialService.actualizarEstado(this.seleccionado.cst_id, 'en_seguimiento').subscribe({
      next: actualizado => {
        this.seleccionado = actualizado;
        this.cargar();
        this.toastService.exito('Caso reabierto');
      },
      error: () => this.toastService.error('No se pudo reabrir el caso')
    });
  }
}
