import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import { ConvenioPago } from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';

interface CuotaSimulada {
  numero: number;
  saldoInicial: number;
  capital: number;
  interes: number;
  totalCuota: number;
  saldoFinal: number;
}

@Component({
  standalone: false,
  selector: 'app-convenios',
  templateUrl: './convenios.page.html',
  styleUrls: ['./convenios.page.scss']
})
export class ConveniosPage implements OnInit {
  empresas: Empresa[] = [];
  empresaSeleccionada: Empresa | null = null;
  cargandoEmpresas = false;

  vista: 'listado' | 'nuevo-convenio' = 'listado';

  // Datos del formulario de convenio
  montoTotal = 0;
  porcentajeInicial = 30; // Mínimo 30%
  cuotaInicial = 0;
  numeroCuotas = 12; // Máximo 60
  tasaInteresMensual = 1.0; // 1% mensual
  observaciones = '';
  guardando = false;

  cuotasSimuladas: CuotaSimulada[] = [];

  private readonly destruir = inject(DestroyRef);
  private readonly ruta = inject(ActivatedRoute, { optional: true });
  empresaFiltro = Number(this.ruta?.snapshot.queryParamMap.get('empresaId')) || undefined;
  readonly categorias = [
    { codigo: 'TODOS', nombre: 'Todos los planes', icono: 'calendar-outline' },
    { codigo: 'VIGENTE', nombre: 'Vigentes', icono: 'time-outline' },
    { codigo: 'INCUMPLIDO', nombre: 'Incumplidos', icono: 'alert-circle-outline' },
    { codigo: 'RESUELTO', nombre: 'Resueltos', icono: 'close-circle-outline' },
    { codigo: 'CUMPLIDO', nombre: 'Cumplidos', icono: 'checkmark-circle-outline' }
  ] as const;
  filtroEstado: string = 'TODOS';
  busqueda = '';
  conveniosRegistrados: ConvenioPago[] = [];
  cargandoConvenios = false;
  errorConvenios = '';

  get conveniosCoincidentes(): ConvenioPago[] {
    const termino = this.busqueda.trim().toLowerCase();
    return this.conveniosRegistrados.filter(c => !termino ||
      [c.cvp_numero_convenio, this.nombreEmpresa(c.cvp_empresa_id)].some(valor => valor.toLowerCase().includes(termino)));
  }

  get conveniosFiltrados(): ConvenioPago[] {
    return this.conveniosCoincidentes.filter(c => this.filtroEstado === 'TODOS' || this.estadoConvenio(c) === this.filtroEstado);
  }

  contarConvenios(estado: string): number {
    return this.conveniosCoincidentes.filter(c => estado === 'TODOS' || this.estadoConvenio(c) === estado).length;
  }

  estadoConvenio(c: ConvenioPago): string { return c.estadoSeguimiento || c.cvp_estado; }

  nombreEmpresa(id: number): string {
    return this.empresas.find(e => e.mpr_id === id)?.mpr_razon_social ?? String(id);
  }

  cargarConvenios(): void {
    this.cargandoConvenios = true;
    this.errorConvenios = '';
    this.cotizacionesService.listarConvenios(this.empresaFiltro).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: convenios => { this.conveniosRegistrados = convenios; this.cargandoConvenios = false; },
      error: () => { this.errorConvenios = 'No se pudo cargar los planes de pago.'; this.cargandoConvenios = false; }
    });
  }

  constructor(
    private cotizacionesService: CotizacionesService,
    private padronService: PadronService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.cargarEmpresas();
    this.cargarConvenios();
    this.recalcularCuotas();
  }

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.padronService.listarEmpresas().pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: emps => {
        this.empresas = emps || [];
        this.cargandoEmpresas = false;
        if (this.empresas.length > 0 && !this.empresaSeleccionada) {
          this.empresaSeleccionada = this.empresas.find(e => e.mpr_id === this.empresaFiltro) || this.empresas[0];
        }
      },
      error: () => {
        this.cargandoEmpresas = false;
      }
    });
  }

  recalcularInicial(): void {
    const total = Number(this.montoTotal) || 0;
    const pct = Math.max(30, Number(this.porcentajeInicial) || 30);
    this.cuotaInicial = Number(((total * pct) / 100).toFixed(2));
    this.recalcularCuotas();
  }

  recalcularCuotas(): void {
    const total = Number(this.montoTotal) || 0;
    const inicial = Number(this.cuotaInicial) || 0;
    const saldo = Math.max(0, total - inicial);
    const n = Math.min(60, Math.max(1, Number(this.numeroCuotas) || 1));
    const r = (Number(this.tasaInteresMensual) || 1.0) / 100;

    this.cuotasSimuladas = [];
    let saldoActual = saldo;

    // Cuota fija mensual aproximada (Amortización francesa)
    const factor = r > 0 ? (r * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1) : 1 / n;
    const cuotaMensual = Number((saldo * factor).toFixed(2));

    for (let i = 1; i <= n; i++) {
      const interes = Number((saldoActual * r).toFixed(2));
      const capital = Number((cuotaMensual - interes).toFixed(2));
      const saldoFinal = Math.max(0, Number((saldoActual - capital).toFixed(2)));

      this.cuotasSimuladas.push({
        numero: i,
        saldoInicial: Number(saldoActual.toFixed(2)),
        capital,
        interes,
        totalCuota: cuotaMensual,
        saldoFinal
      });

      saldoActual = saldoFinal;
    }
  }

  get saldoInsoluto(): number {
    return Math.max(0, Number(this.montoTotal) - Number(this.cuotaInicial));
  }

  get valorCuotaMensual(): number {
    return this.cuotasSimuladas.length > 0 ? this.cuotasSimuladas[0].totalCuota : 0;
  }

  guardarConvenio(): void {
    if (this.guardando) return;
    if (!this.empresaSeleccionada || this.montoTotal <= 0) {
      this.toast.advertencia('Selecciona una empresa deudora e indica el monto liquidado');
      return;
    }
    if (this.cuotaInicial < this.montoTotal * 0.3) {
      this.toast.advertencia('La cuota inicial debe ser de al menos el 30% del total adeudado');
      return;
    }

    this.guardando = true;
    const datos = {
      empresaId: this.empresaSeleccionada.mpr_id,
      numeroConvenio: `CONV-${new Date().getFullYear()}-${String(Math.floor(Math.random() * 900) + 100)}`,
      montoTotal: Number(this.montoTotal),
      cuotaInicial: Number(this.cuotaInicial),
      numeroCuotas: Number(this.numeroCuotas),
      tasaInteresMensual: Number(this.tasaInteresMensual),
      observaciones: this.observaciones
    };

    this.cotizacionesService.crearConvenio(datos).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: conv => {
        this.guardando = false;
        this.toast.exito(`Convenio ${conv.cvp_numero_convenio} suscrito exitosamente`);
        this.filtroEstado = 'TODOS';
        this.cargarConvenios();
        this.vista = 'listado';
      },
      error: () => {
        this.guardando = false;
        this.toast.advertencia('No se pudo registrar el convenio. Revise los datos e intente nuevamente.');
      }
    });
  }
}
