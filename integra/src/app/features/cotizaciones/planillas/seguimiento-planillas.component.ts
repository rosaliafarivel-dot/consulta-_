import { Component, EventEmitter, inject, Input, OnChanges, OnDestroy, OnInit, Output, SimpleChanges } from '@angular/core';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, takeUntil } from 'rxjs/operators';
import { GestionPlanillasService } from './gestion-planillas.service';
import { ConsultaGestion, DeclaracionGestion, EmpresaGestion, FiltrosGestion } from './gestion-planillas.model';

@Component({ standalone: false, selector: 'app-seguimiento-planillas', templateUrl: './seguimiento-planillas.component.html', styleUrls: ['./seguimiento-planillas.component.scss'] })
export class SeguimientoPlanillasComponent implements OnInit, OnChanges, OnDestroy {
  @Input() historial = false;
  @Input() empresa: EmpresaGestion | null = null;
  @Input() actualizacion = 0;
  @Output() abrir = new EventEmitter<string>();
  private readonly api = inject(GestionPlanillasService);
  private readonly destruir = new Subject<void>();
  private readonly busquedas = new Subject<void>();
  private peticion?: Subscription;
  private iniciado = false;
  datos: ConsultaGestion | null = null;
  cargando = false;
  error = '';
  filtros: FiltrosGestion = { q: '', categoria: 'todos', fechas: 'todas', desde: '', hasta: '', periodo: '', pagina: 1, orden: 'desc', estado: '' };
  ngOnInit() { this.iniciado = true; this.busquedas.pipe(debounceTime(300), takeUntil(this.destruir)).subscribe(() => this.cargar()); this.cargar(); }
  ngOnChanges(cambios: SimpleChanges) { if (!this.iniciado) return; if (cambios['empresa']) { this.limpiar(); return; } this.cargar(); }
  ngOnDestroy() { this.peticion?.unsubscribe(); this.destruir.next(); this.destruir.complete(); }
  buscar() { this.filtros.pagina = 1; this.peticion?.unsubscribe(); this.busquedas.next(); }
  cambiar() { this.filtros.pagina = 1; this.cargar(); }
  categoria(valor: string) { this.filtros.categoria = valor; this.cambiar(); }
  limpiar() { this.filtros = { q: '', categoria: 'todos', fechas: 'todas', desde: '', hasta: '', periodo: '', pagina: 1, orden: 'desc', estado: '' }; this.cargar(); }
  pagina(salto: number) { this.filtros.pagina += salto; this.cargar(); }
  cargar() {
    this.peticion?.unsubscribe();
    if (this.historial && !this.empresa) { this.datos = null; return; }
    this.error = ''; this.cargando = true;
    const filtros = { ...this.filtros, empresaId: this.historial ? this.empresa?.id : undefined };
    if (filtros.fechas !== 'rango') { filtros.desde = ''; filtros.hasta = ''; }
    this.peticion = this.api.listar(filtros).subscribe({ next: datos => { this.datos = datos; this.filtros.pagina = datos.pagina; this.cargando = false; },
      error: e => { this.datos = null; this.cargando = false; this.error = e.error?.error?.message || 'No se pudo consultar el servidor. Reintente la consulta.'; } });
  }
  bs(valor: string) { return `Bs ${Number(valor).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`; }
  estado(d: DeclaracionGestion) { return d.estado === 'PENDIENTE' ? 'Pendiente de aprobación' : d.estado === 'APROBADA' ? 'Aprobado' : d.estado === 'RECHAZADA' ? 'Rechazado' : d.estado === 'BORRADOR' ? 'En preparación' : 'Presentada · Registro de origen'; }
  identidad(_i: number, d: DeclaracionGestion) { return d.id; }
}
