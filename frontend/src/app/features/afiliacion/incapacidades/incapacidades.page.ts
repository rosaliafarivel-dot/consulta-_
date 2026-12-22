import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { CatalogoIncapacidad, Incapacidad, IncapacidadesService, OpcionCertificado } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';
import { AuthService } from '../../../core/services/auth.service';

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
  formularioCorreccion = { fechaInicio: '', fechaFin: '', diagnosticoTexto: '', justificacion: '',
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

  verKardex = false;
  historial?: ReturnType<IncapacidadesService['kardex']>;
  buscarKardex(persona: OpcionCertificado | null): void {
    this.historial = persona ? this.api.kardex(persona.id) : undefined;
  }
  get maternidad(): boolean {
    return this.catalogo?.contingencias.find(c => c.id === this.form.tipoContingenciaId)?.codigo === 'MATERNIDAD';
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
    auth: AuthService,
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
    const salario = item.calculoVigente?.salarioBase;
    const subsidio = item.calculoVigente?.montoTotal;
    const dinero = (valor: number | string | null | undefined): string => valor == null
      ? '' : new Intl.NumberFormat('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor));
    const html = `<main class="document cit">
      <header class="cit-head">
        <div class="cit-brand"><img src="${new URL('assets/brand/integra-logo.png', document.baseURI).href}" alt="INTEGRA · Caja de Salud de Caminos y R.A."><span>Sistema institucional · Afiliación</span></div>
        <div class="cit-title"><strong>CAJA DE SALUD DE CAMINOS Y R.A.</strong><h1>CERTIFICADO DE INCAPACIDAD TEMPORAL<br>(C.I.T.)</h1></div>
        <div class="cit-number"><span>FORM. AF-04</span><strong>N.º ${escapar(item.numeroFormulario || item.numeroCertificado)}</strong><table><tbody><tr><th>PRIMERA BAJA</th><td>${check(item.tipoBaja === 'PRIMERA')}</td></tr><tr><th>BAJA CONTINUA</th><td>${check(item.tipoBaja === 'CONTINUA')}</td></tr></tbody></table></div>
      </header>
      <table class="cit-identity"><thead><tr><th>1. Apellido paterno</th><th>2. Apellido materno</th><th>3. Nombre</th><th>4. N.º matrícula asegurado</th></tr></thead>
        <tbody><tr><td>${escapar(apellidoPaterno)}</td><td>${escapar(apellidoMaterno)}</td><td>${escapar(nombres)}</td><td>${escapar(item.asegurado?.matricula)}</td></tr></tbody></table>
      <table class="cit-employer"><tbody><tr><th>5. Nombre o razón social del empleador</th><th>6. N.º patronal del empleador</th></tr>
        <tr><td>${escapar(item.empresa?.razonSocial)}</td><td>${escapar(item.empresa?.numeroPatronal)}</td></tr></tbody></table>
      <table class="cit-main"><tbody><tr><td class="cit-left">
        <table class="contingencies"><tbody><tr><th colspan="3">7. CONTINGENCIA</th></tr><tr>
          <td>Riesgo profesional 90 % ${check(contingencia === 'RIESGO_PROFESIONAL')}</td>
          <td>Enfermedad 75 % ${check(contingencia === 'ENFERMEDAD_COMUN')}</td>
          <td>Maternidad 90 % ${check(contingencia === 'MATERNIDAD')}</td>
        </tr></tbody></table>
        <table class="emission"><tbody><tr><th>8. Emisión del C.I.T.</th><td><b>Desde:</b> ${escapar(fecha(item.fechaInicio))}</td><td rowspan="2" class="days">N.º días de incapacidad<strong>${escapar(item.cantidadDias)}</strong></td></tr>
          <tr><td><b>Fecha:</b> ${escapar(fecha(item.fechaEmision))}</td><td><b>Hasta:</b> ${escapar(fecha(item.fechaFin))}</td></tr></tbody></table>
        <table class="maternity"><tbody><tr><th>9. En caso de maternidad:</th><td>Prenatal ${check(item.etapaMaternidad === 'PRENATAL')}</td><td>Posnatal ${check(item.etapaMaternidad === 'POSNATAL')}</td></tr></tbody></table>
        <div class="medical-signatures"><div><span class="signature-space"></span><strong>Sello y firma del médico tratante</strong><small>${escapar([item.medico?.nombre, item.medico?.apellidoPaterno, item.medico?.apellidoMaterno].filter(Boolean).join(' '))}</small></div><div><span class="signature-space"></span><strong>Sello y firma del jefe médico, director o encargado del hospital / clínica</strong></div></div>
      </td><td class="cit-right"><h2>11. CERTIFICACIÓN · CSCyRA</h2><div class="amount-field"><span>Salario del empleado Bs.</span><b>${escapar(dinero(salario))}</b></div><div class="amount-field"><span>Importe del subsidio Bs.</span><b>${escapar(dinero(subsidio))}</b></div><div class="amount-field"><span>Son Bs.</span><b></b></div><div class="caja-signature"><span></span><strong>Sello y firma · CSCyRA</strong></div></td></tr></tbody></table>
      <table class="entity"><tbody><tr><th colspan="3">10. DATOS DE LA ENTIDAD, EMPRESA O INSTITUCIÓN</th></tr><tr>
        <td><span class="signature-space"></span><strong>Firma del asegurado(a)</strong></td>
        <td><span class="signature-space"></span><strong>Lugar y fecha de recepción del C.I.T. por parte del empleador</strong></td>
        <td><span class="signature-space"></span><strong>Sello y firma de la empresa, institución o entidad</strong></td>
      </tr></tbody></table>
      <p class="copies">1. Blanco original &nbsp; / &nbsp; 2. Copia verde: asegurado &nbsp; / &nbsp; 3. Copia celeste: historia clínica &nbsp; / &nbsp; 4. Copia amarilla: bioestadística</p>
      <p class="official-note"><strong>NOTA:</strong> El certificado de incapacidad temporal se constituye como documento oficial. Quedará nulo en caso de presentar tachaduras, borrones, enmiendas o correcciones.</p>
    </main>`;
    const estilos = `
      @page{size:A4 portrait;margin:8mm}
      .cit{font-family:Arial,Helvetica,sans-serif;font-size:8px;color:#151515;line-height:1.2}
      .cit-head{display:grid;grid-template-columns:1fr 3.2fr 1.2fr;align-items:center;gap:5px;min-height:56px;margin-bottom:5px}
      .cit-brand{display:grid;align-content:center;justify-items:start;gap:3px;font-size:6px;line-height:1.1}.cit-brand img{width:108px;height:auto;object-fit:contain}.cit-brand span{color:#555}
      .cit-title{text-align:center}.cit-title>strong{font-size:10px}.cit-title h1{font:700 14px Georgia,'Times New Roman',serif;margin:4px 0 0;line-height:1.1}
      .cit-number{display:grid;gap:3px;text-align:right}.cit-number>span{font-size:8px}.cit-number>strong{font-size:14px;color:#b22;font-weight:700}
      .cit-number table{border-collapse:collapse;text-align:left}.cit-number th,.cit-number td{border:1px solid #444;padding:2px 3px;font-size:7px}.cit-number td{width:22px}
      .check{display:inline-flex;width:11px;height:11px;align-items:center;justify-content:center;border:1px solid #333;vertical-align:middle;font-size:8px;font-weight:700;margin-left:2px}.check.selected{background:#eee}
      .cit table{border-collapse:collapse;table-layout:fixed;width:100%}.cit th,.cit td{border:1px solid #444;padding:4px 4px;vertical-align:middle;overflow-wrap:anywhere}
      .cit th{font-size:7px;text-transform:uppercase}.cit-identity th{text-align:left}.cit-identity td{height:31px;font-size:9px;text-transform:uppercase}
      .cit-employer{margin-top:3px}.cit-employer th{text-align:left}.cit-employer td{height:26px;font-size:9px;text-transform:uppercase}
      .cit-main{margin-top:3px}.cit-main>tbody>tr>td{padding:0;vertical-align:top}.cit-left{width:61%}.cit-right{width:39%}
      .contingencies td{text-align:center;font-size:7px;padding:4px 2px}.contingencies th{text-align:left}.contingencies .check{width:9px;height:9px}
      .emission td,.emission th{height:27px}.emission th{text-align:left;width:28%}.emission td{font-size:8px}.emission .days{text-align:center;width:19%;font-size:7px}.emission .days strong{display:block;font-size:13px;margin-top:4px}
      .maternity th{text-align:left;width:43%}.maternity td{text-align:center;font-size:7px;padding:4px 2px}
      .medical-signatures{display:grid;grid-template-columns:1fr 1fr;min-height:56mm}.medical-signatures>div{display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;border:1px solid #444;border-top:0;padding:4px;text-align:center}.medical-signatures strong,.entity strong,.caja-signature strong{font-size:7px;text-transform:uppercase}
      .medical-signatures small{font-size:7px}.signature-space{display:block;width:88%;height:23mm;border-bottom:1px solid #777;margin-bottom:2px}
      .cit-right h2{text-align:center;margin:0;padding:4px;border-bottom:1px solid #444;font-size:8px}
      .amount-field{display:flex;align-items:baseline;gap:3px;min-height:14mm;padding:8px 4px;border-bottom:1px solid #aaa;font-size:8px}.amount-field b{flex:1;border-bottom:1px dotted #555;min-height:11px}
      .caja-signature{height:27mm;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:4px;padding:4px}.caja-signature span{width:74%;height:15mm;border-bottom:1px solid #777}
      .entity{margin-top:3px}.entity th{text-align:center}.entity td{height:30mm;vertical-align:bottom;text-align:center;padding:4px}.entity .signature-space{height:20mm;margin:auto auto 3px}
      .copies{font-size:7px;margin:5px 2px 3px}.official-note{font-size:7px;line-height:1.25;font-weight:600;margin:0 2px}
      @media print{.cit{break-inside:avoid}.cit-main,.entity{break-inside:avoid}}
    `;
    imprimirDocumentoAfiliacion('Certificado de incapacidad temporal · ' + item.numeroCertificado, html, 'portrait', estilos, { encabezadoEnContenido: true, margen: '10mm' });
  }

  abrirCorreccion(item: Incapacidad): void {
    this.menuAbiertoId = null;
    this.correccion = item;
    this.catalogoCorreccion = null;
    this.formularioCorreccion = {
      fechaInicio: item.fechaInicio.slice(0, 10),
      fechaFin: item.fechaFin.slice(0, 10),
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
      tipoBaja: '', etapaMaternidad: '', diagnosticoTexto: '',
      observacion: '',
    };
  }
}
