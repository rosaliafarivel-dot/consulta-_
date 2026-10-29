import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import {
  PlanillaSalarios,
  DetalleAporte,
  TipoPlanilla
} from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';

interface LineaFormTrabajador {
  ciTrabajador: string;
  nombreTrabajador: string;
  cargo: string;
  haberBasico: number;
  totalGanado: number;
  esDiferenciaSMN: boolean;
  baseCalculo: number;
  porcentaje: number;
  montoAporte: number;
}

export interface ResumenPreliquidacion {
  planilla: PlanillaSalarios;
  totalEmpleados: number;
  conDiferenciaSMN: number;
  totalGanado: number;
  subtotalAporteGeneral: number;
  subtotalAporteDiferenciaSmn: number;
  totalAporteConsolidado: number;
  totalAporte: number;
  detalles: DetalleAporte[];
  detallesDiferencia: DetalleAporte[];
}

@Component({
  standalone: false,
  selector: 'app-planillas',
  templateUrl: './planillas.page.html',
  styleUrls: ['./planillas.page.scss']
})
export class PlanillasPage implements OnInit {
  readonly SMN_VIGENTE = 3300.0;

  empresas: Empresa[] = [];
  empresaSeleccionada: Empresa | null = null;
  cargandoEmpresas = false;

  planillas: PlanillaSalarios[] = [];
  cargandoPlanillas = false;
  planillaSeleccionada: PlanillaSalarios | null = null;
  aprobandoVentanilla = false;

  vista: 'listado' | 'nueva-planilla' | 'detalle-planilla' = 'listado';

  // Formulario de Nueva Planilla
  periodoGestion = new Date().getFullYear();
  periodoMes = new Date().getMonth() + 1;
  tipoPlanilla: TipoPlanilla = 'ACTIVO_10';
  observaciones = '';
  lineas: LineaFormTrabajador[] = [];
  guardando = false;

  // Trabajador temporal en edición
  tempTrabajador: LineaFormTrabajador = this.crearLineaVacia();

  resumenPreliquidado: ResumenPreliquidacion | null = null;

  readonly meses = [
    { valor: 1, nombre: 'Enero' },
    { valor: 2, nombre: 'Febrero' },
    { valor: 3, nombre: 'Marzo' },
    { valor: 4, nombre: 'Abril' },
    { valor: 5, nombre: 'Mayo' },
    { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' },
    { valor: 8, nombre: 'Agosto' },
    { valor: 9, nombre: 'Septiembre' },
    { valor: 10, nombre: 'Octubre' },
    { valor: 11, nombre: 'Noviembre' },
    { valor: 12, nombre: 'Diciembre' }
  ];

  constructor(
    private cotizacionesService: CotizacionesService,
    private padronService: PadronService,
    private toast: ToastService,
    private router: Router
  ) {}

  abrirPortalExterno(): void {
    window.open('/portal-empleador', '_blank');
  }

  irAlPortalEmpleador(): void {
    this.abrirPortalExterno();
  }

  ngOnInit(): void {
    this.cargarEmpresas();
  }

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.padronService.listarEmpresas().subscribe({
      next: empresas => {
        this.empresas = empresas || [];
        this.cargandoEmpresas = false;
        if (this.empresas.length > 0 && !this.empresaSeleccionada) {
          this.seleccionarEmpresa(this.empresas[0]);
        }
      },
      error: () => {
        this.cargandoEmpresas = false;
        this.toast.error('No se pudo cargar la lista de empresas');
      }
    });
  }

  seleccionarEmpresa(empresa: Empresa): void {
    this.empresaSeleccionada = empresa;
    this.cargarPlanillas();
  }

  cargarPlanillas(): void {
    if (!this.empresaSeleccionada) return;
    this.cargandoPlanillas = true;
    this.cotizacionesService.listarPlanillas(this.empresaSeleccionada.mpr_id).subscribe({
      next: data => {
        this.planillas = data || [];
        this.cargandoPlanillas = false;
      },
      error: () => {
        this.cargandoPlanillas = false;
        this.toast.error('Error al cargar las planillas de la empresa');
      }
    });
  }

  nombreMes(mes: number): string {
    return this.meses.find(m => m.valor === mes)?.nombre ?? String(mes);
  }

  // ─── Lógica de cálculo en vivo de aportes ──────────────────────────

  crearLineaVacia(): LineaFormTrabajador {
    return {
      ciTrabajador: '',
      nombreTrabajador: '',
      cargo: '',
      haberBasico: 3300,
      totalGanado: 3300,
      esDiferenciaSMN: false,
      baseCalculo: 3300,
      porcentaje: 10,
      montoAporte: 330
    };
  }

