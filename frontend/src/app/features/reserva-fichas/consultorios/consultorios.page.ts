import { Component, OnInit } from '@angular/core';
import { combineLatest } from 'rxjs';
import { Consultorio, Especialidad } from '../../../core/models/medico.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  standalone: false,
  selector: 'app-consultorios',
  templateUrl: './consultorios.page.html',
  styleUrls: ['./consultorios.page.scss']
})
export class ConsultoriosPage implements OnInit {
  consultorios: Consultorio[] = [];
  filtrados: Consultorio[] = [];
  readonly porPagina = 10;
  pagina = 1;

  get filasPagina(): Consultorio[] {
    const inicio = (this.pagina - 1) * this.porPagina;
    return this.filtrados.slice(inicio, inicio + this.porPagina);
  }
  especialidades: Especialidad[] = [];
  terminoBusqueda = '';
  cargando = true;
  vista: 'listado' | 'detalle' | 'nuevo' = 'listado';
  seleccionado: Consultorio | null = null;
  guardado = false;

  form = { cns_nombre: '', cns_numero: '', cns_piso: 1, cns_especialidad_id: 0, cns_activo: true };

  constructor(
    private medicoService: MedicoService,
    private toastService: ToastService,
    private authService: AuthService
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    combineLatest([
      this.medicoService.listarConsultorios(),
      this.medicoService.listarEspecialidades()
    ]).subscribe(([consultorios, especialidades]) => {
      this.consultorios = consultorios;
      this.filtrados = consultorios;
      this.pagina = 1;
      this.especialidades = especialidades;
      this.form.cns_especialidad_id = especialidades[0]?.spc_id ?? 0;
      this.cargando = false;
    });
  }

  filtrar(evento: Event): void {
    this.pagina = 1;
    const t = (evento.target as HTMLIonSearchbarElement).value?.toLowerCase() ?? '';
    this.terminoBusqueda = t;
    this.filtrados = this.consultorios.filter(c =>
      c.cns_nombre.toLowerCase().includes(t) ||
      c.cns_numero.toLowerCase().includes(t) ||
      this.nombreEspecialidad(c.cns_especialidad_id).toLowerCase().includes(t)
    );
  }

  verDetalle(c: Consultorio): void {
    this.seleccionado = c;
    this.form = { cns_nombre: c.cns_nombre, cns_numero: c.cns_numero, cns_piso: c.cns_piso, cns_especialidad_id: c.cns_especialidad_id, cns_activo: c.cns_activo };
    this.guardado = false;
    this.vista = 'detalle';
  }

  abrirNuevo(): void {
    this.form = { cns_nombre: '', cns_numero: '', cns_piso: 1, cns_especialidad_id: this.especialidades[0]?.spc_id ?? 0, cns_activo: true };
    this.guardado = false;
    this.vista = 'nuevo';
  }

  guardar(): void {
    if (!this.form.cns_nombre.trim() || !this.form.cns_numero.trim() || !this.form.cns_especialidad_id) {
      this.toastService.advertencia('Complete los campos requeridos del consultorio');
      return;
    }
    const establecimientoId = this.authService.obtenerUsuarioActual()?.srs_establecimiento_id ?? 1;
    const datos: Omit<Consultorio, 'cns_id'> = { ...this.form, cns_establecimiento_id: establecimientoId };
    this.medicoService.crearConsultorio(datos).subscribe({
      next: () => {
        this.guardado = true;
        this.cargar();
        this.toastService.exito('Consultorio registrado correctamente');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el consultorio')
    });
  }
  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  nombreEspecialidad(espId: number): string {
    return this.especialidades.find(e => e.spc_id === espId)?.spc_nombre ?? '-';
  }
}
