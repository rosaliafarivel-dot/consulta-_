import { Component, OnInit } from '@angular/core';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { Empresa } from '../../../core/models/persona.model';
import {
  MatrizControlAportes,
  LiquidacionMora,
  BloqueoMora,
  EstadoAporteMatriz
} from '../../../core/models/cotizaciones.model';
import { ToastService } from '../../../shared/services/toast.service';

interface MesMatrizView {
  mesNumero: number;
  nombreMes: string;
  registro?: MatrizControlAportes;
  estado: EstadoAporteMatriz;
  fechaVencimiento?: string;
  montoAporte: number;
  fechaPago?: string | null;
  diasAtraso?: number;
}

@Component({
  standalone: false,
  selector: 'app-matriz',
  templateUrl: './matriz.page.html',
  styleUrls: ['./matriz.page.scss']
})
export class MatrizPage implements OnInit {
  empresas: Empresa[] = [];
  empresaSeleccionada: Empresa | null = null;
  cargandoEmpresas = false;

  gestion = new Date().getFullYear();
  cargandoMatriz = false;
  matrizOriginal: MatrizControlAportes[] = [];
  mesesMatriz: MesMatrizView[] = [];

  bloqueo: BloqueoMora | null = null;
  cargandoBloqueo = false;

  // Modal / Vista de Liquidación de Mora
  mostrarModalLiquidacion = false;
  mesEnLiquidacion: MesMatrizView | null = null;
  liquidacionResultado: LiquidacionMora | null = null;
  calculandoMora = false;

  // Parámetros de liquidación editables
  paramsMora = {
    ufvVencimiento: 2.4512,
    ufvLiquidacion: 2.5184,
    tasaInteresBcb: 4.5
  };

  // Modal de levantamiento de bloqueo
  mostrarModalLevantarBloqueo = false;
  motivoLevantamiento = '';
  levantandoBloqueo = false;

