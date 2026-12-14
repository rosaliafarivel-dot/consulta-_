import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { Subscription, catchError, combineLatest, exhaustMap, of } from 'rxjs';
import { FichajeService } from '../../fichaje/fichaje.service';
import { Consultorio, Especialidad } from '../../../core/models/medico.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ToastService } from '../../../shared/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../../environments/environment';

@Component({
  standalone: false,
  selector: 'app-consultorios',
  templateUrl: './consultorios.page.html',
  styleUrls: ['./consultorios.page.scss']
})
export class ConsultoriosPage implements OnInit, OnDestroy {
  private readonly fichaje = inject(FichajeService);
  private suscripcionOcupacion?: Subscription;
  ocupacion = new Map<number, string>();
  errorOcupacion = false;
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
    private authService: AuthService,
    private router: Router,
    private http: HttpClient
  ) {}

  ngOnInit(): void {
    this.cargar();
  }

  get enFichaje(): boolean {
    return this.router.url.startsWith('/fichaje/');
  }

  ionViewWillEnter(): void {
    if (!this.enFichaje) return;
    this.ionViewDidLeave();
    this.suscripcionOcupacion = this.fichaje.cambios('gestion-consultorios').pipe(
      exhaustMap(() => this.fichaje.ocupacion().pipe(catchError(() => of(null))))
    ).subscribe(filas => {
      this.errorOcupacion = filas === null;
      this.ocupacion = new Map((filas ?? []).map(fila => [fila.consultorioId, fila.profesional]));
    });
  }

  ionViewDidLeave(): void {
    this.suscripcionOcupacion?.unsubscribe();
  }

  ngOnDestroy(): void {
    this.ionViewDidLeave();
  }

  estadoOperativo(c: Consultorio): string {
    if (!c.cns_activo) return 'Inactivo';
    const profesional = this.ocupacion.get(c.cns_id);
    return this.errorOcupacion ? 'Ocupación sin actualizar' : profesional ? `Ocupado · ${profesional}` : 'Disponible';
  }

  estaOcupado(c: Consultorio): boolean {
    return this.enFichaje && c.cns_activo && this.ocupacion.has(c.cns_id);
  }

  liberar(c: Consultorio): void {
    this.fichaje.liberarConsultorio(c.cns_id).subscribe({
      next: () => {
        this.ocupacion.delete(c.cns_id);
        this.toastService.exito(`Consultorio ${c.cns_nombre} liberado.`);
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo liberar el consultorio.')
    });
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
    const editando = this.router.url.startsWith('/fichaje/') && this.vista === 'detalle' && this.seleccionado;
    const peticion = editando
      ? this.http.put(`${environment.apiUrl}/fichaje/institucional/gestion-consultorios/consultorios/${editando.cns_id}`, datos)
      : this.medicoService.crearConsultorio(datos);
    peticion.subscribe({
      next: () => {
        this.guardado = true;
        this.cargar();
        this.toastService.exito(editando ? 'Consultorio actualizado correctamente' : 'Consultorio registrado correctamente');
      },
      error: err => this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar el consultorio')
    });
  }
  volver(): void { this.vista = 'listado'; this.seleccionado = null; this.guardado = false; }

  nombreEspecialidad(espId: number): string {
    return this.especialidades.find(e => e.spc_id === espId)?.spc_nombre ?? '-';
  }
}
