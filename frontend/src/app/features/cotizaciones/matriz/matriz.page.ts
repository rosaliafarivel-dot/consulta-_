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
  estado: EstadoAporteMatriz | 'SIN_REGISTRO';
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
  readonly gestiones = Array.from({ length: this.gestion - 1948 }, (_, i) => this.gestion + 1 - i);
  errorBloqueo = false;
  private consulta = 0;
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
    const empresaId = this.empresaSeleccionada.mpr_id;
    this.bloqueo = null;
    this.errorBloqueo = false;
    this.cargandoBloqueo = true;
    this.cotizacionesService.consultarBloqueo(this.empresaSeleccionada.mpr_id).subscribe({
      next: b => {
        if (empresaId !== this.empresaSeleccionada?.mpr_id) return;
        this.bloqueo = b;
        this.cargandoBloqueo = false;
      },
      error: () => {
        if (empresaId !== this.empresaSeleccionada?.mpr_id) return;
        this.errorBloqueo = true;
        this.cargandoBloqueo = false;
      }
    });
  }

  cargarMatriz(): void {
    if (!this.empresaSeleccionada) return;
    const consulta = ++this.consulta;
    this.mesesMatriz = [];
    this.cargandoMatriz = true;
    this.cotizacionesService.obtenerMatriz(this.empresaSeleccionada.mpr_id, this.gestion).subscribe({
      next: data => {
        if (consulta !== this.consulta) return;
        this.matrizOriginal = data || [];
        this.construirMatriz12Meses();
        this.cargandoMatriz = false;
      },
      error: () => {
        if (consulta !== this.consulta) return;
        this.cargandoMatriz = false;
        this.toast.error('Error al consultar la matriz de aportes');
      }
    });
  }

  construirMatriz12Meses(): void {
    const filtrados = this.matrizOriginal.filter(m => m.periodoGestion === Number(this.gestion));


    this.mesesMatriz = this.nombresMeses.map((nombre, idx) => {
      const mesNum = idx + 1;
      const encontrado = filtrados.find(m => m.periodoMes === mesNum);

      if (encontrado?.id) {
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

      return {
        mesNumero: mesNum,
        nombreMes: nombre,
        estado: esPrevioAfiliacion ? 'NO_AFILIADA' : 'SIN_REGISTRO',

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
    return this.bloqueo?.blm_estado === 'ACTIVO';
  }

  // ─── Liquidación de Mora DS 25714 ───────────────────────────────────

  abrirLiquidacion(mes: MesMatrizView): void {
    this.mesEnLiquidacion = mes;
    this.mostrarModalLiquidacion = true;
    this.liquidacionResultado = null;

  }

  ejecutarLiquidacionMora(planillaId: number): void {
    this.calculandoMora = true;
    this.cotizacionesService
      .liquidarMora(planillaId)
      .subscribe({
        next: res => {
          this.liquidacionResultado = res;
          this.calculandoMora = false;
        },
        error: e => {
          this.calculandoMora = false;
          this.toast.error(e.error?.error?.message || 'No se pudo liquidar la mora con el servidor');
        }
      });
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
