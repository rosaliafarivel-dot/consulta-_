import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { CatalogoIncapacidad, Incapacidad, IncapacidadesService, OpcionCertificado } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';
import { AuthService } from '../../../core/services/auth.service';
import { matrizQr, tramosQr } from '../carnets/carnet.util';

const AVISO_REO = {
  titulo: 'REO · Riesgo extraordinario: se atiende, pero el seguro NO cubre',
  detalle: 'La atención se brinda siempre; no se le niega a nadie. El costo lo paga la persona asegurada y no corresponde subsidio.',
};

@Component({
  standalone: false,
  selector: 'app-incapacidades',
  templateUrl: './incapacidades.page.html',
  styleUrls: ['./incapacidades.page.scss'],
})
export class IncapacidadesPage implements OnInit, OnDestroy {
  lista: Incapacidad[] = [];
  catalogo: Pick<CatalogoIncapacidad, 'contingencias'> | null = null;
  cargando = true;
  errorListado = false;
  errorCatalogo = false;
  nueva = false;
  guardando = false;
  accionEnCurso = false;
  puedeCorregir = false;
  correccion: Incapacidad | null = null;
  catalogoCorreccion: CatalogoIncapacidad | null = null;
  formularioCorreccion = { fechaInicio: '', fechaFin: '', diagnosticoId: null as number | null, diagnosticoTexto: '', justificacion: '',
    tipoContingenciaId: 0, etapaMaternidad: '', tipoBaja: '', medicoId: 0 };
  periodoReporte = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit' })
    .format(new Date()).slice(0, 7);
  generandoReporte = false;

  readonly porPagina = 10;
  pagina = 1;
  filtroTexto = '';
  filtroEstado = '';
  menuAbiertoId: number | null = null;

  private consultaCatalogo?: Subscription;
  private consultaListado?: Subscription;

  readonly avisoReo = AVISO_REO;
  verKardex = false;
  historial?: ReturnType<IncapacidadesService['kardex']>;
  buscarKardex(persona: OpcionCertificado | null): void {
    this.historial = persona ? this.api.kardex(persona.id) : undefined;
  }
  get maternidad(): boolean {
    return this.catalogo?.contingencias.find(c => c.id === this.form.tipoContingenciaId)?.codigo === 'MATERNIDAD';
  }
  get cotizacionesMinimasPrestacion(): number | null {
    if (!this.form.tipoContingenciaId) return null;
    return this.maternidad ? 4 : 2;
  }
  get extraordinario(): boolean {
    return this.catalogo?.contingencias.find(c => c.id === this.form.tipoContingenciaId)?.codigo === 'RIESGO_EXTRAORDINARIO';
  }
  get cantidadDias(): number | null {
    const diferencia = Date.parse(this.form.fechaFin) - Date.parse(this.form.fechaInicio);
    return Number.isFinite(diferencia) && diferencia >= 0 ? diferencia / 86400000 + 1 : null;
  }
  form = this.formularioVacio();
  empresaTexto = 'Selecciona primero al asegurado.';
  origenEmpresa = '';
  private consultaEmpresa?: Subscription;

  seleccionarAsegurado(persona: OpcionCertificado | null): void {
    this.form.personaId = persona?.id ?? null;
    this.consultaEmpresa?.unsubscribe();
    this.form.empresaId = null;
    this.origenEmpresa = '';
    this.empresaTexto = persona ? 'Consultando empresa…' : 'Selecciona primero al asegurado.';
    if (persona) this.consultaEmpresa = this.api.empresaRegistrada(persona.id).subscribe({
      next: empresa => {
        this.empresaTexto = empresa?.razonSocial ?? 'Sin empresa registrada';
        this.origenEmpresa = empresa?.origen ?? '';
        this.form.empresaId = empresa?.id ?? null;
      },
      error: () => { this.empresaTexto = 'No se pudo consultar la empresa.'; },
    });
  }

  constructor(
    private api: IncapacidadesService,
    private toast: ToastService,
    private alertas: AlertController,
    private auth: AuthService,
  ) {
    this.puedeCorregir = ['admin', 'recepcionista'].includes(auth.obtenerRolActual()?.rls_codigo ?? '');
  }

  ngOnInit(): void {
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consultaEmpresa?.unsubscribe();
    this.consultaCatalogo?.unsubscribe();
    this.consultaListado?.unsubscribe();
  }

