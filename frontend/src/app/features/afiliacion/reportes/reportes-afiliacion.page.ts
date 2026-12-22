import { Component, DestroyRef, ElementRef, OnInit, ViewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, distinctUntilChanged, forkJoin, map, of, Subscription, switchMap, tap } from 'rxjs';
import { Afiliacion, Paciente, PacienteBeneficiario, Pagina } from '../../../core/models/persona.model';
import { AuthService } from '../../../core/services/auth.service';
import { IncapacidadesService } from '../../../core/services/incapacidades.service';
import { PadronService, TablaCuadroAfiliacion } from '../../../core/services/padron.service';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';
import { CONDICIONES, ETIQUETA_PARENTESCO, ETIQUETA_RELACION } from '../estados-afiliacion';

interface ReporteFamiliar {
  titular: Paciente;
  afiliacion: Afiliacion | null;
  beneficiarios: PacienteBeneficiario[];
  fechaEmision: Date;
}

@Component({
  standalone: false,
  selector: 'app-reportes-afiliacion',
  templateUrl: './reportes-afiliacion.page.html',
  styleUrls: ['./reportes-afiliacion.page.scss'],
})
export class ReportesAfiliacionPage implements OnInit {
  @ViewChild('reporteImprimible', { read: ElementRef }) private reporteImprimible?: ElementRef<HTMLElement>;

  readonly logoImpresion = new URL('assets/brand/integra-logo.png', document.baseURI).href;
  readonly parentescos = ETIQUETA_PARENTESCO;
  readonly estadosRelacion = ETIQUETA_RELACION;
  readonly puedeConsultarLegado: boolean;

