import { Component, OnInit } from '@angular/core';
import { RegistroSeguimiento } from './seguimiento-planillas.service';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import { PlanillaSalarios, DetalleAporte, TipoPlanilla, ReciboAporte, ReciboOficialCaja } from '../../../core/models/cotizaciones.model';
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

  // Navegación de 4 Vistas Especializadas (incluye Tesorería & Conciliación)
  vistaActiva: 'seguimiento' | 'ventanilla' | 'historial' | 'manual' | 'tesoreria' = 'seguimiento';

  // --- VISTA 4: TESORERÍA Y CONCILIACIÓN BANCARIA BANCO UNIÓN ---
  recibosTesoreria: ReciboAporte[] = [];
  cargandoTesoreria = false;
  filtroEstadoTesoreria: string = 'TODOS';
  modalConciliarAbierto = false;
  reciboSeleccionadoTesoreria: ReciboAporte | null = null;
  conciliandoTesoreria = false;
  ultimoRocEmitido: ReciboOficialCaja | null = null;
  reciboEmitidoExitoso: ReciboAporte | null = null;

  tesoreriaConciliacionForm = {
    nroDeposito: '',
    banco: 'BANCO UNIÓN S.A.',
    cuentaCorriente: '10000004671158',
    fechaDeposito: new Date().toISOString().slice(0, 10),
    montoDepositado: 0,
    observaciones: ''
  };

  // --- VISTA 1: VENTANILLA DE RECEPCIÓN (TRÁMITES CUT) ---
  busquedaCutInput: string = '';
  cargandoBusquedaCut: boolean = false;
  tramiteCutEncontrado: any = null;
  errorBusquedaCut: string = '';

  // Formulario de Cotejo de Depósito Bancario
  depositoForm = {
    banco: 'BANCO UNIÓN S.A.',
    nroComprobante: '',
    fechaDeposito: new Date().toISOString().slice(0, 10),
    montoDepositado: 0,
    observaciones: '',
  };
  bancosDisponibles = [
    'BANCO UNIÓN S.A.',
    'BANCO MERCANTIL SANTA CRUZ S.A.',
    'BANCO NACIONAL DE BOLIVIA S.A.',
    'BANCO BISA S.A.',
    'TRANSFERENCIA SIGEP / TGN',
    'OTRA ENTIDAD AUTORIZADA'
  ];
  aprobandoVentanilla: boolean = false;
  resultadoAprobacion: any = null;

  // --- VISTA 2: HISTORIAL POR EMPRESA ---
  empresas: Empresa[] = [];
  empresaSeleccionada: Empresa | null = null;
  cargandoEmpresas: boolean = false;
  planillas: PlanillaSalarios[] = [];
  cargandoPlanillas: boolean = false;
  filtroEstado: string = 'TODAS';
  planillaSeleccionadaDetalle: PlanillaSalarios | null = null;
  modalDetalleAbierto: boolean = false;

  // --- VISTA 3: DECLARACIÓN MANUAL ASISTIDA ---
  periodoGestion = new Date().getFullYear();
  periodoMes = new Date().getMonth() + 1;
  tipoPlanilla: TipoPlanilla = 'ACTIVO_10';
  observaciones = '';
  lineas: LineaFormTrabajador[] = [];
  guardandoManual = false;
  tempTrabajador: LineaFormTrabajador = this.crearLineaVacia();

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
  }

  // --- VISTA 1: BÚSQUEDA Y RECEPCIÓN CUT ---

  buscarPorCut(): void {
    const q = this.busquedaCutInput.trim();
    if (!q) {
      this.toast.advertencia('Ingrese el Código Único de Trámite (CUT), N° Patronal o NIT.');
      return;
    }

    this.cargandoBusquedaCut = true;
    this.errorBusquedaCut = '';
    this.tramiteCutEncontrado = null;
    this.resultadoAprobacion = null;

    this.cotizacionesService.buscarPlanillaPorCut(q).subscribe({
      next: (planilla) => {
        this.cargandoBusquedaCut = false;
        this.tramiteCutEncontrado = planilla;
        const total = Number(planilla.pls_total_aporte_consolidado || planilla.pls_total_aporte || 0);
        this.depositoForm.montoDepositado = total;
        this.depositoForm.nroComprobante = '';
        this.toast.exito(`Trámite encontrado: ${planilla.pls_empresa_id ? 'Empresa #' + planilla.pls_empresa_id : ''}`);
      },
      error: (err) => {
        this.cargandoBusquedaCut = false;
        this.errorBusquedaCut = err.error?.message || `No se encontró ningún trámite con la referencia: "${q}"`;
      }
    });
  }

  get diferenciaMontoDeposito(): number {
    if (!this.tramiteCutEncontrado) return 0;
    const totalExigible = Number(this.tramiteCutEncontrado.pls_total_aporte_consolidado || this.tramiteCutEncontrado.pls_total_aporte || 0);
    return Number((totalExigible - Number(this.depositoForm.montoDepositado || 0)).toFixed(2));
  }

  confirmarAprobacionVentanilla(): void {
    if (!this.tramiteCutEncontrado) return;
    if (!this.depositoForm.nroComprobante.trim()) {
      this.toast.advertencia('Debe ingresar el N° de Comprobante / Transacción de la boleta bancaria.');
      return;
    }
    if (!this.depositoForm.montoDepositado || this.depositoForm.montoDepositado <= 0) {
      this.toast.advertencia('El monto depositado debe ser mayor a cero.');
      return;
    }

    this.aprobandoVentanilla = true;
    const empId = this.tramiteCutEncontrado.empresaId || this.tramiteCutEncontrado.pls_empresa_id || 1;
    const plsId = this.tramiteCutEncontrado.id || this.tramiteCutEncontrado.pls_id;

    const datosAprobacion = {
      bancoDeposito: this.depositoForm.banco,
      nroComprobanteDeposito: this.depositoForm.nroComprobante,
      montoDepositado: this.depositoForm.montoDepositado,
      fechaDeposito: this.depositoForm.fechaDeposito,
      observaciones: this.depositoForm.observaciones
    };

    this.cotizacionesService.aprobarPlanillaVentanilla(empId, plsId, datosAprobacion).subscribe({
      next: (res) => {
        this.aprobandoVentanilla = false;
        this.resultadoAprobacion = res;
        this.tramiteCutEncontrado.pls_estado = 'APROBADA';
        this.tramiteCutEncontrado.estado = 'APROBADA';
        this.toast.exito('Planilla aprobada y sellada oficialmente en ventanilla.');
        if (this.empresaSeleccionada) {
          this.cargarPlanillas();
        }
      },
      error: (err) => {
        this.aprobandoVentanilla = false;
        this.toast.error(err.error?.message || 'Error al procesar la aprobación en ventanilla.');
      }
    });
  }

  limpiarBusqueda(): void {
    this.busquedaCutInput = '';
    this.tramiteCutEncontrado = null;
    this.resultadoAprobacion = null;
    this.errorBusquedaCut = '';
  }

  // --- VISTA 2: HISTORIAL POR EMPRESA ---

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.padronService.listarEmpresas().subscribe({
      next: (emps) => {
        this.empresas = emps || [];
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

  seleccionarEmpresa(emp: Empresa): void {
    this.empresaSeleccionada = emp;
    this.cargarPlanillas();
  }

  cargarPlanillas(): void {
    if (!this.empresaSeleccionada) return;
    this.cargandoPlanillas = true;
    this.cotizacionesService.listarPlanillas(this.empresaSeleccionada.mpr_id).subscribe({
      next: (planillas) => {
        this.cargandoPlanillas = false;
        this.planillas = planillas || [];
      },
      error: () => {
        this.cargandoPlanillas = false;
      }
    });
  }

  get planillasFiltradas(): PlanillaSalarios[] {
    if (this.filtroEstado === 'TODAS') return this.planillas;
    return this.planillas.filter(p => p.pls_estado === this.filtroEstado);
  }

  verDetallePlanilla(p: PlanillaSalarios): void {
    this.planillaSeleccionadaDetalle = p;
    this.modalDetalleAbierto = true;
  }

  cerrarModalDetalle(): void {
    this.modalDetalleAbierto = false;
    this.planillaSeleccionadaDetalle = null;
  }

  cargarEnVentanillaDirecto(p: PlanillaSalarios): void {
    this.vistaActiva = 'ventanilla';
    this.busquedaCutInput = String(p.pls_id);
    this.buscarPorCut();
  }

  seleccionarEmpresaPorId(id: number): void {
    const empresa = this.empresas.find(e => e.mpr_id === Number(id));
    if (empresa) this.seleccionarEmpresa(empresa);
  }

  abrirDetalleSeguimiento(registro: RegistroSeguimiento): void {
    if (!registro.planillaId) return;
    this.cotizacionesService.obtenerPlanilla(registro.empresaId, registro.planillaId).subscribe({
      next: planilla => this.verDetallePlanilla(planilla),
      error: () => this.toast.error('No se pudo cargar el detalle de la planilla.'),
    });
  }

  // --- VISTA 3: ASISTENCIA MANUAL ---

  abrirNuevaPlanillaManual(): void {
    this.vistaActiva = 'manual';
    this.lineas = [];
    this.tempTrabajador = this.crearLineaVacia();
  }

  crearLineaVacia(): LineaFormTrabajador {
    return {
      ciTrabajador: '',
      nombreTrabajador: '',
      cargo: 'EMPLEADO',
      haberBasico: 3300.0,
      totalGanado: 3300.0,
      esDiferenciaSMN: false,
      baseCalculo: 3300.0,
      porcentaje: 10.0,
      montoAporte: 330.0
    };
  }

  recalcularLinea(linea: LineaFormTrabajador): void {
    const tg = Number(linea.totalGanado) || 0;
    linea.esDiferenciaSMN = tg < this.SMN_VIGENTE;
    linea.baseCalculo = linea.esDiferenciaSMN ? Math.max(0, this.SMN_VIGENTE - tg) : tg;
    linea.porcentaje = 10.0;
    linea.montoAporte = Number(((linea.baseCalculo * linea.porcentaje) / 100).toFixed(2));
  }

  agregarTrabajadorManual(): void {
    if (!this.tempTrabajador.nombreTrabajador.trim()) {
      this.toast.advertencia('Ingresa el nombre o CI del trabajador.');
      return;
    }
    this.recalcularLinea(this.tempTrabajador);
    this.lineas.push({ ...this.tempTrabajador });
    this.tempTrabajador = this.crearLineaVacia();
  }

  eliminarLinea(idx: number): void {
    this.lineas.splice(idx, 1);
  }

  guardarPlanillaManual(): void {
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa.');
      return;
    }
    if (this.lineas.length === 0) {
      this.toast.advertencia('Debes añadir al menos un trabajador.');
      return;
    }

    this.guardandoManual = true;
    const datos = {
      periodoGestion: Number(this.periodoGestion),
      periodoMes: Number(this.periodoMes),
      tipoPlanilla: this.tipoPlanilla,
      numeroEmpleados: this.lineas.length,
      observaciones: this.observaciones || 'Planilla registrada manualmente por funcionario en ventanilla CSC',
      lineas: this.lineas.map(l => ({
        ciTrabajador: l.ciTrabajador,
        nombreTrabajador: l.nombreTrabajador,
        cargo: l.cargo,
        haberBasico: Number(l.haberBasico),
        totalGanado: Number(l.totalGanado)
      }))
    };

    this.cotizacionesService.crearPlanilla(this.empresaSeleccionada.mpr_id, datos).subscribe({
      next: (p) => {
        this.guardandoManual = false;
        this.toast.exito(`Planilla #${p.pls_id} creada exitosamente.`);
        this.vistaActiva = 'historial';
        this.cargarPlanillas();
      },
      error: (err) => {
        this.guardandoManual = false;
        this.toast.error(err.error?.message || 'Error al guardar planilla.');
      }
    });
  }

  // --- Auxiliares ---

  nombreMes(num?: number): string {
    const m = this.meses.find(item => item.valor === num);
    return m ? m.nombre : `Mes ${num || ''}`;
  }

  imprimirComprobante(): void {
    window.print();
  }

  // --- VISTA 4: MÉTODOS DE TESORERÍA Y CONCILIACIÓN BANCARIA ---

  cambiarVista(vista: 'seguimiento' | 'ventanilla' | 'historial' | 'manual' | 'tesoreria'): void {
    this.vistaActiva = vista;
    if (vista === 'tesoreria') {
      this.cargarRecibosTesoreria();
    }
  }

  cargarRecibosTesoreria(): void {
    this.cargandoTesoreria = true;
    const params = this.filtroEstadoTesoreria !== 'TODOS' ? { estado: this.filtroEstadoTesoreria } : undefined;
    this.cotizacionesService.listarRecibosTesoreria(params).subscribe({
      next: (res) => {
        this.recibosTesoreria = res.recibos || [];
        this.cargandoTesoreria = false;
      },
      error: () => {
        this.cargandoTesoreria = false;
        this.toast.error('Error al cargar la lista de comprobantes para tesorería.');
      }
    });
  }

  abrirModalConciliar(recibo: ReciboAporte): void {
    this.reciboSeleccionadoTesoreria = recibo;
    this.tesoreriaConciliacionForm = {
      nroDeposito: recibo.nroTransaccion || '',
      banco: 'BANCO UNIÓN S.A.',
      cuentaCorriente: '10000004671158',
      fechaDeposito: recibo.fechaDepositoReportada ? new Date(recibo.fechaDepositoReportada).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10),
      montoDepositado: Number(recibo.montoDepositadoReportado || recibo.totalLiquidado || 0),
      observaciones: 'Conciliación bancaria verificada en Cta. Cte. Banco Unión 10000004671158.'
    };
    this.modalConciliarAbierto = true;
  }

  cerrarModalConciliar(): void {
    this.modalConciliarAbierto = false;
    this.reciboSeleccionadoTesoreria = null;
  }

  confirmarEmisionReciboOficial(): void {
    if (!this.reciboSeleccionadoTesoreria) return;
    if (!this.tesoreriaConciliacionForm.nroDeposito.trim()) {
      this.toast.advertencia('Ingrese el N° de depósito o comprobante de Banco Unión.');
      return;
    }
    if (this.tesoreriaConciliacionForm.montoDepositado <= 0) {
      this.toast.advertencia('El monto depositado debe ser mayor a 0.');
      return;
    }

    this.conciliandoTesoreria = true;
    const payload = {
      reciboAporteId: this.reciboSeleccionadoTesoreria.id,
      nroDepositoTransferencia: this.tesoreriaConciliacionForm.nroDeposito,
      banco: this.tesoreriaConciliacionForm.banco,
      cuentaCorriente: this.tesoreriaConciliacionForm.cuentaCorriente,
      fechaDeposito: this.tesoreriaConciliacionForm.fechaDeposito,
      importeDepositadoBs: this.tesoreriaConciliacionForm.montoDepositado,
      observaciones: this.tesoreriaConciliacionForm.observaciones
    };

    this.cotizacionesService.emitirReciboOficial(payload).subscribe({
      next: (reciboActualizado) => {
        this.conciliandoTesoreria = false;
        this.modalConciliarAbierto = false;
        this.reciboEmitidoExitoso = reciboActualizado;
        this.ultimoRocEmitido = reciboActualizado.reciboOficial || null;
        this.toast.exito(`¡Recibo Oficial de Ingreso emitido con correlativo ${this.ultimoRocEmitido?.nroReciboOficial || ''}!`);

        // Descarga automática del Excel institucional con ambas hojas (RECIBO APORTES y RECIBO OFICIAL)
        this.descargarExcel(reciboActualizado.id);

        this.cargarRecibosTesoreria();
      },
      error: (err) => {
        this.conciliandoTesoreria = false;
        this.toast.error(err.error?.message || 'Error al emitir Recibo Oficial de Ingreso');
      }
    });
  }

  generarReciboAporteCotizaciones(planillaId: number): void {
    this.cotizacionesService.generarReciboAporte({ planillaId }).subscribe({
      next: (recibo) => {
        this.toast.exito(`Recibo de Aporte N° ${recibo.id} generado exitosamente.`);
        // Descarga automática del Excel
        this.descargarExcel(recibo.id);
        if (this.empresaSeleccionada) {
          this.cargarPlanillas();
        }
        if (this.tramiteCutEncontrado) {
          this.tramiteCutEncontrado.reciboAporte = recibo;
        }
      },
      error: (err) => {
        this.toast.error(err.error?.message || 'Error al generar Recibo de Aporte');
      }
    });
  }

  descargarExcel(reciboId: number): void {
    this.cotizacionesService.descargarExcelRecibo(reciboId).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `RECIBOS_OFICIALES_CSCyRA_${reciboId}.xlsx`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);
        this.toast.exito('Descarga de Excel institucional completada.');
      },
      error: () => {
        this.toast.error('Error al descargar el archivo Excel institucional.');
      }
    });
  }

  imprimirRecibos(reciboId: number, tipo?: 'aportes' | 'caja'): void {
    const url = this.cotizacionesService.obtenerUrlPdfRecibos(reciboId, tipo);
    window.open(url, '_blank');
  }

  cerrarModalExitoRoc(): void {
    this.reciboEmitidoExitoso = null;
    this.ultimoRocEmitido = null;
  }
}