  descargarReporteMensual(): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodoReporte) || this.generandoReporte) return;
    const [gestion, mes] = this.periodoReporte.split('-').map(Number);
    this.generandoReporte = true;
    this.api.reporteMensual(gestion, mes).subscribe({
      next: archivo => {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = `incapacidades-${this.periodoReporte}.xlsx`;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 10000);
        this.generandoReporte = false;
      },
      error: () => { this.generandoReporte = false; this.toast.error('No se pudo generar el reporte mensual.'); },
    });
  }

  get mesEtiqueta(): string {
    if (!/^\d{4}-\d{2}$/.test(this.periodoReporte)) return '';
    const fecha = new Date(`${this.periodoReporte}-01T00:00:00.000Z`);
    const texto = new Intl.DateTimeFormat('es-BO', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(fecha);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  cambiarMes(delta: number): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodoReporte)) return;
    const fecha = new Date(`${this.periodoReporte}-01T00:00:00.000Z`);
    fecha.setUTCMonth(fecha.getUTCMonth() + delta);
    this.periodoReporte = `${fecha.getUTCFullYear()}-${String(fecha.getUTCMonth() + 1).padStart(2, '0')}`;
    this.pagina = 1;
    this.menuAbiertoId = null;
    this.cargar();
  }

  get certificadosMes(): Incapacidad[] {
    return this.lista.filter(item => (item.fechaEmision || item.fechaInicio).slice(0, 7) === this.periodoReporte);
  }

  get resumenMes(): { total: number; emitidas: number; presentadas: number; anuladas: number } {
    const filas = this.certificadosMes;
    return {
      total: filas.length,
      emitidas: filas.filter(item => item.estado === 'EMITIDA').length,
      presentadas: filas.filter(item => item.estado === 'PRESENTADA').length,
      anuladas: filas.filter(item => item.estado === 'ANULADA').length,
    };
  }

  seleccionarEstado(estado: string): void {
    this.filtroEstado = this.filtroEstado === estado ? '' : estado;
    this.pagina = 1;
  }

  cargarCatalogo(): void {
    this.errorCatalogo = false;
    this.consultaCatalogo?.unsubscribe();
    this.consultaCatalogo = this.api.contingencias().subscribe({
      next: catalogo => { this.catalogo = catalogo; },
      error: () => { this.errorCatalogo = true; },
    });
  }

  cargar(): void {
    if (!/^\d{4}-\d{2}$/.test(this.periodoReporte)) return;
    this.consultaListado?.unsubscribe();
    this.cargando = true;
    this.errorListado = false;
    const [gestion, mes] = this.periodoReporte.split('-').map(Number);
    this.consultaListado = this.api.listar(gestion, mes).subscribe({
      next: lista => {
        this.lista = lista;
        this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtradas.length / this.porPagina)));
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.errorListado = true; },
    });
  }

  get estados(): string[] {
    const estados = new Set(this.certificadosMes.map(item => item.estado));
    if (this.filtroEstado) estados.add(this.filtroEstado);
    return [...estados].sort();
  }

  get filtradas(): Incapacidad[] {
    const termino = this.filtroTexto.trim().toLowerCase();
    return this.certificadosMes.filter(item =>
      (!this.filtroEstado || item.estado === this.filtroEstado) &&
      [item.numeroCertificado, item.asegurado?.nombreCompleto, item.asegurado?.documento,
        item.asegurado?.matricula, item.contingencia?.nombre]
        .some(valor => valor?.toLowerCase().includes(termino))
    );
  }

  formatearMonto(valor?: number | string | null): string {
    if (valor == null || valor === '') return '—';
    const monto = Number(valor);
    return Number.isFinite(monto)
      ? `Bs ${new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(monto)}`
      : '—';
  }

  accionPrincipal(item: Incapacidad): string | null {
    return item.accionesPosibles.find(accion => accion !== 'anular') ?? null;
  }

  accionesMenu(item: Incapacidad): string[] {
    const principal = this.accionPrincipal(item);
    return item.accionesPosibles.filter(accion => accion !== principal);
  }

  desplazarTabla(tabla: HTMLElement, distancia: number): void {
    tabla.scrollBy({ left: distancia, behavior: 'smooth' });
  }

  tieneMenu(item: Incapacidad): boolean {
    return item.accionesPosibles.length > 0 ||
      (item.estado !== 'BORRADOR' && item.estado !== 'ANULADA') ||
      (this.puedeCorregir && item.estado !== 'ANULADA');
  }

  alternarMenu(item: Incapacidad): void {
    this.menuAbiertoId = this.menuAbiertoId === item.id ? null : item.id;
  }

  cerrarMenu(): void {
    this.menuAbiertoId = null;
  }

  get periodoInvalido(): boolean {
    return !!this.form.fechaInicio && !!this.form.fechaFin && this.form.fechaFin < this.form.fechaInicio;
  }

  abrirFormulario(): void {
    this.form = this.formularioVacio();
    this.seleccionarAsegurado(null);
    this.nueva = true;
    this.cargarCatalogo();
  }

  cerrarFormulario(): void {
    if (this.guardando) return;
    this.consultaCatalogo?.unsubscribe();
    this.seleccionarAsegurado(null);
    this.catalogo = null;
    this.nueva = false;
  }

  guardar(): void {
    if (this.guardando) return;
    if (!this.form.personaId) {
      this.toast.advertencia('Selecciona al asegurado');
      return;
    }
    if (!this.form.medicoId || !this.form.tipoContingenciaId || !this.form.fechaInicio || !this.form.fechaFin) return;
    if (this.periodoInvalido) return;

    this.guardando = true;
    this.api.crear({
      ...this.form,
      medicoId: Number(this.form.medicoId),
      tipoContingenciaId: Number(this.form.tipoContingenciaId),
      empresaId: this.form.empresaId ? Number(this.form.empresaId) : null,
    }).subscribe({
      next: () => {
        this.guardando = false;
        this.cerrarFormulario();
        this.filtroTexto = '';
        this.filtroEstado = '';
        this.pagina = 1;
        this.toast.exito('Certificado registrado en borrador');
        this.cargar();
      },
      error: e => {
        this.guardando = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo registrar el certificado');
      },
    });
  }

  async ejecutar(item: Incapacidad, accion: string): Promise<void> {
    if (this.accionEnCurso) return;
    this.menuAbiertoId = null;
    if (!['observar', 'subsanar', 'anular'].includes(accion)) {
      this.aplicarAccion(item, accion);
      return;
    }

    const alerta = await this.alertas.create({
      header: `${this.etiqueta(accion)} certificado`,
      message: item.numeroCertificado,
      inputs: [{ name: 'motivo', type: 'textarea', placeholder: 'Motivo', attributes: { 'aria-label': 'Motivo' } }],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: (datos: { motivo?: string }) => {
            const motivo = datos.motivo?.trim();
            if (!motivo) {
              this.toast.advertencia('Indica el motivo para continuar');
              return false;
            }
            this.aplicarAccion(item, accion, motivo);
            return true;
          },
        },
      ],
    });
    await alerta.present();
  }

  etiqueta(accion: string): string {
    const etiquetas: Record<string, string> = {
      emitir: 'Emitir', presentar: 'Presentar', recibir: 'Recibir', validar: 'Validar',
      observar: 'Observar', subsanar: 'Subsanar', aprobar: 'Aprobar', registrar: 'Registrar',
      comunicar: 'Comunicar', anular: 'Anular',
    };
    return etiquetas[accion] ?? accion;
  }

  etiquetaEstado(estado: string): string {
    const texto = estado.toLowerCase().replace(/_/g, ' ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  /** Texto del QR. No lleva diagnóstico ni carnet de identidad: cualquiera con un celular puede leerlo. */
  textoQrCit(item: Incapacidad, momento = new Date()): string {
    const zona = { timeZone: 'America/La_Paz' };
    const fecha = momento.toLocaleDateString('es-BO', { ...zona, day: '2-digit', month: '2-digit', year: 'numeric' });
    const hora = momento.toLocaleTimeString('es-BO', { ...zona, hour: '2-digit', minute: '2-digit', hour12: false });
    const usuario = this.auth.obtenerSesion()?.usuario;
    const medico = item.medico;
    return [
      'CAJA DE SALUD DE CAMINOS Y R.A.',
      `Certificado: ${item.numeroFormulario || item.numeroCertificado}`,
      `Asegurado: ${item.asegurado?.nombreCompleto || '—'}`,
      `Matrícula: ${item.asegurado?.matricula || '—'}`,
      `Médico emisor: ${[medico?.nombre, medico?.apellidoPaterno, medico?.apellidoMaterno].filter(Boolean).join(' ') || '—'}`,
      `Registro profesional: ${medico?.registroProfesional || '—'}`,
      `Generado por: ${[usuario?.srs_nombre, usuario?.srs_apellido].filter(Boolean).join(' ') || '—'}`,
      `Fecha: ${fecha}`,
      `Hora: ${hora}`,
    ].join('\n');
  }

  private qrCit(item: Incapacidad): string {
    const matriz = matrizQr(this.textoQrCit(item));
    const lado = matriz.length + 8; // 4 módulos de margen blanco por lado, para que el lector lo reconozca.
    const trazos = tramosQr(matriz).map(t => `M${t.col + 4} ${t.fila + 4}h${t.largo}v1h-${t.largo}z`).join('');
    return `<svg class="cit-qr" viewBox="0 0 ${lado} ${lado}" shape-rendering="crispEdges" role="img" aria-label="Código QR del certificado"><path fill="#fff" d="M0 0h${lado}v${lado}H0z"/><path fill="#000" d="${trazos}"/></svg>`;
  }

  imprimirCit(item: Incapacidad): void {
    const escapar = (valor: unknown) => String(valor ?? '—').replace(/[&<>"']/g, caracter => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[caracter] ?? caracter));
    const fecha = (valor?: string | null): string => {
      const dia = String(valor ?? '').slice(0, 10);
      return /^\d{4}-\d{2}-\d{2}$/.test(dia) ? `${dia.slice(8, 10)}/${dia.slice(5, 7)}/${dia.slice(0, 4)}` : '—';
    };
    const contingencia = item.contingencia?.codigo;
    const nombre = item.asegurado?.nombreCompleto ?? '';
    const [apellidos = '', nombres = ''] = nombre.split(/,\s*/, 2);
    const [apellidoPaternoDesdeNombre = '', ...apellidosRestantes] = apellidos.split(/\s+/).filter(Boolean);
    const apellidoPaterno = item.asegurado?.apellidoPaterno || apellidoPaternoDesdeNombre;
    const apellidoMaterno = item.asegurado?.apellidoMaterno || apellidosRestantes.join(' ');
    const check = (seleccionado: boolean) => `<span class="check ${seleccionado ? 'selected' : ''}">${seleccionado ? 'X' : ''}</span>`;
    const regional = (item.regional || this.auth.obtenerEstablecimientoOperacion()?.stb_nombre || '')
      .replace(/\s*-\s*Caja de Salud de Caminos y R\.\s?A\.\s*$/i, '');
    const salario = item.calculoVigente?.salarioBase;
    const subsidio = item.calculoVigente?.montoTotal;
    const dinero = (valor: number | string | null | undefined): string => valor == null
      ? '' : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor));
    const html = `<main class="document cit">
      <header class="cit-head">
        <div class="cit-brand"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA · Caja de Salud de Caminos y R.A."><span>Sistema institucional · Afiliación</span></div>
        <div class="cit-title"><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong><h1>CERTIFICADO DE INCAPACIDAD<br>TEMPORAL (C.I.T.)</h1></div>
        <div class="cit-number">${regional ? `<b class="cit-regional">${escapar(regional)}</b>` : ''}<span>FORM. AF-04</span><strong>N.º ${escapar(item.numeroFormulario || item.numeroCertificado)}</strong><table><tbody><tr><th>PRIMERA BAJA</th><td>${check(item.tipoBaja === 'PRIMERA')}</td></tr><tr><th>BAJA CONTINUA</th><td>${check(item.tipoBaja === 'CONTINUA')}</td></tr></tbody></table></div>
      </header>
      <table class="cit-identity"><thead><tr><th>1. Apellido paterno</th><th>2. Apellido materno</th><th>3. Nombre</th><th>4. N.º matrícula asegurado</th></tr></thead>
        <tbody><tr><td>${escapar(apellidoPaterno)}</td><td>${escapar(apellidoMaterno)}</td><td>${escapar(nombres)}</td><td>${escapar(item.asegurado?.matricula)}</td></tr></tbody></table>
      <table class="cit-employer"><tbody><tr><th>5. Nombre o razón social del empleador</th><th>6. N.º patronal del empleador</th></tr>
        <tr><td>${escapar(item.empresa?.razonSocial)}</td><td>${escapar(item.empresa?.numeroPatronal)}</td></tr></tbody></table>
      <table class="cit-main"><tbody><tr><td class="cit-left">
        <table class="contingencies"><tbody><tr><th colspan="4">7. CONTINGENCIA</th></tr><tr>
          <td>Riesgo profesional 90 % ${check(contingencia === 'RIESGO_PROFESIONAL')}</td>
          <td>Enfermedad 75 % ${check(contingencia === 'ENFERMEDAD_COMUN')}</td>
          <td>Maternidad 90 % ${check(contingencia === 'MATERNIDAD')}</td>
          <td>Riesgo extraordinario (REO) <span class="junto">0 % ${check(contingencia === 'RIESGO_EXTRAORDINARIO')}</span></td>
        </tr></tbody></table>
        <table class="emission"><tbody><tr><th>8. Emisión del C.I.T.</th><td><b>Desde:</b> ${escapar(fecha(item.fechaInicio))}</td><td rowspan="2" class="days">N.º días de incapacidad<strong>${escapar(item.cantidadDias)}</strong></td></tr>
          <tr><td><b>Fecha:</b> ${escapar(fecha(item.fechaEmision))}</td><td><b>Hasta:</b> ${escapar(fecha(item.fechaFin))}</td></tr></tbody></table>
        <table class="maternity"><tbody><tr><th>9. En caso de maternidad:</th><td>Prenatal ${check(item.etapaMaternidad === 'PRENATAL')}</td><td>Posnatal ${check(item.etapaMaternidad === 'POSNATAL')}</td></tr></tbody></table>
        <div class="medical-signatures"><div><span class="signature-space"></span><strong>Sello y firma del médico tratante</strong><small>${escapar([item.medico?.nombre, item.medico?.apellidoPaterno, item.medico?.apellidoMaterno].filter(Boolean).join(' '))}</small></div><div><span class="signature-space"></span><strong>Sello y firma del jefe médico, director o encargado del hospital / clínica</strong></div></div>
      </td><td class="cit-right"><h2>11. CERTIFICACIÓN · CSCyRA</h2><div class="amount-field"><span>Salario del empleado Bs.</span><b>${escapar(dinero(salario))}</b></div><div class="amount-field"><span>Importe del subsidio Bs.</span><b>${escapar(dinero(subsidio))}</b></div><div class="amount-field"><span>Son Bs.</span><b></b></div><div class="caja-signature"><span></span><strong>Sello y firma · CSCyRA</strong></div></td></tr></tbody></table>
      <footer class="cit-foot"><div>
      <table class="entity"><tbody><tr><th colspan="3">10. DATOS DE LA ENTIDAD, EMPRESA O INSTITUCIÓN</th></tr><tr>
        <td><span class="signature-space"></span><strong>Firma del asegurado(a)</strong></td>
        <td><span class="signature-space"></span><strong>Lugar y fecha de recepción del C.I.T. por parte del empleador</strong></td>
        <td><span class="signature-space"></span><strong>Sello y firma de la empresa, institución o entidad</strong></td>
      </tr></tbody></table>
      ${contingencia === 'RIESGO_EXTRAORDINARIO' ? `<p class="extraordinary-note"><strong>${AVISO_REO.titulo}.</strong> ${AVISO_REO.detalle}</p>` : ''}
      <p class="copies">1. Blanco original &nbsp; / &nbsp; 2. Copia verde: asegurado &nbsp; / &nbsp; 3. Copia celeste: historia clínica &nbsp; / &nbsp; 4. Copia amarilla: bioestadística</p>
      <p class="official-note"><strong>NOTA:</strong> El certificado de incapacidad temporal se constituye como documento oficial. Quedará nulo en caso de presentar tachaduras, borrones, enmiendas o correcciones.</p>
      </div>${this.qrCit(item)}</footer>
    </main>`;
    // El certificado se adapta al papel elegido al imprimir: llena la hoja carta o A4 y también entra en media hoja
    // (A5 o media carta). 1rem vale 1 cm en A5 y crece con el papel; el alto que sobra se reparte en el espacio para sellos.
    // El margen va dentro de la hoja (no en @page): así se respeta aunque la impresora o el navegador usen otro.
    const estilos = `
      @page{size:landscape}
      html{--extra:0rem;font-size:10mm}
      @media print{html{--extra:clamp(0rem,(100vh - 14.4rem)/2,1.5rem);font-size:min(100vw/21,100vh/14)}}
      .cit{font-family:Arial,Helvetica,sans-serif;font-size:.225rem;color:#151515;line-height:1.2;padding:.7rem 1rem .5rem}
      .cit-head{display:grid;grid-template-columns:1fr 2fr 1.1fr;align-items:center;gap:.3rem;margin-bottom:.15rem}
      .cit-brand{display:grid;justify-items:start;gap:.053rem;font-size:.198rem}.cit-brand img{width:2.963rem;max-width:100%;height:auto;object-fit:contain}.cit-brand span{color:#555}
      .cit-title{text-align:center}.cit-title>strong{font-size:.251rem}.cit-title h1{font:700 .37rem Georgia,'Times New Roman',serif;margin:.079rem 0 0;line-height:1.15}
      .cit-number{display:grid;grid-template-columns:1fr auto;gap:.053rem .159rem;align-items:baseline;text-align:right}.cit-number>span{font-size:.212rem;text-align:left}.cit-regional{grid-column:1/-1;font-size:.251rem;color:#1d315d}.cit-number>strong{font-size:.331rem;color:#b22;font-weight:700;white-space:nowrap}
      .cit-number table{grid-column:1/-1;border-collapse:collapse;text-align:left}.cit .cit-number th,.cit .cit-number td{border:1px solid #444;padding:.026rem .132rem;font-size:.198rem}.cit .cit-number td{width:.582rem;padding:.026rem;text-align:center}.cit-number .check{margin:0}
      .check{display:inline-flex;width:.265rem;height:.265rem;align-items:center;justify-content:center;border:1px solid #333;vertical-align:middle;font-size:.225rem;line-height:1;font-weight:700;margin-left:.079rem}.check.selected{background:#eee}
      .cit table{border-collapse:collapse;table-layout:fixed;width:100%}.cit th,.cit td{border:1px solid #444;padding:.07rem .2rem;vertical-align:middle;overflow-wrap:anywhere}
      .cit th{font-size:.198rem;text-transform:uppercase}.cit-identity th,.cit-employer th{text-align:left}
      .cit-identity td,.cit-employer td{height:.66rem;font-size:.251rem;line-height:1.1;text-transform:uppercase}
      .cit-employer,.cit-main{margin-top:.12rem}
      .cit .cit-main>tbody>tr>td{padding:0;vertical-align:top}.cit .cit-left{width:64%}.cit .cit-right{width:36%}
      .cit-left table{border-style:hidden}.cit-left table+table{border-top:1px solid #444}
      .contingencies td{text-align:center;font-size:.212rem;line-height:1.15}.cit .contingencies td{padding:.07rem .1rem}.contingencies th{text-align:left}.junto{white-space:nowrap}
      .emission td,.emission th{height:.5rem}.emission th{text-align:left;width:27%}.emission .days{text-align:center;width:27%;font-size:.212rem}.emission .days strong{display:block;font-size:.344rem;line-height:1.1}
      .maternity th{text-align:left;width:44%}.maternity td{text-align:center;font-size:.212rem}
      .medical-signatures{display:grid;grid-template-columns:1fr 1fr;border-top:1px solid #444}.medical-signatures>div{display:flex;flex-direction:column;align-items:center;gap:.026rem;padding:0 .2rem .1rem;text-align:center}.medical-signatures>div+div{border-left:1px solid #444}
      .medical-signatures strong,.entity strong,.caja-signature strong{font-size:.185rem;line-height:1.2;text-transform:uppercase}
      .medical-signatures small{font-size:.212rem}.signature-space{display:block;flex:none;width:88%;height:calc(1.35rem + var(--extra));border-bottom:1px solid #777;margin-bottom:.06rem}
      .cit-right h2{text-align:center;margin:0;padding:.1rem .2rem;border-bottom:1px solid #444;font-size:.212rem;line-height:1.2}
      .amount-field{display:flex;align-items:baseline;gap:.106rem;padding:.16rem .2rem;border-bottom:1px solid #aaa}.amount-field b{flex:1;border-bottom:1px dotted #555;min-height:.291rem}
      .caja-signature{display:flex;flex-direction:column;align-items:center;gap:.1rem;padding:0 .2rem;text-align:center}.caja-signature span{width:80%;height:calc(1.5rem + var(--extra));border-bottom:1px solid #777}
      .cit-foot{display:grid;grid-template-columns:minmax(0,1fr) 2.7rem;gap:.3rem;align-items:end;margin-top:.12rem}.cit-qr{width:2.9rem;height:2.9rem;margin:0 -.2rem -.2rem 0;justify-self:end}
      .cit .entity th{text-align:center}.cit .entity td{height:1.7rem;vertical-align:top;text-align:center;padding:0 .2rem .07rem}.entity .signature-space{width:92%;height:calc(1.1rem + var(--extra));margin:0 auto .06rem}
      .extraordinary-note{border:1.5px solid #b22;margin:.12rem 0 0;padding:.08rem .2rem;font-size:.212rem;line-height:1.25}
      .copies{font-size:.198rem;margin:.12rem 0 .06rem}.official-note{font-size:.198rem;font-weight:600;margin:0}
      @media screen{body{background:#e4e5e8;padding:20px}.cit{width:21rem;min-height:14.8rem;margin:0 auto;background:#fff;box-shadow:0 2px 14px #0003}}
      @media print{.cit,.cit-main,.entity{break-inside:avoid}}
    `;
    const abierto = imprimirDocumentoAfiliacion('Certificado de incapacidad temporal · ' + item.numeroCertificado, html, 'landscape', estilos, { encabezadoEnContenido: true, margen: '0' });
    if (!abierto) return;
    this.api.registrarImpresion(item.id).subscribe({
      error: () => this.toast.error('El certificado se abrió, pero la impresión no quedó anotada en el historial.'),
    });
  }

  abrirCorreccion(item: Incapacidad): void {
    this.menuAbiertoId = null;
    this.correccion = item;
    this.catalogoCorreccion = null;
    this.formularioCorreccion = {
      fechaInicio: item.fechaInicio.slice(0, 10),
      fechaFin: item.fechaFin.slice(0, 10),
      diagnosticoId: null,
      diagnosticoTexto: item.diagnosticoTexto ?? '',
      justificacion: '',
      tipoContingenciaId: item.contingencia?.id ?? 0,
      etapaMaternidad: item.etapaMaternidad ?? '',
      tipoBaja: item.tipoBaja ?? '',
      medicoId: item.medico?.id ?? 0,
    };
    this.api.catalogo().subscribe({
      next: catalogo => { if (this.correccion?.id === item.id) this.catalogoCorreccion = catalogo; },
      error: () => this.toast.error('No se cargaron las opciones para la corrección'),
    });
  }

  get maternidadCorreccion(): boolean {
    return this.catalogoCorreccion?.contingencias.find(c => c.id === this.formularioCorreccion.tipoContingenciaId)?.codigo === 'MATERNIDAD';
  }

  get extraordinarioCorreccion(): boolean {
    return this.catalogoCorreccion?.contingencias.find(c => c.id === this.formularioCorreccion.tipoContingenciaId)?.codigo === 'RIESGO_EXTRAORDINARIO';
  }

  guardarCorreccion(): void {
    const certificado = this.correccion;
    const formulario = this.formularioCorreccion;
    if (!certificado || this.guardando || formulario.justificacion.trim().length < 10 ||
        formulario.fechaFin < formulario.fechaInicio) return;
    this.guardando = true;
    this.api.corregirConJustificacion(certificado.id, formulario).subscribe({
      next: () => {
        this.guardando = false;
        this.correccion = null;
        this.toast.exito('Corrección guardada con su justificación e historial.');
        this.cargar();
      },
      error: respuesta => {
        this.guardando = false;
        this.toast.error(respuesta?.error?.error?.message ?? 'No se pudo corregir el certificado');
      },
    });
  }

  private aplicarAccion(item: Incapacidad, accion: string, motivo = ''): void {
    if (this.accionEnCurso) return;
    this.accionEnCurso = true;
    this.api.accion(item.id, accion, motivo).subscribe({
      next: () => {
        this.accionEnCurso = false;
        this.toast.exito('Estado actualizado');
        this.cargar();
      },
      error: e => {
        this.accionEnCurso = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo actualizar el estado');
      },
    });
  }

  private formularioVacio() {
    const hoy = new Date();
    const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    return {
      personaId: null as number | null,
      medicoId: null as number | null,
      tipoContingenciaId: null as number | null,
      empresaId: null as number | null,
      fechaInicio: fecha,
      fechaFin: fecha,
      tipoBaja: '', etapaMaternidad: '', diagnosticoId: null as number | null, diagnosticoTexto: '',
      observacion: '',
    };
  }
}
