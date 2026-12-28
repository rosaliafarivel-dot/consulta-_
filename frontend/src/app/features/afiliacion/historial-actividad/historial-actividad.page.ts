import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit } from '@angular/core';
import { FiltroHistorial, HistorialActividad, IncapacidadesService, UsuarioHistorial, UsuariosHistorial } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { escaparImpresion } from '../../enfermeria/print-document';
import { imprimirDocumentoAfiliacion } from '../afiliacion-impresion';

const diaBolivia = (dias = 0) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date(Date.now() - dias * 86400000));

/** Quién hizo qué y cuándo en Vigencia de Derechos. Solo lectura. */
@Component({
  standalone: false,
  selector: 'app-historial-actividad',
  templateUrl: './historial-actividad.page.html',
  styleUrls: ['./historial-actividad.page.scss'],
})
export class HistorialActividadPage implements OnInit {
  desde = diaBolivia(30);
  hasta = diaBolivia();
  accion = '';
  textoUsuario = '';

  resumen?: UsuariosHistorial;
  cargando = false;
  error = '';

  /** Usuario desplegado y lo que hizo. */
  abierto = '';
  detalle?: HistorialActividad;
  pagina = 1;
  cargandoDetalle = false;
  errorDetalle = false;

  descargando = false;
  /** Filtros del listado visible: el detalle, el Excel y la impresión usan estos, no los que aún no se buscaron. */
  private aplicado: FiltroHistorial = { desde: this.desde, hasta: this.hasta, usuario: '', accion: '' };
  private solicitud = 0;
  private solicitudDetalle = 0;

  constructor(private api: IncapacidadesService, private toast: ToastService) {}

  ngOnInit(): void { this.buscar(); }

  get visibles(): UsuarioHistorial[] {
    const plano = (v: string) => v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const palabras = plano(this.textoUsuario).split(/\s+/).filter(Boolean);
    return (this.resumen?.usuarios ?? []).filter(u => palabras.every(p => plano(u.usuario).includes(p)));
  }

  porUsuario(_: number, u: UsuarioHistorial): string { return u.usuario; }

  buscar(): void {
    if (!this.desde || !this.hasta) { this.error = 'Elige las fechas «Desde» y «Hasta».'; return; }
    if (this.hasta < this.desde) { this.error = '«Hasta» debe ser igual o posterior a «Desde».'; return; }
    this.aplicado = { desde: this.desde, hasta: this.hasta, usuario: '', accion: this.accion };
    this.cerrar();
    const solicitud = ++this.solicitud;
    this.cargando = true;
    this.error = '';
    this.api.historialUsuarios(this.aplicado).subscribe({
      next: resumen => {
        if (solicitud !== this.solicitud) return;
        this.resumen = resumen;
        this.cargando = false;
      },
      error: (e: HttpErrorResponse) => {
        if (solicitud !== this.solicitud) return;
        this.cargando = false;
        this.error = e.status === 403 ? 'Solo un administrador puede ver el historial de actividad.' : 'No se pudo cargar el historial.';
      },
    });
  }

  limpiar(): void {
    this.desde = diaBolivia(30);
    this.hasta = diaBolivia();
    this.accion = this.textoUsuario = '';
    this.buscar();
  }

  alternar(usuario: string): void {
    if (this.abierto === usuario) { this.cerrar(); return; }
    this.cerrar();
    this.abierto = usuario;
    this.cargarDetalle(1);
  }

  private cerrar(): void {
    this.solicitudDetalle++;
    this.abierto = '';
    this.detalle = undefined;
    this.cargandoDetalle = this.errorDetalle = false;
  }

  cargarDetalle(pagina = this.pagina): void {
    const solicitud = ++this.solicitudDetalle;
    this.cargandoDetalle = true;
    this.errorDetalle = false;
    this.api.historial({ ...this.aplicado, usuario: this.abierto }, pagina).subscribe({
      next: detalle => {
        if (solicitud !== this.solicitudDetalle) return;
        this.detalle = detalle;
        this.pagina = pagina;
        this.cargandoDetalle = false;
      },
      error: () => {
        if (solicitud !== this.solicitudDetalle) return;
        this.cargandoDetalle = false;
        this.errorDetalle = true;
      },
    });
  }

  /** Sin usuario descarga lo de todos. */
  descargarExcel(usuario = ''): void {
    if (this.descargando) return;
    this.descargando = true;
    this.api.historialExcel({ ...this.aplicado, usuario }).subscribe({
      next: archivo => {
        const enlace = document.createElement('a');
        enlace.href = URL.createObjectURL(archivo);
        enlace.download = `historial-${usuario ? usuario.replace(/[^\p{L}\d]+/gu, '-').toLowerCase() + '-' : ''}${this.aplicado.desde}-a-${this.aplicado.hasta}.xlsx`;
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(enlace.href), 10000);
        this.descargando = false;
      },
      error: () => { this.descargando = false; this.toast.error('No se pudo generar el Excel. Prueba con un período más corto.'); },
    });
  }

  imprimir(): void {
    const datos = this.detalle;
    if (!datos?.filas.length) return;
    const e = escaparImpresion;
    const dia = (f: string) => f.split('-').reverse().join('/');
    const momento = (f: string) => new Date(f).toLocaleString('es-BO', { timeZone: 'America/La_Paz', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
    const paginas = Math.ceil(datos.total / datos.porPagina);
    const filtros = [`Usuario: ${this.abierto}`, `Del ${dia(this.aplicado.desde)} al ${dia(this.aplicado.hasta)}`,
      this.resumen?.acciones.find(a => a.codigo === this.aplicado.accion)?.nombre, paginas > 1 ? `Página ${this.pagina} de ${paginas}` : ''].filter(Boolean).join(' · ');
    imprimirDocumentoAfiliacion('Historial de actividad', `<main class="document"><h1 class="historial-titulo">Historial de actividad</h1><p>${e(filtros)}</p>
      <table class="grid"><thead><tr><th>Fecha y hora</th><th>Rol</th><th>Qué hizo</th><th>Certificado</th><th>Asegurado</th><th>Motivo</th></tr></thead><tbody>
      ${datos.filas.map(f => `<tr>${[momento(f.fechaHora), f.rol, f.accion, f.certificado, f.asegurado, f.detalle].map(v => `<td class="left">${e(v || '—')}</td>`).join('')}</tr>`).join('')}
      </tbody></table></main>`, 'landscape', '.historial-titulo{font-size:16px;margin:0}.grid tr{break-inside:avoid}.grid td{overflow-wrap:anywhere}');
  }
}
