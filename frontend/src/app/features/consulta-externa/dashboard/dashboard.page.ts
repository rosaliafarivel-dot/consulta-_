import { Component, OnDestroy, OnInit } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { catchError, switchMap, takeUntil } from 'rxjs/operators';
import { Interconsulta } from '../../../core/models/clinico.model';
import { InterconsultaService } from '../../../core/services/interconsulta.service';
import { ToastService } from '../../../shared/services/toast.service';
import {
  VisorPdfDocumento,
  abrirVisorEnPestana,
  crearVisorPdf,
  descargarVisorPdf,
  revocarVisorPdf,
} from '../../../core/utils/pdf-visor.util';

@Component({
  standalone: false,
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss']
})
export class DashboardPage implements OnInit, OnDestroy {
  cargando = true;
  readonly fechaHoy = this.fechaLocalHoy();
  jornada = this.fechaHoy;
  soloFechaSeleccionada = false;

  derivacionesExternas: Interconsulta[] = [];
  derivacionesEmitidasHoy = 0;
  derivacionesPendientesRetorno = 0;
  derivacionesMes = 0;

  generandoPdf = false;
  visorPdf: VisorPdfDocumento | null = null;

  private readonly recargar$ = new BehaviorSubject<void>(undefined);
  private readonly destruir$ = new Subject<void>();

  constructor(
    private interconsultaSrv: InterconsultaService,
    private toastService: ToastService,
    private router: Router,
    private sanitizer: DomSanitizer
  ) {}

  ngOnDestroy(): void {
    this.destruir$.next();
    this.destruir$.complete();
    revocarVisorPdf(this.visorPdf);
  }

  ngOnInit(): void {
    this.recargar$.pipe(
      switchMap(() => {
        this.cargando = true;
        return this.interconsultaSrv.recargarInterconsultas().pipe(
          catchError(() => of([] as Interconsulta[]))
        );
      }),
      takeUntil(this.destruir$)
    ).subscribe({
      next: lista => {
        this.derivacionesExternas = lista
          .filter(ic =>
            ic.itc_tipo_derivacion === 'EXTERNA' ||
            ic.itc_tipo_derivacion === 'TRANSFERENCIA' ||
            Boolean(ic.itc_numero_dm11)
          )
          .sort((a, b) => b.itc_id - a.itc_id);
        this.recalcularMetricas();
        this.cargando = false;
      },
      error: () => {
        this.derivacionesExternas = [];
        this.recalcularMetricas();
        this.cargando = false;
      }
    });
  }

  ionViewWillEnter(): void {
    this.recargar$.next();
  }

  get esHoy(): boolean {
    return this.jornada === this.fechaHoy;
  }

  get derivacionesMostradas(): Interconsulta[] {
    if (!this.soloFechaSeleccionada) {
      return this.derivacionesExternas.slice(0, 30);
    }
    return this.derivacionesExternas.filter(
      ic => (ic.itc_fecha_solicitud || '').slice(0, 10) === this.jornada
    );
  }

  cambiarFecha(fecha: string): void {
    const limpia = (fecha || '').trim();
    if (!limpia) return;
    this.jornada = limpia;
    this.soloFechaSeleccionada = true;
    this.recalcularMetricas();
  }

  verTodasRecientes(): void {
    this.soloFechaSeleccionada = false;
  }

  irAHoy(): void {
    this.jornada = this.fechaHoy;
    this.soloFechaSeleccionada = true;
    this.recalcularMetricas();
  }

  recargar(): void {
    this.recargar$.next();
  }

  irANuevaDerivacion(): void {
    void this.router.navigate(['/consulta-externa/interconsultas'], {
      queryParams: { nuevo: '1' }
    });
  }

  irADetalleDerivaciones(): void {
    void this.router.navigate(['/consulta-externa/interconsultas'], {
      queryParams: { tipo: 'EXTERNA' }
    });
  }

  verPdf(ic: Interconsulta): void {
    if (!ic?.itc_id || this.generandoPdf) return;
    this.generandoPdf = true;
    this.interconsultaSrv.descargarHojaDerivacionPdf(ic.itc_id).subscribe({
      next: resp => {
        this.generandoPdf = false;
        const blob = resp.body;
        if (!blob) return;
        const codigo = ic.itc_numero_dm11 || ic.itc_codigo_derivacion || `DM11-${ic.itc_id}`;
        const tipoEtiqueta = ic.itc_tipo_derivacion === 'TRANSFERENCIA'
          ? 'Hoja de Transferencia Médica'
          : 'Form. DM-11 — Solicitud de Atención Externa';
        revocarVisorPdf(this.visorPdf);
        this.visorPdf = crearVisorPdf(this.sanitizer, blob, `${tipoEtiqueta} (${codigo})`, `${codigo}.pdf`);
      },
      error: err => {
        this.generandoPdf = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo abrir el PDF de la derivación.');
      }
    });
  }

  cerrarVisorPdf(): void {
    revocarVisorPdf(this.visorPdf);
    this.visorPdf = null;
  }

  descargarPdfActual(): void {
    descargarVisorPdf(this.visorPdf);
  }

  abrirPdfNuevaPestana(): void {
    abrirVisorEnPestana(this.visorPdf);
  }

  codigoDerivacion(ic: Interconsulta): string {
    return ic.itc_numero_dm11 || ic.itc_codigo_derivacion || `DER-${ic.itc_id}`;
  }

  destinoDerivacion(ic: Interconsulta): string {
    return ic.itc_consultor_externo?.cst_nombre_completo
      || ic.itc_destino_transferencia
      || ic.itc_especialidad_nombre
      || 'Consultor / Centro Externo';
  }

  etiquetaTipo(ic: Interconsulta): string {
    return ic.itc_tipo_derivacion === 'TRANSFERENCIA' ? 'Transferencia' : 'Form. DM-11';
  }

  colorEstado(estado: string): string {
    return ({ pendiente: 'warning', aceptada: 'primary', rechazada: 'danger', resuelta: 'success' } as Record<string, string>)[estado] ?? 'medium';
  }

  iconoEstado(estado: string): string {
    return ({
      pendiente: 'time-outline',
      aceptada: 'checkmark-circle-outline',
      rechazada: 'close-circle-outline',
      resuelta: 'checkmark-done-outline'
    } as Record<string, string>)[estado] ?? 'ellipse-outline';
  }

  etiquetaEstado(estado: string): string {
    return ({
      pendiente: 'Pendiente retorno',
      aceptada: 'En curso',
      rechazada: 'Rechazada',
      resuelta: 'Atendido / Retorno'
    } as Record<string, string>)[estado] ?? estado;
  }

  private recalcularMetricas(): void {
    const mesRef = this.jornada.slice(0, 7);
    this.derivacionesEmitidasHoy = this.derivacionesExternas.filter(
      ic => (ic.itc_fecha_solicitud || '').slice(0, 10) === this.jornada
    ).length;
    this.derivacionesPendientesRetorno = this.derivacionesExternas.filter(
      ic => ic.itc_estado !== 'resuelta' && ic.itc_estado !== 'rechazada'
    ).length;
    this.derivacionesMes = this.derivacionesExternas.filter(
      ic => (ic.itc_fecha_solicitud || '').slice(0, 7) === mesRef
    ).length;
  }

  private fechaLocalHoy(): string {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
}