  readonly nombresMeses = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
  ];

  constructor(
    private cotizacionesService: CotizacionesService,
    private padronService: PadronService,
    private toast: ToastService
  ) {}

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
        this.toast.error('Error al cargar la lista de empresas');
      }
    });
  }

  seleccionarEmpresa(emp: Empresa): void {
    this.empresaSeleccionada = emp;
    this.cargarMatriz();
    this.consultarBloqueo();
  }

  consultarBloqueo(): void {
    if (!this.empresaSeleccionada) return;
    this.cargandoBloqueo = true;
    this.cotizacionesService.consultarBloqueo(this.empresaSeleccionada.mpr_id).subscribe({
      next: b => {
        this.bloqueo = b;
        this.cargandoBloqueo = false;
      },
      error: () => {
        this.cargandoBloqueo = false;
      }
    });
  }

  cargarMatriz(): void {
    if (!this.empresaSeleccionada) return;
    this.cargandoMatriz = true;
    this.cotizacionesService.obtenerMatriz(this.empresaSeleccionada.mpr_id).subscribe({
      next: data => {
        this.matrizOriginal = data || [];
        this.construirMatriz12Meses();
        this.cargandoMatriz = false;
      },
      error: () => {
        this.cargandoMatriz = false;
        this.toast.error('Error al consultar la matriz de aportes');
      }
    });
  }

  construirMatriz12Meses(): void {
    const filtrados = this.matrizOriginal.filter(m => m.periodoGestion === Number(this.gestion));
    const hoyIso = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/La_Paz',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());

    this.mesesMatriz = this.nombresMeses.map((nombre, idx) => {
      const mesNum = idx + 1;
      const encontrado = filtrados.find(m => m.periodoMes === mesNum);

      if (encontrado) {
        return {
          mesNumero: mesNum,
          nombreMes: nombre,
          registro: encontrado,
          estado: encontrado.estadoAporte,
          fechaVencimiento: encontrado.fechaVencimiento,
          montoAporte: Number(encontrado.montoAdeudado || 0),
          fechaPago: encontrado.fechaPago
        };
      }

      // Si aún no hay registro en la BD para este mes de la gestión:
      const afStr = this.empresaSeleccionada?.mpr_fecha_afiliacion
        ? String(this.empresaSeleccionada.mpr_fecha_afiliacion).slice(0, 10)
        : null;
      const afIdx = afStr && /^\d{4}-\d{2}/.test(afStr)
        ? Number(afStr.slice(0, 4)) * 12 + Number(afStr.slice(5, 7))
        : null;
      const esPrevioAfiliacion = afIdx !== null && (Number(this.gestion) * 12 + mesNum) < afIdx;

      // Vencimiento estándar: último día calendario del mes siguiente (sin retroceder fines de semana ni feriados)
      const fechaVenc = new Date(Date.UTC(Number(this.gestion), mesNum + 1, 0));
      const fechaVencStr = fechaVenc.toISOString().slice(0, 10);
      const enMora = hoyIso > fechaVencStr;

      return {
        mesNumero: mesNum,
        nombreMes: nombre,
        estado: esPrevioAfiliacion ? 'NO_AFILIADA' : (enMora ? 'EN_MORA' : 'PENDIENTE'),
        fechaVencimiento: esPrevioAfiliacion ? undefined : fechaVencStr,
        montoAporte: 0,
        fechaPago: null
      };
    });
  }

  // ─── Estadísticas de la Matriz ──────────────────────────────────────

  get mesesEnMora(): number {
    return this.mesesMatriz.filter(m => m.estado === 'EN_MORA').length;
  }

  get mesesPagados(): number {
    return this.mesesMatriz.filter(m => m.estado === 'VIGENTE').length;
  }

  get mesesPendientes(): number {
    return this.mesesMatriz.filter(m => m.estado === 'PENDIENTE').length;
  }

  get tieneAlertaCritica(): boolean {
    return this.mesesEnMora >= 3 || (this.bloqueo?.blm_estado === 'ACTIVO');
  }

  // ─── Liquidación de Mora DS 25714 ───────────────────────────────────

  abrirLiquidacion(mes: MesMatrizView): void {
    this.mesEnLiquidacion = mes;
    this.mostrarModalLiquidacion = true;
    this.liquidacionResultado = null;

    if (mes.registro?.planillaSalariosId) {
      this.ejecutarLiquidacionMora(mes.registro.planillaSalariosId);
    } else {
      // Simulación en vivo si aún no tiene planilla formal vinculada
      this.simularLiquidacionGenerica(mes);
    }
  }

  ejecutarLiquidacionMora(planillaId: number): void {
    this.calculandoMora = true;
    this.cotizacionesService
      .liquidarMora(planillaId, {
        ufvVencimiento: this.paramsMora.ufvVencimiento,
        ufvLiquidacion: this.paramsMora.ufvLiquidacion,
        tasaInteresBcb: this.paramsMora.tasaInteresBcb
      })
      .subscribe({
        next: res => {
          this.liquidacionResultado = res;
          this.calculandoMora = false;
        },
        error: () => {
          this.calculandoMora = false;
          this.toast.error('No se pudo liquidar la mora con el servidor');
        }
      });
  }

  simularLiquidacionGenerica(mes: MesMatrizView): void {
    const capital = mes.montoAporte > 0 ? mes.montoAporte : 3300.0;
    const factorUfv = this.paramsMora.ufvLiquidacion / this.paramsMora.ufvVencimiento;
    const actualizado = capital * factorUfv;
    const diasMora = 45; // Estimado por defecto
    const intereses = actualizado * (this.paramsMora.tasaInteresBcb / 100 / 365) * diasMora;
    const multa = intereses * 0.1; // 10% sobre intereses (DS 25714)
    const total = actualizado + intereses + multa;

    this.liquidacionResultado = {
      lqm_id: 0,
      lqm_planilla_salarios_id: 0,
      lqm_fecha_liquidacion: new Date().toISOString().slice(0, 10),
      lqm_dias_mora: diasMora,
      lqm_ufv_vencimiento: this.paramsMora.ufvVencimiento,
      lqm_ufv_liquidacion: this.paramsMora.ufvLiquidacion,
      lqm_tasa_interes_bcb: this.paramsMora.tasaInteresBcb,
      lqm_monto_capital_original: capital,
      lqm_monto_actualizado_ufv: Number(actualizado.toFixed(2)),
      lqm_monto_intereses: Number(intereses.toFixed(2)),
      lqm_monto_multa_mora: Number(multa.toFixed(2)),
      lqm_monto_total_deuda: Number(total.toFixed(2)),
      lqm_estado: 'CALCULADO'
    };
  }

  cerrarModalLiquidacion(): void {
    this.mostrarModalLiquidacion = false;
    this.mesEnLiquidacion = null;
    this.liquidacionResultado = null;
  }

  // ─── Levantar Bloqueo Preventivo ────────────────────────────────────

  abrirLevantarBloqueo(): void {
    this.motivoLevantamiento = '';
    this.mostrarModalLevantarBloqueo = true;
  }

  confirmarLevantarBloqueo(): void {
    if (!this.empresaSeleccionada || !this.motivoLevantamiento.trim()) {
      this.toast.advertencia('Ingresa el motivo legal o administrativo de levantamiento');
      return;
    }
    this.levantandoBloqueo = true;
    this.cotizacionesService
      .levantarBloqueo(this.empresaSeleccionada.mpr_id, this.motivoLevantamiento)
      .subscribe({
        next: () => {
          this.levantandoBloqueo = false;
          this.mostrarModalLevantarBloqueo = false;
          this.toast.exito('Bloqueo de mora levantado exitosamente');
          this.consultarBloqueo();
        },
        error: () => {
          this.levantandoBloqueo = false;
          this.toast.error('Error al levantar el bloqueo');
        }
      });
  }
}
