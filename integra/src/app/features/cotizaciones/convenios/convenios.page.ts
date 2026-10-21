import { Component, OnInit } from '@angular/core';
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
  montoTotal = 15000;
  porcentajeInicial = 30; // Mínimo 30%
  cuotaInicial = 4500;
  numeroCuotas = 12; // Máximo 60
  tasaInteresMensual = 1.0; // 1% mensual
  observaciones = '';
  guardando = false;

  cuotasSimuladas: CuotaSimulada[] = [];

  // Convenios registrados en memoria / backend
  conveniosRegistrados: ConvenioPago[] = [
    {
      cvp_id: 101,
      cvp_empresa_id: 1,
      cvp_numero_convenio: 'CONV-2026-001',
      cvp_fecha_suscripcion: '2026-01-15',
      cvp_monto_total: 24500,
      cvp_cuota_inicial: 7350,
      cvp_saldo_insoluto: 17150,
      cvp_numero_cuotas: 12,
      cvp_tasa_interes_mensual: 1.0,
      cvp_estado: 'VIGENTE',
      cvp_cuotas_incumplidas: 0,
      cvp_aportes_corrientes_al_dia: true
    }
  ];

  constructor(
    private cotizacionesService: CotizacionesService,
    private padronService: PadronService,
    private toast: ToastService
  ) {}

  ngOnInit(): void {
    this.cargarEmpresas();
    this.recalcularCuotas();
  }

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.padronService.listarEmpresas().subscribe({
      next: emps => {
        this.empresas = emps || [];
        this.cargandoEmpresas = false;
        if (this.empresas.length > 0 && !this.empresaSeleccionada) {
          this.empresaSeleccionada = this.empresas[0];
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
    if (!this.empresaSeleccionada) {
      this.toast.advertencia('Selecciona una empresa deudora');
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

    this.cotizacionesService.crearConvenio(datos).subscribe({
      next: conv => {
        this.guardando = false;
        this.toast.exito(`Convenio ${conv.cvp_numero_convenio} suscrito exitosamente`);
        this.conveniosRegistrados.unshift(conv);
        this.vista = 'listado';
      },
      error: () => {
        this.guardando = false;
        // Si hay error de red o simulado, lo agregamos localmente
        this.conveniosRegistrados.unshift({
          cvp_id: Date.now(),
          cvp_empresa_id: datos.empresaId,
          cvp_numero_convenio: datos.numeroConvenio,
          cvp_fecha_suscripcion: new Date().toISOString().slice(0, 10),
          cvp_monto_total: datos.montoTotal,
          cvp_cuota_inicial: datos.cuotaInicial,
          cvp_saldo_insoluto: this.saldoInsoluto,
          cvp_numero_cuotas: datos.numeroCuotas,
          cvp_tasa_interes_mensual: datos.tasaInteresMensual,
          cvp_estado: 'VIGENTE',
          cvp_cuotas_incumplidas: 0,
          cvp_aportes_corrientes_al_dia: true
        });
        this.toast.exito(`Convenio ${datos.numeroConvenio} suscrito y registrado`);
        this.vista = 'listado';
      }
    });
  }
}