  recalcularLinea(linea: LineaFormTrabajador): void {
    const tg = Number(linea.totalGanado) || 0;
    const smn = this.SMN_VIGENTE;
    const pct = this.tipoPlanilla === 'PASIVO_3' ? 3 : 10;
    linea.porcentaje = pct;

    if (this.tipoPlanilla === 'DIFERENCIA_SMN' || tg < smn) {
      // Regla ASUSS / CSC: Si Total Ganado < SMN (3.300 Bs) -> Planilla por Diferencia
      linea.esDiferenciaSMN = true;
      linea.baseCalculo = Math.max(0, smn - tg);
    } else {
      linea.esDiferenciaSMN = false;
      linea.baseCalculo = tg;
    }

    linea.montoAporte = Number(((linea.baseCalculo * pct) / 100).toFixed(2));
  }

  cambioTotalGanadoTemp(): void {
    this.recalcularLinea(this.tempTrabajador);
  }

  agregarTrabajador(): void {
    if (!this.tempTrabajador.nombreTrabajador.trim()) {
      this.toast.advertencia('Ingresa el nombre o CI del trabajador');
      return;
    }
    this.recalcularLinea(this.tempTrabajador);
    this.lineas.push({ ...this.tempTrabajador });
    this.tempTrabajador = this.crearLineaVacia();
    this.recalcularLinea(this.tempTrabajador);
    this.toast.exito('Trabajador añadido a la planilla');
  }

  eliminarLinea(index: number): void {
    this.lineas.splice(index, 1);
  }

  // Totales de la planilla en elaboración
  get totalSumaGanado(): number {
    return this.lineas.reduce((acc, l) => acc + (Number(l.totalGanado) || 0), 0);
  }

  get totalSumaAporte(): number {
    return Number(this.lineas.reduce((acc, l) => acc + (Number(l.montoAporte) || 0), 0).toFixed(2));
  }

  get totalConDiferenciaSMN(): number {
    return this.lineas.filter(l => l.esDiferenciaSMN).length;
  }

  // ─── Guardar Planilla ──────────────────────────────────────────────

  abrirNuevaPlanilla(): void {
    this.vista = 'nueva-planilla';
    this.lineas = [];
    this.tempTrabajador = this.crearLineaVacia();
    this.recalcularLinea(this.tempTrabajador);
    this.resumenPreliquidado = null;
  }

  cancelarFormulario(): void {
    this.vista = 'listado';
    this.lineas = [];
    this.resumenPreliquidado = null;
  }

