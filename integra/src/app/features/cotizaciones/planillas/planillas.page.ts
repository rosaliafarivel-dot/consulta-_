import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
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

  // Importación de Planilla Excel / OVT
  mostrarModalImportar = false;
  archivoSeleccionado: File | null = null;
  nombreArchivo = '';
  tamanoArchivo = '';
  importGestion = new Date().getFullYear();
  importMes = new Date().getMonth() + 1;
  importando = false;
  esDragOver = false;
  resumenPreliquidado: ResumenPreliquidacion | null = null;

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
    private toast: ToastService,
    private router: Router
  ) {}

  irAlPortalEmpleador(): void {
    this.router.navigate(['/cotizaciones/portal-empleador']);
  }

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
    this.resumenPreliquidado = null;
    this.removerArchivo();
    this.importGestion = this.periodoGestion;
    this.importMes = this.periodoMes;
  }

  cancelarFormulario(): void {
    this.vista = 'listado';
    this.lineas = [];
    this.resumenPreliquidado = null;
    this.removerArchivo();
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

  // ─── Importación de Planilla Excel / OVT ────────────────────────────

  abrirModalImportar(): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa primero');
      return;
    }
    this.importGestion = this.periodoGestion;
    this.importMes = this.periodoMes;
    this.archivoSeleccionado = null;
    this.nombreArchivo = '';
    this.tamanoArchivo = '';
    this.mostrarModalImportar = true;
  }

  cerrarModalImportar(): void {
    this.mostrarModalImportar = false;
    this.archivoSeleccionado = null;
    this.nombreArchivo = '';
    this.tamanoArchivo = '';
    this.importando = false;
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.asignarArchivo(input.files[0]);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.esDragOver = true;
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.esDragOver = false;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.esDragOver = false;
    if (event.dataTransfer?.files && event.dataTransfer.files.length > 0) {
      this.asignarArchivo(event.dataTransfer.files[0]);
    }
  }

  private asignarArchivo(file: File): void {
    const nombre = file.name.toLowerCase();
    if (!nombre.endsWith('.xlsx') && !nombre.endsWith('.xls') && !nombre.endsWith('.csv')) {
      this.toast.advertencia('Por favor selecciona un archivo Excel (.xlsx, .xls) o CSV válido');
      return;
    }
    this.archivoSeleccionado = file;
    this.nombreArchivo = file.name;
    const kb = (file.size / 1024).toFixed(1);
    this.tamanoArchivo = `${kb} KB`;
  }

  removerArchivo(): void {
    this.archivoSeleccionado = null;
    this.nombreArchivo = '';
    this.tamanoArchivo = '';
  }

  descargarPlantillaOficialOvt(): void {
    const empId = this.empresaSeleccionada?.mpr_id || 1;
    const gestion = Number(this.importGestion) || Number(this.periodoGestion) || new Date().getFullYear();
    const mes = Number(this.importMes) || Number(this.periodoMes) || (new Date().getMonth() + 1);

    this.toast.info('Descargando plantilla oficial del Ministerio de Trabajo (.xlsx)...');
    this.cotizacionesService.descargarPlantillaOvt(empId, gestion, mes).subscribe({
      next: (blob: Blob) => {
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.setAttribute('download', 'Planilla_Sueldos_Ministerio_Trabajo_OVT.xlsx');
        document.body.appendChild(enlace);
        enlace.click();
        document.body.removeChild(enlace);
        URL.revokeObjectURL(url);
        this.toast.exito('Plantilla oficial del Ministerio de Trabajo descargada con éxito (.xlsx)');
      },
      error: () => {
        this.descargarPlantillaCsvFallback();
      }
    });
  }

  descargarPlantillaEjemplo(): void {
    this.descargarPlantillaOficialOvt();
  }

  private descargarPlantillaCsvFallback(): void {
    const encabezados = [
      'Nº',
      'Documento de identidad',
      'Apellidos y nombres',
      'País de nacionalidad',
      'Fecha de nacimiento',
      'Sexo (V/M)',
      'Ocupación que desempeña',
      'Fecha de ingreso',
      'Horas pagadas (Día)',
      'Días pagados (Mes)',
      '(1) Haber básico',
      '(2) Bono de Antigüedad',
      '(3) Bono de producción',
      '(4) Subsidio de frontera',
      '(5) Trabajo extraordinario y nocturno',
      '(6) Pago dominical y domingo trabajado',
      '(7) Otros bonos',
      '(8) TOTAL GANADO Suma (1 a 7)',
      '(9) Aporte a las AFPs',
      '(10) RC-IVA',
      '(11) Otros descuentos',
      '(12) TOTAL DESCUENTOS Suma (9 a 11)',
      '(13) LÍQUIDO PAGABLE (12-8)',
      '(14) Firma'
    ];
    const filas = [
      ['1', '4829102 LP', 'MAMANI CHOQUE JUAN CARLOS', 'Bolivia', '15/04/1985', 'V', 'JEFE DE OPERACIONES', '02/01/2015', '8', '30', '7500.00', '1350.00', '0.00', '0.00', '450.00', '0.00', '0.00', '9300.00', '1182.03', '150.00', '0.00', '1332.03', '7967.97', ''],
      ['2', '6124589 SC', 'QUISPE FLORES MARIA ELENA', 'Bolivia', '22/09/1990', 'M', 'CONTADORA GENERAL', '15/03/2019', '8', '30', '5200.00', '574.20', '300.00', '0.00', '0.00', '0.00', '150.00', '6224.20', '791.10', '0.00', '50.00', '841.10', '5383.10', ''],
      ['3', '3491823 CB', 'TORREZ VARGAS CARLOS ALBERTO', 'Bolivia', '08/11/1982', 'V', 'TECNICO DE MANTENIMIENTO', '10/06/2018', '8', '30', '3800.00', '418.00', '0.00', '0.00', '280.00', '120.00', '0.00', '4618.00', '586.95', '0.00', '0.00', '586.95', '4031.05', ''],
      ['4', '7821940 OR', 'CONDORI ROJAS LUCIA', 'Bolivia', '30/01/1998', 'M', 'AUXILIAR DE LIMPIEZA', '01/02/2023', '4', '30', '2500.00', '0.00', '0.00', '0.00', '0.00', '0.00', '0.00', '2500.00', '317.75', '0.00', '0.00', '317.75', '2182.25', '']
    ];

    const lineasCsv = [
      encabezados.join(','),
      ...filas.map(f => f.map(v => `"${v}"`).join(','))
    ];
    const contenido = '\uFEFF' + lineasCsv.join('\r\n');
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.setAttribute('download', 'Planilla_Sueldos_Ministerio_Trabajo_OVT.csv');
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
    URL.revokeObjectURL(url);
    this.toast.info('Plantilla descargada en formato alternativo CSV con las 24 columnas');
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
    this.removerArchivo();
  }

  procesarImportacion(): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa empleadora primero');
      return;
    }
    if (!this.archivoSeleccionado) {
      this.toast.advertencia('Selecciona o arrastra un archivo Excel / CSV');
      return;
    }

    this.importando = true;
    this.cotizacionesService
      .importarPlanillaExcel(
        this.empresaSeleccionada.mpr_id,
        Number(this.importGestion),
        Number(this.importMes),
        this.archivoSeleccionado
      )
      .subscribe({
        next: planilla => {
          this.importando = false;
          const detalles = planilla.detalles || [];
          const conDiferenciaSMN = detalles.filter(d => this.esMenorSMN(d)).length;
          const totalGanado = detalles.reduce((acc, d) => acc + Number(d.dap_total_ganado ?? d.totalGanado ?? 0), 0);

          const subtotalAporteGeneral =
            planilla.pls_subtotal_aporte_general ?? this.subtotalPlanillaGeneral(detalles);
          const subtotalAporteDiferenciaSmn =
            planilla.pls_subtotal_aporte_diferencia_smn ?? this.subtotalPlanillaDiferencia(detalles);
          const totalAporteConsolidado =
            planilla.pls_total_aporte_consolidado ??
            Number((subtotalAporteGeneral + subtotalAporteDiferenciaSmn).toFixed(2));

          const detallesDiferencia = this.obtenerTrabajadoresMenoresSMN(detalles);

          this.resumenPreliquidado = {
            planilla,
            totalEmpleados: planilla.pls_numero_empleados || detalles.length,
            conDiferenciaSMN,
            totalGanado,
            subtotalAporteGeneral,
            subtotalAporteDiferenciaSmn,
            totalAporteConsolidado,
            totalAporte: totalAporteConsolidado,
            detalles,
            detallesDiferencia,
          };

          this.toast.exito(
            `Planilla importada y pre-liquidada con éxito: ${planilla.pls_numero_empleados} trabajadores procesados (${conDiferenciaSMN} aplicaron a Diferencia SMN de 3.300 Bs)`
          );

          if (this.mostrarModalImportar) {
            this.cerrarModalImportar();
            this.vista = 'nueva-planilla';
          }

          this.cargarPlanillas();
        },
        error: err => {
          this.importando = false;
          const msg = err.error?.message || 'Error al procesar el archivo Excel / CSV';
          this.toast.error(msg);
        }
      });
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
