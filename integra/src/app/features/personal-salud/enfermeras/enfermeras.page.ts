import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Enfermera } from '../../../core/models/medico.model';
import { Usuario } from '../../../core/models/usuario.model';
import { MedicoService } from '../../../core/services/medico.service';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-enfermeras',
  templateUrl: './enfermeras.page.html',
  styleUrls: ['./enfermeras.page.scss']
})
export class EnfermerasPage implements OnInit {
  cargando = true;
  vista: 'listado' | 'nuevo' = 'listado';

  enfermeras: Enfermera[] = [];
  usuarios: Usuario[] = [];
  terminoBusqueda = '';
  filtroArea: string | 'todas' = 'todas';
  filtroEstado: 'todos' | 'activo' | 'inactivo' = 'todos';

  filas: Record<string, any>[] = [];
  filasFiltradas: Record<string, any>[] = [];

  readonly areas = [
    'Consulta Externa', 'Emergencias', 'Internación', 'UTI',
    'Quirúrgico', 'Laboratorio', 'Farmacia', 'Imagenología', 'Neonatología'
  ];

  form = {
    enf_ci: '',
    enf_nombre: '',
    enf_apellido_paterno: '',
    enf_apellido_materno: '',
    enf_registro_profesional: '',
    enf_area: '',
    enf_telefono: '',
    enf_email: '',
    enf_usuario_id: 0,
    enf_estado: 'activo' as 'activo' | 'inactivo'
  };

  constructor(
    private medicoService: MedicoService,
    private seguridadService: SeguridadService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.medicoService.listarEnfermeras(),
      this.seguridadService.listarUsuarios()
    ]).subscribe(([enfermeras, usuarios]) => {
      this.enfermeras = enfermeras;
      this.usuarios = usuarios;
      this.construirFilas();
      this.cargando = false;
    });
  }

  private construirFilas(): void {
    this.filas = this.enfermeras.map(e => ({
      ...e,
      nombre_completo: `${e.enf_nombre} ${e.enf_apellido_paterno} ${e.enf_apellido_materno}`,
      usuario_nombre: e.enf_usuario_id
        ? (this.usuarios.find(u => u.srs_id === e.enf_usuario_id)?.srs_usuario ?? '—')
        : 'Sin cuenta',
      estado_label: e.enf_estado === 'activo' ? 'Activo' : 'Inactivo'
    }));
    this.aplicarFiltro();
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
    this.filasFiltradas = this.filas.filter(f => {
      const coincideTexto = !t ||
        String(f['nombre_completo']).toLowerCase().includes(t) ||
        String(f['enf_ci']).toLowerCase().includes(t) ||
        String(f['enf_area']).toLowerCase().includes(t) ||
        String(f['enf_registro_profesional']).toLowerCase().includes(t);
      const coincideArea   = this.filtroArea   === 'todas' || f['enf_area']   === this.filtroArea;
      const coincideEstado = this.filtroEstado === 'todos' || f['enf_estado'] === this.filtroEstado;
      return coincideTexto && coincideArea && coincideEstado;
    });
  }

  iniciales(nombre: string, apellido: string): string {
    return `${nombre.charAt(0)}${apellido.charAt(0)}`.toUpperCase();
  }

  get usuariosSinEnfermera(): Usuario[] {
    const vinculados = this.enfermeras.map(e => e.enf_usuario_id).filter(id => id > 0);
    return this.usuarios.filter(u => !vinculados.includes(u.srs_id) && u.srs_rol_id === 3);
  }

  guardando = false;

  guardar(): void {
    if (!this.form.enf_ci || !this.form.enf_nombre || !this.form.enf_apellido_paterno || !this.form.enf_area) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.medicoService.crearEnfermera(this.form).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Enfermera registrada correctamente');
        this.medicoService.listarEnfermeras().subscribe(lista => {
          this.enfermeras = lista;
          this.construirFilas();
        });
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la enfermera/o');
      }
    });
  }

  cancelar(): void {
    this.form = {
      enf_ci: '', enf_nombre: '', enf_apellido_paterno: '', enf_apellido_materno: '',
      enf_registro_profesional: '', enf_area: '', enf_telefono: '', enf_email: '',
      enf_usuario_id: 0, enf_estado: 'activo'
    };
    this.vista = 'listado';
  }
}