  vista: 'mensual' | 'familiar' = 'mensual';
  desdeFichaTitular = false;
  tipoCuadro = 'empresas';
  periodoCuadro = new Intl.DateTimeFormat('en-CA', {timeZone:'America/La_Paz',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()).slice(0,7);
  generandoCuadro = false;
  errorCuadro = '';
  generandoBajas = false;
  errorBajas = '';
  generandoIncapacidades = false;
  errorIncapacidades = '';
  tablas: TablaCuadroAfiliacion[] = [];
  tabla?: TablaCuadroAfiliacion;
  paginaTabla = 1;
  readonly filasPorPagina = 25;
  cargandoTablas = false;
  errorTablas = '';
  private consultaTablas?: Subscription;

  consultarTablas(): void {
    this.consultaTablas?.unsubscribe();
    this.tablas = [];
    this.tabla = undefined;
    this.errorTablas = '';
    this.cargandoTablas = false;
    if (!/^\d{4}-\d{2}$/.test(this.periodoCuadro)) return;
    const [gestion, mes] = this.periodoCuadro.split('-').map(Number);
    this.cargandoTablas = true;
    this.consultaTablas = this.padron.tablasCuadroAfiliacion(this.tipoCuadro, gestion, mes)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: tablas => {
          this.tablas = tablas;
          this.tabla = tablas[0];
          this.paginaTabla = 1;
          this.cargandoTablas = false;
        },
        error: () => {
          this.errorTablas = 'No se pudieron cargar los cuadros. Revisa el mes de corte e intenta de nuevo.';
          this.cargandoTablas = false;
        },
      });
  }

  descargarCuadro(): void {
    if (this.generandoCuadro || !this.periodoCuadro) return;
    const [gestion,mes] = this.periodoCuadro.split('-').map(Number);
    const nombre = 'Afiliaciones-' + this.tipoCuadro + '-' + this.periodoCuadro + '.xlsx';
    this.generandoCuadro = true;
    this.errorCuadro = '';
    this.padron.cuadroAfiliacion(this.tipoCuadro, gestion, mes).subscribe({
      next: blob => {
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(blob);
        enlace.download = nombre;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
        this.generandoCuadro = false;
      },
      error: () => { this.errorCuadro = 'No se pudo generar el cuadro de afiliación.'; this.generandoCuadro = false; },
    });
  }

  tipoBajas = 'todos';
  frecuenciaBajas = 'mensual';
  fechaBajas = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
  get periodoBajas(): string {
    return this.frecuenciaBajas === 'mensual' ? this.periodoCuadro : this.fechaBajas;
  }

  descargarCorrelativosBajas(): void {
    if (!this.periodoBajas || this.generandoBajas) return;
    const [gestion, mes, dia] = this.periodoBajas.split('-').map(Number);
    const nombre = `bajas-correlativos-${this.tipoBajas}-${this.periodoBajas}.xlsx`;
    this.generandoBajas = true;
    this.errorBajas = '';
    this.padron.reporteCorrelativosBajas(gestion, mes, this.tipoBajas, dia).subscribe({
      next: archivo => {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = nombre;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        this.generandoBajas = false;
      },
      error: () => { this.generandoBajas = false; this.errorBajas = 'No se pudo generar el reporte de bajas.'; },
    });
  }

  descargarReporteIncapacidades(): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodoCuadro) || this.generandoIncapacidades) return;
    const [gestion, mes] = this.periodoCuadro.split('-').map(Number);
    this.generandoIncapacidades = true;
    this.errorIncapacidades = '';
    this.incapacidades.reporteMensual(gestion, mes).subscribe({
      next: archivo => {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `incapacidades-${this.periodoCuadro}.xlsx`;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        this.generandoIncapacidades = false;
      },
      error: () => {
        this.generandoIncapacidades = false;
        this.errorIncapacidades = 'No se pudo generar el reporte mensual de incapacidades.';
      },
    });
  }

  busqueda = '';
  resultados?: Pagina<Paciente>;
  cargandoBusqueda = false;
  errorBusqueda = '';
  reporte: ReporteFamiliar | null = null;
  cargandoReporte = false;
  errorReporte = '';

  private busquedaActiva = '';

  constructor(
    private padron: PadronService,
    private incapacidades: IncapacidadesService,
    auth: AuthService,
    private route: ActivatedRoute,
    private router: Router,
    private destroyRef: DestroyRef,
  ) {
    this.puedeConsultarLegado = auth.obtenerRolActual()?.rls_codigo === 'admin';
  }

  ngOnInit(): void {
    this.route.queryParamMap.pipe(
      map(params => ({ id: Number(params.get('titularId')), desdeFicha: params.get('origen') === 'titular' })),
      distinctUntilChanged((a, b) => a.id === b.id && a.desdeFicha === b.desdeFicha),
      tap(({ id, desdeFicha }) => {
        this.desdeFichaTitular = desdeFicha;
        this.errorReporte = '';
        this.reporte = null;
        this.cargandoReporte = Number.isSafeInteger(id) && id > 0;
        this.vista = desdeFicha || this.cargandoReporte ? 'familiar' : 'mensual';
        if (this.vista === 'mensual' && !this.tablas.length && !this.cargandoTablas) this.consultarTablas();
      }),
      switchMap(({ id }) => this.cargandoReporte ? this.cargarReporte(id) : of(null)),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(reporte => {
      this.reporte = reporte;
      this.cargandoReporte = false;
    });
  }

  buscarTitulares(): void {
    this.busquedaActiva = this.busqueda.trim();
    this.buscarPagina(1);
  }

  buscarPagina(page: number): void {
    if (!this.busquedaActiva || this.cargandoBusqueda) return;
    this.cargandoBusqueda = true;
    this.errorBusqueda = '';
    this.padron.buscarPacientes({ q: this.busquedaActiva, rol: 'TITULAR', page, limit: 15 }).pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: pagina => {
        this.resultados = pagina;
        this.cargandoBusqueda = false;
      },
      error: () => {
        this.resultados = undefined;
        this.errorBusqueda = 'No se pudo buscar en el padrón.';
        this.cargandoBusqueda = false;
      },
    });
  }

  mostrarReporte(titularId: number): void {
    this.resultados = undefined;
    void this.router.navigate([], { relativeTo: this.route, queryParams: { titularId } });
  }

  imprimir(): void {
    const reporte = this.reporteImprimible?.nativeElement;
    if (reporte) imprimirDocumentoAfiliacion('Reporte de grupo familiar', reporte.outerHTML, 'landscape', '', { encabezadoEnContenido: true });
  }

  documento(persona: Paciente): string {
    if (!persona.numeroDocumento) return '—';
    return [persona.tipoDocumento, persona.numeroDocumento, persona.complemento, persona.lugarExpedicion]
      .filter(Boolean).join(' ');
  }

  condicion(afiliacion: Afiliacion): string {
    return CONDICIONES.find(item => item.valor === afiliacion.condicion)?.etiqueta ?? afiliacion.condicion;
  }

  private cargarReporte(id: number) {
    return forkJoin({
      titular: this.padron.obtenerPaciente(id),
      historial: this.padron.historialAfiliaciones(id),
      beneficiarios: this.padron.beneficiariosDe(id),
    }).pipe(
      map(({ titular, historial, beneficiarios }): ReporteFamiliar | null => {
        if (titular.rol !== 'TITULAR') {
          this.errorReporte = 'La persona seleccionada no figura como titular.';
          return null;
        }

        return {
          titular,
          afiliacion: historial.find(item => item.vigente) ?? historial[0] ?? null,
          beneficiarios,
          fechaEmision: new Date(),
        };
      }),
      catchError(() => {
        this.errorReporte = 'No se pudo cargar el reporte familiar.';
        return of(null);
      }),
    );
  }
}
