import { Component, OnInit, ViewChild } from '@angular/core';
import { BajasPage } from '../bajas/bajas.page';
import { ActivatedRoute } from '@angular/router';
import { Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { PadronService } from '../../../core/services/padron.service';
import { Afiliacion, Paciente, PacienteBeneficiario, ResultadoDerechos } from '../../../core/models/persona.model';
import {
  ETIQUETA_AFILIACION, ETIQUETA_CONDICION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO, ETIQUETA_RELACION,
  TONO_AFILIACION, TONO_IDENTIDAD, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';

/**
 * Verificación de derechos. Cubre tanto titulares como beneficiarios, porque
 * ambos son ahora la misma entidad; antes esta pantalla solo encontraba
 * titulares y respondía "no encontrado" ante el CI de un beneficiario.
 */
@Component({
  standalone: false,
  selector: 'app-verificar-derechos',
  templateUrl: './verificar-derechos.page.html',
  styleUrls: ['./verificar-derechos.page.scss']
})
export class VerificarDerechosPage implements OnInit {
  readonly etiquetasRelacion = ETIQUETA_RELACION;
  readonly etiquetasParentesco = ETIQUETA_PARENTESCO;

  busqueda = '';
  coincidenciasPadron: Paciente[] = [];
  totalCoincidencias = 0;
  consultaSinResultados = false;
  resultado: ResultadoDerechos | null = null;
  verificando = false;
  error = '';
  folioInforme: string | null = null;
  emitiendoInforme = false;
  fechaConsulta: Date | null = null;
  mostrarSalario = false;
  mostrarMasDatos = false;
  beneficiarios: PacienteBeneficiario[] = [];
  cargandoBeneficiarios = false;
  historialAfiliaciones: Afiliacion[] = [];
  cargandoHistorialAfiliaciones = false;
  errorHistorialAfiliaciones = '';
  private consultaActual = 0;

  readonly abrirBajas: boolean;
  bajasInicializadas = false;
  private informeAutomaticoPendiente = false;

  constructor(private padron: PadronService, private ruta: ActivatedRoute, private router: Router) {
    this.abrirBajas = ruta.snapshot.queryParamMap.get('gestion') === 'bajas';
    this.bajasInicializadas = this.abrirBajas;
  }

  ngOnInit(): void {
    if (this.ruta.snapshot.queryParamMap.get('imprimirInforme') !== '1') return;
    const personaId = Number(this.ruta.snapshot.queryParamMap.get('personaId'));
    if (!Number.isInteger(personaId) || personaId <= 0) return;
    this.informeAutomaticoPendiente = true;
    this.elegirPersona(personaId);
  }

  @ViewChild(BajasPage) private bajas?: BajasPage;

  ionViewWillEnter(): void {
    this.bajas?.actualizarAlVolver();
  }

  mostrarBajas(abierto: boolean): void {
    if (!abierto) return;
    this.bajasInicializadas = true;
    this.bajas?.actualizarAlVolver();
  }

  actualizarDerechos(): void {
    if (this.resultado?.paciente) this.elegirPersona(this.resultado.paciente.id);
  }

  verificar(): void {
    const termino = this.busqueda.trim();
    if (!termino) return;
    const consultaId = ++this.consultaActual;
    this.resultado = null;
    this.coincidenciasPadron = [];
    this.totalCoincidencias = 0;
    this.consultaSinResultados = false;
    this.error = '';
    this.beneficiarios = [];
    this.historialAfiliaciones = [];
    this.errorHistorialAfiliaciones = '';
    this.verificando = true;
    this.padron.buscarPacientes({ q: termino, page: 1, limit: 20 }).subscribe({
      next: pagina => {
        if (consultaId !== this.consultaActual) return;
        this.totalCoincidencias = pagina.total;
        if (!pagina.items.length) {
          this.consultaSinResultados = true;
          this.verificando = false;
          return;
        }
        if (pagina.items.length === 1) {
          this.elegirPersona(pagina.items[0].id);
          return;
        }
        this.coincidenciasPadron = pagina.items;
        this.verificando = false;
      },
      error: () => {
        if (consultaId !== this.consultaActual) return;
        this.error = 'No se pudo consultar el padrón. Intente nuevamente.';
        this.verificando = false;
      },
    });
  }

  elegirPersona(id: number): void {
    this.coincidenciasPadron = [];
    this.consultaSinResultados = false;
    this.consultar(this.padron.obtenerPaciente(id).pipe(
      map(paciente => ({ encontrado: true, paciente, derechos: paciente.derechos }))
    ));
  }

  private consultar(consulta: Observable<ResultadoDerechos>): void {
    const idConsulta = ++this.consultaActual;
    this.verificando = true;
    this.error = '';
    consulta.subscribe({
      next: resultado => {
        if (idConsulta !== this.consultaActual) return;
        this.resultado = resultado;
        this.fechaConsulta = new Date();
        this.mostrarSalario = false;
        this.mostrarMasDatos = false;
        this.beneficiarios = [];
        this.historialAfiliaciones = [];
        this.errorHistorialAfiliaciones = '';
        const titular = resultado.paciente;
        if (titular?.rol === 'TITULAR') {
          this.cargandoBeneficiarios = true;
          this.padron.beneficiariosDe(titular.id, true).subscribe(filas => {
            if (this.resultado?.paciente?.id === titular.id) {
              this.beneficiarios = filas;
              this.cargandoBeneficiarios = false;
              this.completarInformeAutomatico(titular.id);
            }
          }, () => {
            if (this.resultado?.paciente?.id === titular.id) {
              this.cargandoBeneficiarios = false;
              this.completarInformeAutomatico(titular.id);
            }
          });
        } else {
          this.cargandoBeneficiarios = false;
          if (titular) this.completarInformeAutomatico(titular.id);
        }
        const personaConsultaId = titular?.id ?? null;
        const idTitularAfiliacion = titular?.rol === 'TITULAR' ? titular.id : titular?.titularPersonaId ?? null;
        this.cargandoHistorialAfiliaciones = idTitularAfiliacion !== null;
        if (idTitularAfiliacion !== null) {
          this.padron.historialAfiliaciones(idTitularAfiliacion).subscribe(historial => {
            if (this.resultado?.paciente?.id !== personaConsultaId) return;
            this.historialAfiliaciones = historial;
            this.cargandoHistorialAfiliaciones = false;
          }, () => {
            if (this.resultado?.paciente?.id === personaConsultaId) {
              this.cargandoHistorialAfiliaciones = false;
              this.errorHistorialAfiliaciones = 'No se pudo cargar el historial de afiliación.';
            }
          });
        }
        this.verificando = false;
      },
      error: () => {
        if (idConsulta !== this.consultaActual) return;
        this.error = 'No se pudo consultar el padrón. Intente nuevamente.';
        this.verificando = false;
      },
    });
  }

  private completarInformeAutomatico(personaId: number): void {
    if (!this.informeAutomaticoPendiente || this.resultado?.paciente?.id !== personaId) return;
    this.informeAutomaticoPendiente = false;
    void this.router.navigate([], {
      relativeTo: this.ruta,
      queryParams: { imprimirInforme: null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    }).catch(() => undefined).then(() => this.imprimirInforme());
  }

  limpiar(): void {
    this.consultaActual++;
    this.verificando = false;
    this.busqueda = '';
    this.coincidenciasPadron = [];
    this.totalCoincidencias = 0;
    this.consultaSinResultados = false;
    this.resultado = null;
    this.fechaConsulta = null;
    this.mostrarSalario = false;
    this.mostrarMasDatos = false;
    this.error = '';
    this.beneficiarios = [];
    this.cargandoBeneficiarios = false;
    this.historialAfiliaciones = [];
    this.cargandoHistorialAfiliaciones = false;
    this.errorHistorialAfiliaciones = '';
  }

  get beneficiariosConDerecho(): PacienteBeneficiario[] {
    return this.beneficiarios.filter(beneficiario => beneficiario.derechos.vigente);
  }

  get beneficiariosSinDerecho(): PacienteBeneficiario[] {
    return this.beneficiarios.filter(beneficiario => !beneficiario.derechos.vigente);
  }

  get numeroPatronalActual(): string {
    const actual = this.afiliacionPrincipal;
    return actual?.numeroPatronal || actual?.empleador?.numeroPatronal || 'Sin dato';
  }

  get afiliacionPrincipal(): Afiliacion | null {
    return this.historialAfiliaciones.find(afiliacion => afiliacion.vigente) ?? this.historialAfiliaciones[0] ?? null;
  }

  get empleadorActual(): string {
    return this.resultado?.paciente?.empleador?.razonSocial || this.afiliacionPrincipal?.empleador?.razonSocial || 'Sin dato';
  }

  get condicionAfiliacionActual(): string {
    const paciente = this.resultado?.paciente;
    if (paciente?.rol === 'BENEFICIARIO') return 'Derechohabiente';
    const condicion = paciente?.afiliacionActual?.condicion;
    return condicion ? ETIQUETA_CONDICION[condicion] ?? condicion : 'Sin dato';
  }

  estadoAfiliacionLegible(afiliacion: Afiliacion): string {
    if (afiliacion.vigente && afiliacion.estado === 'ACTIVA') return 'Activa';
    if (afiliacion.estado === 'DESAFILIADA') return 'Baja';
    return afiliacion.estado.replace(/_/g, ' ').toLocaleLowerCase('es').replace(/^./, letra => letra.toLocaleUpperCase('es'));
  }

  alternarSalario(): void {
    this.mostrarSalario = !this.mostrarSalario;
  }

  alternarMasDatos(): void {
    this.mostrarMasDatos = !this.mostrarMasDatos;
  }

  get iniciales(): string {
    const paciente = this.resultado?.paciente;
    return `${paciente?.nombres?.trim().charAt(0) ?? ''}${paciente?.primerApellido?.trim().charAt(0) ?? ''}`.toUpperCase() || '•';
  }

  // El estado de identidad se muestra aparte del de afiliación a propósito: una
  // identidad observada advierte, pero NO quita los derechos.
  get tonoIdentidad(): TonoEstado {
    const estado = this.resultado?.derechos.estadoIdentidad;
    return estado ? TONO_IDENTIDAD[estado] : 'neutral';
  }

  get textoIdentidad(): string {
    const estado = this.resultado?.derechos.estadoIdentidad;
    return estado ? ETIQUETA_IDENTIDAD[estado] : 'Sin datos de identidad';
  }

  get tonoAfiliacion(): TonoEstado {
    const estado = this.resultado?.derechos.estadoAfiliacion;
    return estado ? TONO_AFILIACION[estado] : 'neutral';
  }

  get textoAfiliacion(): string {
    const estado = this.resultado?.derechos.estadoAfiliacion;
    return estado ? ETIQUETA_AFILIACION[estado] : 'Sin afiliación registrada';
  }

  get tonoRelacion(): TonoEstado {
    const estado = this.resultado?.derechos.estadoRelacion;
    return estado ? TONO_RELACION[estado] : 'neutral';
  }

  get textoRelacion(): string {
    const estado = this.resultado?.derechos.estadoRelacion;
    return estado ? ETIQUETA_RELACION[estado] : '';
  }

  get parentescoLegible(): string {
    const parentesco = this.resultado?.paciente?.parentesco;
    return parentesco ? ETIQUETA_PARENTESCO[parentesco] : '';
  }

  imprimirInforme(): void {
    const paciente = this.resultado?.paciente;
    if (!paciente || this.emitiendoInforme) return;
    this.emitiendoInforme = true;
    this.padron.correlativoInformeVigencia().subscribe({
      next: folio => {
        this.folioInforme = folio;
        const afiliacion = paciente.afiliacionActual;
        const escapar = (valor: unknown) => String(valor ?? '—').replace(/[&<>"']/g, caracter => ({
          '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
        }[caracter] ?? caracter));
        const fecha = (valor?: string | null): string => {
          const dia = String(valor ?? '').slice(0, 10);
          return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}` : '—';
        };
        const dinero = afiliacion?.salarioMensual == null
          ? '—'
          : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(afiliacion.salarioMensual));
        const estadoRaw = (afiliacion?.estado || this.textoAfiliacion).replace(/_/g, ' ').toUpperCase();
        const estado = estadoRaw === 'ACTIVA' ? 'ACTIVO' : estadoRaw === 'INACTIVA' ? 'INACTIVO' : estadoRaw;
        const regional = (paciente.regional || '—').replace(/^regional\s*/i, '');
        const empresa = paciente.empleador?.razonSocial || '—';
        const rentistaEn = afiliacion?.condicion === 'RENTISTA' ? paciente.enteGestor || '—' : '—';
        const fechaInforme = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());
        const tablaBeneficiarios = paciente.rol === 'TITULAR'
          ? `<h2 class="section-title">Datos de beneficiarios</h2><table class="grid beneficiaries"><thead><tr><th>Matrícula</th><th>Primer apellido</th><th>Segundo apellido</th><th>Nombres</th><th>Parentesco</th><th>Fecha nacimiento</th><th>Observación</th><th>Extinción</th><th>Estado</th></tr></thead><tbody>
            ${this.beneficiarios.length ? this.beneficiarios.map(b=>`<tr><td>${escapar(b.matricula)}</td><td>${escapar(b.primerApellido)}</td><td>${escapar(b.segundoApellido || '—')}</td><td>${escapar(b.nombres)}</td><td>${escapar(b.parentesco ? ETIQUETA_PARENTESCO[b.parentesco] || b.parentesco : '—')}</td><td>${escapar(fecha(b.fechaNacimiento))}</td><td>${escapar(b.observacionRelacion || '—')}</td><td>${escapar(fecha(b.fechaExtincion))}</td><td>${escapar(b.vencidoPorEdad ? 'Vencido por edad' : b.estadoRelacion === 'TERMINADA' ? 'BAJA' : b.estadoRelacion === 'VALIDADA' ? 'VIGENTE' : b.estadoRelacion)}</td></tr>`).join('') : '<tr><td colspan="9" class="empty">Sin beneficiarios registrados</td></tr>'}</tbody></table>`
          : '';
        const tipoAfiliado = paciente.rol === 'BENEFICIARIO' ? 'BENEFICIARIO' : 'TITULAR';
        const html = `<main class="document vigencia">
          <header class="report-head">
            <div class="institution-mark"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA · Caja de Salud de Caminos y R.A."><span><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong><small>Sistema institucional INTEGRA · Afiliación</small></span></div>
            <h1>INFORME DE VIGENCIA<br>DE DERECHOS</h1>
            <div class="report-meta"><div><span>Fecha de informe</span><strong>${escapar(fecha(fechaInforme))}</strong></div><div><span>Código</span><strong>${escapar(folio)}</strong></div></div>
          </header>
          <div class="report-line"><strong>REGIONAL: ${escapar(regional).toUpperCase()}</strong><strong>TIPO DE AFILIADO: ${tipoAfiliado}</strong></div>
          <p class="intro">La Unidad de Vigencia de Derechos informa:</p>
          <table class="grid member"><thead><tr><th>Matrícula</th><th>Primer apellido</th><th>Segundo apellido</th><th>Nombres</th></tr></thead>
            <tbody><tr><td>${escapar(paciente.matricula || '—')}</td><td>${escapar(paciente.primerApellido)}</td><td>${escapar(paciente.segundoApellido || '—')}</td><td>${escapar(paciente.nombres)}</td></tr></tbody></table>
          <div class="occupation"><strong>OCUPACIÓN</strong><span>${escapar(afiliacion?.ocupacion || '—')}</span></div>
          <table class="grid dates"><tbody><tr><th>Fecha de ingreso al trabajo</th><td>${escapar(fecha(afiliacion?.fechaIngresoTrabajo))}</td><th>Fecha de afiliación</th><td>${escapar(fecha(afiliacion?.fechaAfiliacion))}</td></tr></tbody></table>
          <div class="status-row"><strong>ESTADO: ${escapar(estado)}</strong><span>FECHA DE BAJA: <b>${escapar(fecha(afiliacion?.fechaBaja))}</b></span><span>FECHA DE CESANTÍA: <b>${escapar(fecha(afiliacion?.fechaCesantia))}</b></span></div>
          <div class="status-row rentista"><span>RENTISTA EN: <b>${escapar(rentistaEn)}</b></span></div>
          <div class="employer-row"><span>TRABAJADOR DE LA EMPRESA</span><strong>${escapar(empresa)}</strong><span>SALARIO MENSUAL</span><strong>Bs ${escapar(dinero)}</strong></div>
          ${tablaBeneficiarios}
          <div class="observation"><strong>Observación:</strong> ${escapar(afiliacion?.observacion || '—')}</div>
          <div class="signature-report"><span>Firma y sello del responsable</span></div>
        </main>`;
        const estilos = `
          @page{size:A4 portrait;margin:12mm}
          .vigencia{font-family:Arial,Helvetica,sans-serif;color:#171717;font-size:10px}
          .report-head{display:grid;grid-template-columns:1fr 2fr 1.2fr;align-items:center;gap:8px;min-height:72px;padding-bottom:9px;border-bottom:1px solid #777}
          .institution-mark{display:grid;justify-items:start;gap:4px;font-size:8px;line-height:1.1}.institution-mark img{width:112px;height:auto;object-fit:contain}.institution-mark span{display:grid;gap:2px}.institution-mark strong{font-size:7px}.institution-mark small{font-size:6px;color:#555}
          .report-head h1{font-size:17px;text-align:center;line-height:1.1;text-decoration:underline;margin:0}
          .report-meta{display:grid;gap:12px;font-size:9px}.report-meta div{display:flex;flex-direction:column;gap:3px}.report-meta strong{font-size:10px}
          .report-line{display:flex;justify-content:space-between;gap:12px;margin:13px 2px 10px;font-size:10px}
          .intro{margin:0 2px 7px;font-size:10px}.grid{width:100%;border-collapse:collapse;table-layout:fixed}
          .grid th,.grid td{border:1px solid #555;padding:5px 4px;text-align:center;vertical-align:middle;overflow-wrap:anywhere}
          .grid th{font-size:8px;text-transform:uppercase}.member td{height:27px;font-size:10px;font-weight:600;text-transform:uppercase}
          .occupation{display:flex;gap:12px;align-items:baseline;margin:11px 2px;font-size:10px;text-transform:uppercase}.occupation strong{color:#555;font-size:8px}
          .dates{margin:0 0 8px}.dates th{width:19%;text-align:left}.dates td{width:21%;font-size:9px}
          .status-row{display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin:8px 2px;font-size:9px}.status-row b{font-weight:500}
          .rentista{grid-template-columns:1fr;margin-bottom:8px}
          .employer-row{display:grid;grid-template-columns:1.2fr 3fr 1.25fr .8fr;gap:8px;align-items:baseline;margin:9px 2px 13px;font-size:8px;color:#555}
          .employer-row strong{font-size:9px;color:#171717}.section-title{font-size:9px;text-transform:uppercase;margin:0 2px 5px;color:#444}
          .beneficiaries th{font-size:7px;background:#eee}.beneficiaries td{font-size:7px;padding:4px 2px;line-height:1.2}.beneficiaries .empty{font-size:9px}
          .beneficiaries th:nth-child(1){width:11%}.beneficiaries th:nth-child(2),.beneficiaries th:nth-child(3){width:12%}.beneficiaries th:nth-child(4){width:11%}.beneficiaries th:nth-child(5){width:10%}.beneficiaries th:nth-child(6){width:12%}.beneficiaries th:nth-child(7){width:12%}.beneficiaries th:nth-child(8),.beneficiaries th:nth-child(9){width:10%}
          .observation{margin-top:11px;border-top:1px solid #aaa;padding-top:6px;min-height:28px;font-size:9px}
          .signature-report{width:34%;margin:38px 0 0 auto;padding-top:6px;border-top:1px solid #555;text-align:center;font-size:8px;text-transform:uppercase}
        `;
        imprimirDocumentoAfiliacion('Informe de vigencia de derechos · ' + folio, html, 'portrait', estilos, { encabezadoEnContenido: true, margen: '12mm' });
        this.emitiendoInforme = false;
      },
      error: (respuesta) => {
        this.emitiendoInforme = false;
        const detalle = respuesta?.error?.error?.message || respuesta?.error?.message;
        this.error = detalle
          ? `No se pudo generar el correlativo del informe: ${detalle}`
          : 'No se pudo generar el correlativo del informe. Intente nuevamente.';
      },
    });
  }
}
