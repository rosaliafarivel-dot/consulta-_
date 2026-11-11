import { Component, OnInit } from '@angular/core';
import { RegistroSeguimiento } from './seguimiento-planillas.service';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import { PlanillaSalarios } from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';

@Component({
  standalone: false,
  selector: 'app-planillas',
  templateUrl: './planillas.page.html',
  styleUrls: ['./planillas.page.scss']
})
export class PlanillasPage implements OnInit {
  // Navegación de 3 Vistas Especializadas (Seguimiento, Ventanilla e Historial)
  vistaActiva: 'seguimiento' | 'ventanilla' | 'historial' = 'seguimiento';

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

  // --- Auxiliares ---

  nombreMes(num?: number): string {
    const m = this.meses.find(item => item.valor === num);
    return m ? m.nombre : `Mes ${num || ''}`;
  }

  imprimirComprobante(): void {
    window.print();
  }

  cambiarVista(vista: 'seguimiento' | 'ventanilla' | 'historial'): void {
    this.vistaActiva = vista;
  }
}
