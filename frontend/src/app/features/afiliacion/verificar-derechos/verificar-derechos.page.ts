import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { PadronService } from '../../../core/services/padron.service';
import { Afiliacion, Paciente, PacienteBeneficiario, ResultadoDerechos } from '../../../core/models/persona.model';
import {
  ETIQUETA_AFILIACION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO, ETIQUETA_RELACION,
  TONO_IDENTIDAD,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';
import { MINIMO_BUSQUEDA, beneficiarioConDerecho, pareceDocumento, tituloVeredicto } from './verificar-derechos.util';
import { AuthService } from '../../../core/services/auth.service';
import { matrizQr, tramosQr } from '../carnets/carnet.util';

/** Persona ofrecida cuando la búsqueda da varias. `vigente` es null si el servidor no lo informa. */
interface Candidato {
  id: number;
  nombreCompleto: string;
  detalle: string;
  vigente: boolean | null;
}

/** Lo que devuelve una búsqueda: una persona ya resuelta o una lista para elegir. */
interface Hallazgo {
  resultado: ResultadoDerechos | null;
  candidatos: Candidato[];
  total: number;
}

const LIMITE_CANDIDATOS = 10;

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
  readonly minimoBusqueda = MINIMO_BUSQUEDA;


  termino = '';
  candidatos: Candidato[] = [];
  totalCandidatos = 0;
  sinResultados = false;
  verMas = false;
  detalle: 'personales' | 'afiliacion' | 'documentos' = 'personales';
  resultado: ResultadoDerechos | null = null;
  verificando = false;
  error = '';
  folioInforme: string | null = null;
  emitiendoInforme = false;
  fechaConsulta: Date | null = null;
  mostrarSalario = false;
  beneficiarios: PacienteBeneficiario[] = [];
  conDerecho: PacienteBeneficiario[] = [];
  sinDerecho: PacienteBeneficiario[] = [];
  cargandoBeneficiarios = false;
  errorBeneficiarios = false;
  historial: Afiliacion[] = [];
  cargandoHistorial = false;
  errorHistorial = false;
  private consultaActual = 0;

  private informeAutomaticoPendiente = false;

  constructor(private padron: PadronService, private ruta: ActivatedRoute, private router: Router, private auth: AuthService) {}

  ngOnInit(): void {
    const params = this.ruta.snapshot.queryParamMap;
    const imprimir = params.get('imprimirInforme') === '1';
    const regreso = params.get('detalle') === 'documentos'; // Vuelve de Kardex, Carnet, Reporte familiar o Empresas.
    const personaId = Number(params.get('personaId'));
    if (!(imprimir || regreso) || !Number.isInteger(personaId) || personaId <= 0) return;
    this.informeAutomaticoPendiente = imprimir;
    if (regreso) {
      this.verMas = true;
      this.detalle = 'documentos';
    }
    this.elegirPersona(personaId);
  }

  buscar(): void {
    const termino = this.termino.trim();
    if (termino.length < MINIMO_BUSQUEDA || this.verificando) return;
    const porPadron = () => this.buscarEnPadron(termino);
    this.consultar(pareceDocumento(termino) ? this.buscarPorDocumento(termino).pipe(
      switchMap(hallazgo => hallazgo ? of(hallazgo) : porPadron())
    ) : porPadron());
  }

  /** Consulta exacta. Devuelve null si nadie tiene ese documento, para probar con la búsqueda general. */
  private buscarPorDocumento(documento: string): Observable<Hallazgo | null> {
    return this.padron.verificarDerechos(documento, 'AUTO').pipe(map(resultado => {
      if (resultado.encontrado) return { resultado, candidatos: [], total: 1 };
      const coincidencias = resultado.coincidencias ?? [];
      if (!coincidencias.length) return null;
      return {
        resultado: null,
        candidatos: coincidencias.map(c => ({
          id: c.id, nombreCompleto: c.nombreCompleto, vigente: null,
          detalle: `${c.tipoDocumento} ${c.numeroDocumento ?? ''}${c.complemento ? '-' + c.complemento : ' (sin complemento)'}`,
        })),
        total: coincidencias.length,
      };
    }));
  }

  private buscarEnPadron(q: string): Observable<Hallazgo> {
    return this.padron.buscarPacientes({ q, limit: LIMITE_CANDIDATOS }).pipe(map(({ items, total }) => ({
      resultado: total === 1 && items.length ? this.comoResultado(items[0]) : null,
      candidatos: items.map(p => ({
        id: p.id, nombreCompleto: p.nombreCompleto, vigente: p.derechos.vigente,
        detalle: p.matricula || `${p.tipoDocumento} ${p.numeroDocumento ?? '—'}`,
      })),
      total,
    })));
  }

  private comoResultado(paciente: Paciente): ResultadoDerechos {
    return { encontrado: true, paciente, derechos: paciente.derechos };
  }

  /** Conserva la lista de candidatos, para poder pasar de uno a otro. */
  elegirPersona(id: number): void {
    const { candidatos, totalCandidatos: total } = this;
    this.consultar(this.padron.obtenerPaciente(id).pipe(
      map(paciente => ({ resultado: this.comoResultado(paciente), candidatos, total }))
    ));
  }

  private consultar(consulta: Observable<Hallazgo>): void {
    const idConsulta = ++this.consultaActual;
    this.verificando = true;
    this.error = '';
    this.sinResultados = false;
    consulta.subscribe({
      next: ({ resultado, candidatos, total }) => {
        if (idConsulta !== this.consultaActual) return;
        this.vaciarPersona();
        this.verificando = false;
        this.candidatos = candidatos;
        this.totalCandidatos = total;
        this.sinResultados = !resultado && !candidatos.length;
        this.resultado = resultado;
        this.fechaConsulta = new Date();
        const paciente = resultado?.paciente;
        if (paciente?.rol === 'TITULAR') {
          this.cargarBeneficiarios(paciente.id, idConsulta);
          this.cargarHistorial(paciente.id, idConsulta);
        } else if (paciente) {
          this.completarInformeAutomatico(paciente.id);
        }
      },
      error: () => {
        if (idConsulta !== this.consultaActual) return;
        this.vaciarPersona();
        this.error = 'No se pudo consultar el padrón. Intente nuevamente.';
        this.verificando = false;
      },
    });
  }

  private cargarBeneficiarios(titularId: number, idConsulta: number): void {
    this.cargandoBeneficiarios = true;
    this.padron.beneficiariosDe(titularId, true).subscribe({
      next: filas => {
        if (idConsulta !== this.consultaActual) return;
        this.beneficiarios = filas;
        this.conDerecho = filas.filter(beneficiarioConDerecho);
        this.sinDerecho = filas.filter(b => !beneficiarioConDerecho(b));
        this.cargandoBeneficiarios = false;
        this.completarInformeAutomatico(titularId);
      },
      error: () => {
        if (idConsulta !== this.consultaActual) return;
        // Sin la lista no se imprime: la constancia diría que no tiene beneficiarios.
        this.errorBeneficiarios = true;
        this.cargandoBeneficiarios = false;
      },
    });
  }

  private cargarHistorial(personaId: number, idConsulta: number): void {
    this.cargandoHistorial = true;
    this.padron.historialAfiliaciones(personaId).subscribe({
      next: filas => {
        if (idConsulta !== this.consultaActual) return;
        this.historial = filas;
        this.cargandoHistorial = false;
      },
      error: () => {
        if (idConsulta !== this.consultaActual) return;
        this.errorHistorial = true;
        this.cargandoHistorial = false;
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
    this.termino = '';
    this.candidatos = [];
    this.totalCandidatos = 0;
    this.sinResultados = false;
    this.error = '';
    this.verMas = false;
    this.detalle = 'personales';
    this.vaciarPersona();
  }

  private vaciarPersona(): void {
    this.resultado = null;
    this.fechaConsulta = null;
    this.mostrarSalario = false;
    this.beneficiarios = [];
    this.conDerecho = [];
    this.sinDerecho = [];
    this.cargandoBeneficiarios = false;
    this.errorBeneficiarios = false;
    this.historial = [];
    this.cargandoHistorial = false;
    this.errorHistorial = false;
  }

  alternarSalario(): void {
    this.mostrarSalario = !this.mostrarSalario;
  }

  get titulo(): string {
    return this.resultado ? tituloVeredicto(this.resultado) : '';
  }

  /** El servidor sólo informa el empleador vigente; el de una afiliación cerrada sale del historial. */
  get empresa(): string {
    return this.resultado?.paciente?.empleador?.razonSocial || this.historial[0]?.empleador?.razonSocial || '';
  }

  situacion(b: PacienteBeneficiario): string {
    return b.vencidoPorEdad ? 'Vencido por edad' : ETIQUETA_RELACION[b.estadoRelacion] ?? b.estadoRelacion;
  }

  etiquetaParentesco(b: PacienteBeneficiario): string {
    return b.parentesco ? ETIQUETA_PARENTESCO[b.parentesco] ?? b.parentesco : '—';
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

  get textoAfiliacion(): string {
    const estado = this.resultado?.derechos.estadoAfiliacion;
    return estado ? ETIQUETA_AFILIACION[estado] : 'Sin afiliación registrada';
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
    if (!paciente || this.emitiendoInforme || this.errorBeneficiarios) return;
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
        const usuario = this.auth.obtenerUsuarioActual();
        const usuarioEmisor = [usuario?.srs_nombre, usuario?.srs_apellido].filter(Boolean).join(' ') || '—';
        const qrTexto = [
          'CAJA DE SALUD DE CAMINOS Y R.A.',
          'Documento: Informe de Vigencia de Derechos',
          `Correlativo: ${folio}`,
          `Asegurado: ${paciente.nombreCompleto}`,
          `Matrícula: ${paciente.matricula || '—'}`,
          `Usuario emisor: ${usuarioEmisor}`,
          `Fecha: ${fechaInforme}`,
        ].join('\n');
        const matriz = matrizQr(qrTexto);
        const ladoQr = matriz.length + 8;
        const trazosQr = tramosQr(matriz).map(t => `M${t.col + 4} ${t.fila + 4}h${t.largo}v1h-${t.largo}z`).join('');
        const qr = `<svg class="report-qr-code" viewBox="0 0 ${ladoQr} ${ladoQr}" shape-rendering="crispEdges" role="img" aria-label="Código QR del informe"><path fill="#fff" d="M0 0h${ladoQr}v${ladoQr}H0z"/><path fill="#000" d="${trazosQr}"/></svg>`;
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
          <footer class="report-footer"><div class="signature-report"><span>Firma y sello del responsable</span></div><div class="report-qr">${qr}<small>Usuario emisor: ${escapar(usuarioEmisor)}<br>Correlativo: ${escapar(folio)}</small></div></footer>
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
          .report-footer{display:flex;align-items:flex-end;justify-content:space-between;gap:12px;margin-top:20px}.signature-report{width:34%;margin:38px auto 0;padding-top:6px;border-top:1px solid #555;text-align:center;font-size:8px;text-transform:uppercase}.report-qr{display:flex;align-items:flex-end;gap:5px;font-size:6px;line-height:1.25}.report-qr-code{width:27mm;height:27mm;shape-rendering:crispEdges}.report-qr small{max-width:42mm}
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
