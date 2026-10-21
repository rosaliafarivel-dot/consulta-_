import { Component, OnInit } from '@angular/core';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import {
  PlanillaSalarios,
  DetalleAporte,
  TipoPlanilla,
  CalculoAporteResultado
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

  vista: 'listado' | 'nueva-planilla' | 'detalle-planilla' | 'simulador' = 'listado';

  // Formulario de Nueva Planilla
  periodoGestion = new Date().getFullYear();
  periodoMes = new Date().getMonth() + 1;
  tipoPlanilla: TipoPlanilla = 'ACTIVO_10';
  observaciones = '';
  lineas: LineaFormTrabajador[] = [];
  guardando = false;

  // Trabajador temporal en edición
  tempTrabajador: LineaFormTrabajador = this.crearLineaVacia();

  // Simulador rápido de aporte
  simulador = {
    totalGanado: 2500,
    haberBasico: 2500,
    tipoPlanilla: 'ACTIVO_10' as TipoPlanilla,
    resultado: null as CalculoAporteResultado | null,
    calculando: false
  };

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
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.cargarEmpresas();
    this.ejecutarSimulacion();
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
  }

  cancelarFormulario(): void {
    this.vista = 'listado';
    this.lineas = [];
  }

  guardarPlanilla(): void {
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

    this.cotizacionesService.crearPlanilla(this.empresaSeleccionada.mpr_id, datos).subscribe({
      next: planilla => {
        this.guardando = false;
        this.toast.exito(`Planilla declarada con éxito (ID: #${planilla.pls_id})`);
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

  verDetallePlanilla(p: PlanillaSalarios): void {
    this.planillaSeleccionada = p;
    this.vista = 'detalle-planilla';
  }

  // ─── Simulador rápido de aporte ────────────────────────────────────

  ejecutarSimulacion(): void {
    this.simulador.calculando = true;
    this.cotizacionesService
      .calcularAporte({
        totalGanado: Number(this.simulador.totalGanado),
        haberBasico: Number(this.simulador.haberBasico),
        tipoPlanilla: this.simulador.tipoPlanilla
      })
      .subscribe({
        next: res => {
          this.simulador.resultado = res;
          this.simulador.calculando = false;
        },
        error: () => {
          this.simulador.calculando = false;
        }
      });
  }
}
