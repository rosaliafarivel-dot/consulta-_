import { Component } from '@angular/core';
import { Subscription } from 'rxjs';
import { ConfirmService } from '../../../../shared/services/confirm.service';
import { AccionTabla, ColumnaTabla } from '../../../../shared/components/data-table/data-table.component';
import { AlmacenMedicamentosService } from '../../../../core/services/almacen-medicamentos.service';
import { AlmMedCierreHistorial, AlmMedResumenMensual } from '../../../../core/models/almacen-medicamentos.model';

@Component({
  standalone: false,
  selector: 'app-alm-med-cierre-mensual',
  templateUrl: './cierre-mensual.page.html',
  styleUrls: ['./cierre-mensual.page.scss'],
})
export class CierreMensualPage {
  readonly puedeOperar = this.almService.puedeOperar;
  periodo = this.almService.hoy.slice(0, 7);
  almacen = this.almService.almacenInicial;
  private consulta?: Subscription;
  observacion = '';

  resumen: AlmMedResumenMensual | null = null;
  historial: AlmMedCierreHistorial[] = [];
  cargando = false;
  cerrando = false;
  mensaje = '';
  error = '';

  columnasTablaA: ColumnaTabla[] = [
    { clave: 'numero', titulo: 'N.º', alineacion: 'center', numerico: true },
    { clave: 'grupo', titulo: 'Partida / Grupo Oficial' },
    { clave: 'saldoAnteriorFmt', titulo: 'Saldo Ant. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'transferenciasFmt', titulo: 'Transf. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'comprasLocalesFmt', titulo: 'Compra Local (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'totalIngresosFmt', titulo: 'Tot. Ing. (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'egresosFmt', titulo: 'Egresos (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'saldoMesFmt', titulo: 'Saldo Mes (Bs.)', alineacion: 'end', numerico: true },
  ];

  columnasTablaB: ColumnaTabla[] = [
    { clave: 'numero', titulo: 'N.º', alineacion: 'center', numerico: true },
    { clave: 'grupo', titulo: 'Grupo Oficial' },
    { clave: 'cantIni', titulo: 'Cant. Ini.', alineacion: 'end', numerico: true },
    { clave: 'cantEnt', titulo: 'Cant. Ent.', alineacion: 'end', numerico: true },
    { clave: 'cantSal', titulo: 'Cant. Sal.', alineacion: 'end', numerico: true },
    { clave: 'cantFin', titulo: 'Cant. Fin.', alineacion: 'end', numerico: true },
    { clave: 'valFin', titulo: 'Valor Final (Bs.)', alineacion: 'end', numerico: true },
  ];

  columnasHistorial: ColumnaTabla[] = [
    { clave: 'periodoMes', titulo: 'Periodo' },
    { clave: 'almacen', titulo: 'Almacén' },
    { clave: 'totalItems', titulo: 'Ítems', alineacion: 'end', numerico: true },
    { clave: 'saldoFmt', titulo: 'Saldo Mes (Bs.)', alineacion: 'end', numerico: true },
    { clave: 'usuario', titulo: 'Cerrado por' },
    { clave: 'estado', titulo: 'Estado' },
  ];

  accionesHistorial: AccionTabla[] = [
    { id: 'pdf', icono: 'document-outline', titulo: 'PDF del cierre', tono: 'primary' },
    { id: 'excel', icono: 'grid-outline', titulo: 'Excel del cierre', tono: 'success' },
  ];

  constructor(private almService: AlmacenMedicamentosService, private confirm: ConfirmService) {}

  ionViewWillEnter(): void {
    this.cargarResumen();
    this.cargarHistorial();
  }

  get filasTablaA(): Record<string, any>[] {
    return (this.resumen?.tablaA || []).map((r) => ({
      ...r,
      saldoAnteriorFmt: r.saldoAnterior.toFixed(2),
      transferenciasFmt: r.transferencias.toFixed(2),
      comprasLocalesFmt: r.comprasLocales.toFixed(2),
      totalIngresosFmt: r.totalIngresos.toFixed(2),
      egresosFmt: r.egresos.toFixed(2),
      saldoMesFmt: r.saldoMes.toFixed(2),
    }));
  }

  get filasTablaB(): Record<string, any>[] {
    return (this.resumen?.tablaB || []).map((r) => ({
      numero: r.numero,
      grupo: r.grupo,
      cantIni: r.cantidades.saldoInicial.toFixed(0),
      cantEnt: r.cantidades.entradas.toFixed(0),
      cantSal: r.cantidades.salidas.toFixed(0),
      cantFin: r.cantidades.saldoFinal.toFixed(0),
      valFin: r.valores.saldoFinal.toFixed(2),
    }));
  }

  get filasHistorial(): Record<string, any>[] {
    return this.historial.map((h) => ({
      ...h,
      periodoMes: h.periodo.slice(0, 7),
      saldoFmt: Number(h.importeSaldoMes).toFixed(2),
      usuario: h.usuario || '—',
    }));
  }

  cargarResumen(): void {
    this.consulta?.unsubscribe();
    this.resumen = null;
    this.cargando = true;
    this.error = '';
    this.consulta = this.almService.obtenerResumenMensual(this.periodo, this.almacen).subscribe({
      next: (data) => {
        this.resumen = data;
        this.cargando = false;
      },
      error: (err) => {
        this.error = err?.error?.error?.message || 'Error al calcular el resumen mensual.';
        this.cargando = false;
      },
    });
  }

  cargarHistorial(): void {
    this.almService.listarCierresMensuales().subscribe((d) => (this.historial = d));
  }

  async congelarCierre(): Promise<void> {
    if (!this.puedeOperar || this.cerrando || this.resumen?.meta.estado !== 'PRELIMINAR') return;
    const confirmado = await this.confirm.confirmar({
      titulo: 'Congelar cierre mensual',
      mensaje: `Al cerrar ${this.periodo} se bloquearán los ingresos, salidas y reembolsos de ese mes.`,
      textoConfirmar: 'Congelar cierre'
    });
    if (!confirmado) return;
    this.cerrando = true;
    this.error = '';
    this.mensaje = '';
    this.almService
      .congelarCierreMensual({ periodo: this.periodo, almacen: this.almacen, observacion: this.observacion || undefined })
      .subscribe({
        next: () => {
          this.mensaje = `Cierre mensual ${this.periodo} congelado correctamente.`;
          this.cerrando = false;
          this.cargarResumen();
          this.cargarHistorial();
        },
        error: (err) => {
          this.error = err?.error?.error?.message || 'No se pudo congelar el cierre mensual.';
          this.cerrando = false;
        },
      });
  }

  exportarExcelResumen(): void {
    this.almService
      .descargarArchivo('/resumen-mensual/excel', { periodo: this.periodo, almacen: this.almacen })
      .subscribe((b) => this.almService.guardarBlob(b, `balance-mensual-${this.periodo}.xlsx`));
  }

  onAccionHistorial(ev: { accion: string; fila: Record<string, any> }): void {
    const id = Number(ev.fila['id']);
    const periodo = String(ev.fila['periodoMes'] || id);
    if (ev.accion === 'pdf') {
      this.almService
        .descargarArchivo(`/cierres-mensuales/${id}/pdf`)
        .subscribe((b) => this.almService.guardarBlob(b, `cierre-mensual-${periodo}.pdf`));
    } else if (ev.accion === 'excel') {
      this.almService
        .descargarArchivo(`/cierres-mensuales/${id}/excel`)
        .subscribe((b) => this.almService.guardarBlob(b, `cierre-mensual-${periodo}.xlsx`));
    }
  }
}
