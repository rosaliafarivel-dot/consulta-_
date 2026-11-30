import { Component, OnInit } from '@angular/core';
import { Especialidad } from '../../../core/models/medico.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-especialidades',
  templateUrl: './especialidades.page.html',
  styleUrls: ['./especialidades.page.scss']
})
export class EspecialidadesPage implements OnInit {
  especialidades: Especialidad[] = [];
  filtradas: Especialidad[] = [];
  readonly porPagina = 10;
  pagina = 1;

  get filasPagina(): Especialidad[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtradas.slice(inicio, inicio + this.porPagina);
  }
  terminoBusqueda = '';
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionada: Especialidad | null = null;
  guardado = false;

  form = { spc_nombre: '', spc_descripcion: '', spc_duracion_consulta: 20, spc_fichas_virtuales: 0, spc_fichas_presenciales: 0, spc_activa: true };

  constructor(
    private medicoService: MedicoService,
    private toastService: ToastService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    this.medicoService.listarEspecialidades().subscribe(lista => {
      this.especialidades = lista;
      this.filtradas = lista;
      this.pagina = 1;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    this.pagina = 1;
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    this.filtradas = this.especialidades.filter(e =>
      e.spc_nombre.toLowerCase().includes(t) || e.spc_descripcion.toLowerCase().includes(t)
    );
  }

  verDetalle(e: Especialidad): void {
    this.seleccionada = e;
    this.form = { spc_nombre: e.spc_nombre, spc_descripcion: e.spc_descripcion, spc_duracion_consulta: e.spc_duracion_consulta, spc_fichas_virtuales: e.spc_fichas_virtuales, spc_fichas_presenciales: e.spc_fichas_presenciales, spc_activa: e.spc_activa };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = { spc_nombre: '', spc_descripcion: '', spc_duracion_consulta: 20, spc_fichas_virtuales: 0, spc_fichas_presenciales: 0, spc_activa: true };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.spc_nombre.trim()) {
      this.toastService.advertencia('El nombre de la especialidad es requerido');
      return;
    }
    if (this.vista === 'detalle' && this.seleccionada) {
      this.medicoService.actualizarEspecialidad(this.seleccionada.spc_id, this.form).subscribe({
        next: actualizada => {
          this.seleccionada = actualizada;
          this.guardado = true;
          this.cargar();
          this.toastService.exito('Especialidad actualizada correctamente');
        },
        error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la especialidad')
      });
      return;
    }
    this.medicoService.crearEspecialidad(this.form).subscribe({
      next: () => {
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Especialidad registrada correctamente');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la especialidad')
    });
  }
  volver(): void { this.vista = 'listado'; this.seleccionada = null; this.guardado = false; }
}