  guardarPlanilla(esBorrador = false): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa primero');
      return;
    }
    if (this.lineas.length === 0) {
      this.toast.advertencia('Debes añadir al menos un trabajador a la planilla');
      return;
    }

    this.guardando = true;
    const datos = {
      periodoGestion: Number(this.periodoGestion),
      periodoMes: Number(this.periodoMes),
      tipoPlanilla: this.tipoPlanilla,
      numeroEmpleados: this.lineas.length,
      observaciones: this.observaciones,
      lineas: this.lineas.map(l => ({
        ciTrabajador: l.ciTrabajador,
        nombreTrabajador: l.nombreTrabajador,
        cargo: l.cargo,
        haberBasico: Number(l.haberBasico),
        totalGanado: Number(l.totalGanado)
      }))
    };

    const peticion$ = esBorrador
      ? this.cotizacionesService.preRecepcionarPlanilla(this.empresaSeleccionada.mpr_id, datos)
      : this.cotizacionesService.crearPlanilla(this.empresaSeleccionada.mpr_id, datos);

    peticion$.subscribe({
      next: planilla => {
        this.guardando = false;
        const msg = esBorrador
          ? `Planilla pre-recepcionada como BORRADOR (ID: #${planilla.pls_id})`
          : `Planilla declarada con éxito (ID: #${planilla.pls_id})`;
        this.toast.exito(msg);
        this.vista = 'listado';
        this.cargarPlanillas();
      },
      error: err => {
        this.guardando = false;
        const msg = err.error?.message || 'Error al procesar y guardar la planilla';
        this.toast.error(msg);
      }
    });
  }

  aprobarEnVentanilla(p: PlanillaSalarios): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa primero');
      return;
    }
    this.aprobandoVentanilla = true;
    this.toast.info(`Aprobando y sellando planilla #${p.pls_id} en ventanilla...`);
    this.cotizacionesService
      .aprobarPlanillaVentanilla(this.empresaSeleccionada.mpr_id, p.pls_id, {
        observaciones: 'Constatación física de boleta de depósito y sellado en ventanilla CSC'
      })
      .subscribe({
        next: actualizada => {
          this.aprobandoVentanilla = false;
          p.pls_estado = actualizada.pls_estado;
          p.pls_observaciones = actualizada.pls_observaciones;
          this.toast.exito(`¡Planilla #${p.pls_id} APROBADA y sellada en ventanilla exitosamente!`);
          this.cargarPlanillas();
        },
        error: err => {
          this.aprobandoVentanilla = false;
          const msg = err.error?.message || 'Error al aprobar y sellar en ventanilla';
          this.toast.error(msg);
        }
      });
  }

  // ─── Helpers de Desglose según regla Lic. Yanine (Dos Tablas) ─────

  obtenerTrabajadoresMenoresSMN(detalles?: DetalleAporte[]): DetalleAporte[] {
    if (!detalles) return [];
    return detalles.filter(d =>
      Number(d.dap_total_ganado ?? d.totalGanado ?? 0) < this.SMN_VIGENTE ||
      !!d.dap_es_planilla_diferencia ||
      !!d.dap_es_menor_smn
    );
  }

  esMenorSMN(d: DetalleAporte): boolean {
    const tg = Number(d.dap_total_ganado ?? d.totalGanado ?? 0);
    return tg < this.SMN_VIGENTE || !!d.dap_es_planilla_diferencia || !!d.dap_es_menor_smn;
  }

  calcularAporteGeneral10(d: DetalleAporte): number {
    if (d.dap_aporte_base_10 !== undefined && d.dap_aporte_base_10 !== null) {
      return Number(d.dap_aporte_base_10);
    }
    const tg = Number(d.dap_total_ganado ?? d.totalGanado ?? 0);
    return Number((tg * 0.10).toFixed(2));
  }

  calcularDiferenciaSMN(d: DetalleAporte): number {
    if (d.dap_diferencia_smn !== undefined && d.dap_diferencia_smn !== null) {
      return Number(d.dap_diferencia_smn);
    }
    const tg = Number(d.dap_total_ganado ?? d.totalGanado ?? 0);
    return Math.max(0, Number((this.SMN_VIGENTE - tg).toFixed(2)));
  }

  calcularAporteDiferencia10(d: DetalleAporte): number {
    if (d.dap_aporte_diferencia_10 !== undefined && d.dap_aporte_diferencia_10 !== null) {
      return Number(d.dap_aporte_diferencia_10);
    }
    const dif = this.calcularDiferenciaSMN(d);
    return Number((dif * 0.10).toFixed(2));
  }

  calcularAporteTotalExigible(d: DetalleAporte): number {
    if (d.dap_aporte_total_trabajador !== undefined && d.dap_aporte_total_trabajador !== null) {
      return Number(d.dap_aporte_total_trabajador);
    }
    return Number((this.calcularAporteGeneral10(d) + this.calcularAporteDiferencia10(d)).toFixed(2));
  }

  subtotalPlanillaGeneral(detalles?: DetalleAporte[]): number {
    if (!detalles) return 0;
    return Number(detalles.reduce((acc, d) => acc + this.calcularAporteGeneral10(d), 0).toFixed(2));
  }

  subtotalPlanillaDiferencia(detalles?: DetalleAporte[]): number {
    if (!detalles) return 0;
    return Number(
      detalles
        .reduce((acc, d) => acc + (this.esMenorSMN(d) ? this.calcularAporteDiferencia10(d) : 0), 0)
        .toFixed(2)
    );
  }

  totalConsolidadoAporte(detalles?: DetalleAporte[]): number {
    return Number((this.subtotalPlanillaGeneral(detalles) + this.subtotalPlanillaDiferencia(detalles)).toFixed(2));
  }

  verDetallePlanilla(p: PlanillaSalarios): void {
    this.planillaSeleccionada = p;
    this.vista = 'detalle-planilla';
  }

  obtenerSexo(d: DetalleAporte): string {
    const match = d.dap_observacion?.match(/Sexo:\s*([VM])/i);
    return match ? match[1].toUpperCase() : 'V';
  }

  obtenerDiasPagados(d: DetalleAporte): number {
    const match = d.dap_observacion?.match(/Días:\s*(\d+)/i);
    return match ? Number(match[1]) : 30;
  }

  obtenerTotalBonos(d: DetalleAporte): number {
    const tg = Number(d.dap_total_ganado) || 0;
    const hb = Number(d.dap_haber_basico) || 0;
    return Math.max(0, tg - hb);
  }

  obtenerBaseImponibleCSC(d: DetalleAporte): number {
    const tg = Number(d.dap_total_ganado) || 0;
    return d.dap_es_planilla_diferencia || tg < this.SMN_VIGENTE ? this.SMN_VIGENTE : tg;
  }

  limpiarResumenPreliquidado(): void {
    this.resumenPreliquidado = null;
  }
}
