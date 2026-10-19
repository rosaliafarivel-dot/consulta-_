import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Medico, Especialidad } from '../../../core/models/medico.model';
import { Usuario } from '../../../core/models/usuario.model';
import { MedicoService } from '../../../core/services/medico.service';
import { SeguridadService } from '../../../core/services/seguridad.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-medicos-personal',
  templateUrl: './medicos.page.html',
  styleUrls: ['./medicos.page.scss']
})
export class MedicosPersonalPage implements OnInit {
  cargando = true;
  vista: 'listado' | 'nuevo' = 'listado';

  medicos: Medico[] = [];
  especialidades: Especialidad[] = [];
  usuarios: Usuario[] = [];
  terminoBusqueda = '';
  filtroEspecialidad: number | 'todas' = 'todas';
  filtroEstado: 'todos' | 'activo' | 'inactivo' = 'todos';

  filas: Record<string, any>[] = [];
  filasFiltradas: Record<string, any>[] = [];

  form = {
    mdc_ci: '',
    mdc_nombre: '',
    mdc_apellido_paterno: '',
    mdc_apellido_materno: '',
    mdc_registro_profesional: '',
    mdc_especialidad_id: 0,
    mdc_usuario_id: 0,
    mdc_telefono: '',
    mdc_email: '',
    mdc_estado: 'activo' as 'activo' | 'inactivo'
  };

  constructor(
    private medicoService: MedicoService,
    private seguridadService: SeguridadService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    combineLatest([
      this.medicoService.listarTodosMedicos(),
      this.medicoService.listarEspecialidades(),
      this.seguridadService.listarUsuarios()
    ]).subscribe(([medicos, especialidades, usuarios]) => {
      this.medicos = medicos;
      this.especialidades = especialidades;
      this.usuarios = usuarios;
      this.construirFilas();
      this.cargando = false;
    });
  }

  private construirFilas(): void {
    this.filas = this.medicos.map(m => ({
      ...m,
      nombre_completo: `${m.mdc_nombre} ${m.mdc_apellido_paterno} ${m.mdc_apellido_materno}`,
      especialidad_nombre: this.especialidades.find(e => e.spc_id === m.mdc_especialidad_id)?.spc_nombre ?? '—',
      usuario_nombre: m.mdc_usuario_id
        ? (this.usuarios.find(u => u.srs_id === m.mdc_usuario_id)?.srs_usuario ?? '—')
        : 'Sin cuenta',
      estado_label: m.mdc_estado === 'activo' ? 'Activo' : 'Inactivo'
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
        String(f['mdc_ci']).toLowerCase().includes(t) ||
        String(f['especialidad_nombre']).toLowerCase().includes(t) ||
        String(f['mdc_registro_profesional']).toLowerCase().includes(t);
      const coincideEsp = this.filtroEspecialidad === 'todas' || f['mdc_especialidad_id'] === this.filtroEspecialidad;
      const coincideEstado = this.filtroEstado === 'todos' || f['mdc_estado'] === this.filtroEstado;
      return coincideTexto && coincideEsp && coincideEstado;
    });
  }

  iniciales(nombre: string, apellido: string): string {
    return `${nombre.charAt(0)}${apellido.charAt(0)}`.toUpperCase();
  }

  get usuariosSinMedico(): Usuario[] {
    const vinculados = this.medicos.map(m => m.mdc_usuario_id).filter(id => id > 0);
    return this.usuarios.filter(u => !vinculados.includes(u.srs_id) && u.srs_rol_id === 2);
  }

  guardando = false;

  guardar(): void {
    if (!this.form.mdc_ci || !this.form.mdc_nombre || !this.form.mdc_apellido_paterno || !this.form.mdc_especialidad_id) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    this.guardando = true;
    this.medicoService.crearMedico(this.form).subscribe({
      next: () => {
        this.guardando = false;
        this.toastService.exito('Médico registrado correctamente');
        this.medicoService.listarTodosMedicos().subscribe(lista => {
          this.medicos = lista;
          this.construirFilas();
        });
        this.cancelar();
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el médico');
      }
    });
  }

  cancelar(): void {
    this.form = {
      mdc_ci: '', mdc_nombre: '', mdc_apellido_paterno: '', mdc_apellido_materno: '',
      mdc_registro_profesional: '', mdc_especialidad_id: 0, mdc_usuario_id: 0,
      mdc_telefono: '', mdc_email: '', mdc_estado: 'activo'
    };
    this.vista = 'listado';
  }
}
