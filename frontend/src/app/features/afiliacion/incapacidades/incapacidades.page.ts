import { Component, OnDestroy, OnInit } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { Subscription } from 'rxjs';
import { CatalogoIncapacidad, Incapacidad, IncapacidadesService, OpcionCertificado } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { imprimirDocumento } from '../../enfermeria/print-document';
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

  private consultaCatalogo?: Subscription;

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

  cargarCatalogo(): void {
    this.errorCatalogo = false;
    this.consultaCatalogo?.unsubscribe();
    this.consultaCatalogo = this.api.contingencias().subscribe({
      next: catalogo => { this.catalogo = catalogo; },
      error: () => { this.errorCatalogo = true; },
    });
  }

  cargar(): void {
    this.cargando = true;
    this.errorListado = false;
    this.api.listar().subscribe({
      next: lista => {
        this.lista = lista;
        this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filtradas.length / this.porPagina)));
        this.cargando = false;
      },
      error: () => { this.cargando = false; this.errorListado = true; },
    });
  }

  get estados(): string[] {
    const estados = new Set(this.lista.map(item => item.estado));
    if (this.filtroEstado) estados.add(this.filtroEstado);
    return [...estados].sort();
  }

  get filtradas(): Incapacidad[] {
    const termino = this.filtroTexto.trim().toLowerCase();
    return this.lista.filter(item =>
      (!this.filtroEstado || item.estado === this.filtroEstado) &&
      [item.numeroCertificado, item.asegurado?.nombreCompleto, item.asegurado?.documento, item.asegurado?.matricula]
        .some(valor => valor?.toLowerCase().includes(termino))
    );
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
    const filas = [
      ['Formulario', item.numeroFormulario], ['Certificado', item.numeroCertificado],
      ['Asegurado', item.asegurado?.nombreCompleto], ['Documento', item.asegurado?.documento],
      ['Matrícula', item.asegurado?.matricula], ['Empresa', item.empresa?.razonSocial],
      ['Contingencia', item.contingencia?.nombre], ['Etapa de maternidad', item.etapaMaternidad],
      ['Tipo de baja', item.tipoBaja], ['Fecha de emisión', item.fechaEmision],
      ['Fecha de inicio', item.fechaInicio], ['Fecha de fin', item.fechaFin],
      ['Cantidad de días', item.cantidadDias], ['Médico', [item.medico?.nombre, item.medico?.apellidoPaterno, item.medico?.apellidoMaterno].filter(Boolean).join(' ')],
      ['Registro profesional', item.medico?.registroProfesional], ['Diagnóstico', item.diagnosticoTexto],
      ['Observación', item.observacion],
    ];
    const html = `<h1>CERTIFICADO DE INCAPACIDAD TEMPORAL</h1><table><tbody>${filas.map(([etiqueta,valor]) =>
      `<tr><th>${escapar(etiqueta)}</th><td>${escapar(valor)}</td></tr>`).join('')}</tbody></table>
      <p>Estado: ${escapar(this.etiquetaEstado(item.estado))}</p><div class="firmas"><span>Médico</span><span>Asegurado</span></div>`;
    imprimirDocumento('Certificado de incapacidad temporal · ' + item.numeroCertificado, html, 'portrait');
  }

  abrirCorreccion(item: Incapacidad): void {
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
