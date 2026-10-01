import { Component, OnInit } from '@angular/core';
import { Asegurado, Empresa } from '../../../core/models/asegurado.model';
import { AseguradoService } from '../../../core/services/asegurado.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-asegurados',
  templateUrl: './asegurados.page.html',
  styleUrls: ['./asegurados.page.scss']
})
export class AseguradosPage implements OnInit {
  asegurados: Asegurado[] = [];
  filtrados: Asegurado[] = [];
  empresas: Empresa[] = [];
  terminoBusqueda = '';
  cargando = true;

  vista: 'listado' | 'detalle' | 'editar' | 'nuevo' = 'listado';
  seleccionado: Asegurado | null = null;
  guardado = false;
  guardadoEditar = false;

  form = {
    ci: '', complemento: '', expedicion: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '',
    fechaNacimiento: '', genero: 'M' as 'M' | 'F', fechaAfiliacion: this.hoy(), empresaId: 0
  };

  formEditar = {
    nombre: '', apellidoPaterno: '', apellidoMaterno: '', complemento: '', expedicion: '',
    fechaNacimiento: '', genero: 'M' as 'M' | 'F', grupoSanguineo: '',
    telefono: '', direccion: '', empresaId: 0,
    numPatronal: '', fechaAfiliacion: '', estado: 'activo' as 'activo' | 'suspendido' | 'baja'
  };

  guardando = false;

  constructor(private aseguradoService: AseguradoService, private toastService: ToastService) {}

  ngOnInit(): void {
    this.aseguradoService.listarEmpresas().subscribe(e => this.empresas = e);
    this.cargar();
  }

  private cargar(): void {
    this.aseguradoService.listarAsegurados().subscribe(lista => {
      this.asegurados = lista;
      this.filtrados = lista;
      this.cargando = false;
    });
  }

  nombreEmpresa(id: number): string {
    return this.empresas.find(e => e.mpr_id === id)?.mpr_razon_social ?? `Empresa ${id}`;
  }

  filtrar(evento: Event): void {
    const termino = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = termino;
    if (termino.length < 4) {
      this.filtrados = [...this.asegurados];
      return;
    }
    this.filtrados = this.asegurados.filter(a =>
      a.sgr_ci.toLowerCase().includes(termino) ||
      a.sgr_nombre.toLowerCase().includes(termino) ||
      a.sgr_apellido_paterno.toLowerCase().includes(termino)
    );
  }

  verDetalle(a: Asegurado): void {
    this.seleccionado = a;
    this.guardadoEditar = false;
    this.vista = 'detalle';
  }

  abrirEditar(): void {
    if (!this.seleccionado) return;
    const a = this.seleccionado;
    this.formEditar = {
      nombre: a.sgr_nombre,
      apellidoPaterno: a.sgr_apellido_paterno,
      apellidoMaterno: a.sgr_apellido_materno,
      complemento: a.sgr_ci_complemento ?? '',
      expedicion: a.sgr_ci_expedicion,
      fechaNacimiento: a.sgr_fecha_nacimiento,
      genero: a.sgr_genero,
      grupoSanguineo: a.sgr_grupo_sanguineo ?? '',
      telefono: a.sgr_telefono,
      direccion: a.sgr_direccion,
      empresaId: a.sgr_empresa_id,
      numPatronal: a.sgr_num_patronal,
      fechaAfiliacion: a.sgr_fecha_afiliacion,
      estado: a.sgr_estado
    };
    this.guardadoEditar = false;
    this.vista = 'editar';
  }

  guardarEditar(): void {
    if (!this.seleccionado || !this.formEditarValido()) return;
    this.guardando = true;
    const datos = {
      sgr_nombre: this.formEditar.nombre,
      sgr_apellido_paterno: this.formEditar.apellidoPaterno,
      sgr_apellido_materno: this.formEditar.apellidoMaterno,
      sgr_ci_complemento: this.formEditar.complemento.trim() || null,
      sgr_ci_expedicion: this.formEditar.expedicion,
      sgr_fecha_nacimiento: this.formEditar.fechaNacimiento,
      sgr_genero: this.formEditar.genero,
      sgr_grupo_sanguineo: this.formEditar.grupoSanguineo || undefined,
      sgr_telefono: this.formEditar.telefono,
      sgr_direccion: this.formEditar.direccion,
      sgr_empresa_id: this.formEditar.empresaId,
      sgr_num_patronal: this.formEditar.numPatronal,
      sgr_fecha_afiliacion: this.formEditar.fechaAfiliacion,
      sgr_estado: this.formEditar.estado,
    };
    this.aseguradoService.actualizarAsegurado(this.seleccionado.sgr_id, datos).subscribe({
      next: actualizado => {
        this.guardando = false;
        this.seleccionado = actualizado;
        this.cargar();
        this.guardadoEditar = true;
        this.vista = 'detalle';
        this.toastService.exito('Asegurado actualizado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar el asegurado');
      }
    });
  }

  cancelarEditar(): void {
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = { ci: '', complemento: '', expedicion: '', nombre: '', apellidoPaterno: '', apellidoMaterno: '', fechaNacimiento: '', genero: 'M', fechaAfiliacion: this.hoy(), empresaId: 0 };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  formValido(): boolean {
    return !!(this.form.ci.trim() && this.form.nombre.trim() && this.form.apellidoPaterno.trim() &&
              this.form.fechaNacimiento && this.form.fechaAfiliacion && this.form.empresaId);
  }

  guardar(): void {
    if (!this.formValido()) {
      this.toastService.advertencia('Completa los campos requeridos, incluida la empresa');
      return;
    }
    this.guardando = true;
    const datos = {
      sgr_ci: this.form.ci,
      sgr_ci_complemento: this.form.complemento.trim() || null,
      sgr_ci_expedicion: this.form.expedicion,
      sgr_nombre: this.form.nombre,
      sgr_apellido_paterno: this.form.apellidoPaterno,
      sgr_apellido_materno: this.form.apellidoMaterno,
      sgr_fecha_nacimiento: this.form.fechaNacimiento,
      sgr_genero: this.form.genero,
      sgr_telefono: '',
      sgr_direccion: '',
      sgr_empresa_id: this.form.empresaId,
      sgr_num_patronal: '',
      sgr_fecha_afiliacion: this.form.fechaAfiliacion,
    };
    this.aseguradoService.crearAsegurado(datos).subscribe({
      next: () => {
        this.guardando = false;
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Asegurado registrado correctamente');
      },
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el asegurado');
      }
    });
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.guardado = false;
    this.guardadoEditar = false;
  }

  formEditarValido(): boolean {
    return !!(this.formEditar.nombre.trim() && this.formEditar.apellidoPaterno.trim() &&
              this.formEditar.fechaNacimiento && this.formEditar.empresaId);
  }

  nombreCompleto(a: Asegurado): string {
    return `${a.sgr_apellido_paterno} ${a.sgr_apellido_materno}, ${a.sgr_nombre}`;
  }

  colorEstado(estado: string): string {
    const colores: Record<string, string> = { activo: 'success', suspendido: 'warning', baja: 'danger' };
    return colores[estado] ?? 'medium';
  }

  calcularEdad(fechaNac: string): number {
    const hoy = new Date();
    const nac = new Date(fechaNac);
    let edad = hoy.getFullYear() - nac.getFullYear();
    const m = hoy.getMonth() - nac.getMonth();
    if (m < 0 || (m === 0 && hoy.getDate() < nac.getDate())) edad--;
    return edad;
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }
}
