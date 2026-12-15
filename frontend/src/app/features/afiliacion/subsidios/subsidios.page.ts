import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { SubsidiosService, LoteDesvinculacion, PersonaLote } from '../../../core/services/subsidios.service';
import { Empresa } from '../../../core/models/persona.model';
import { AvisoCotizacion, PadronService } from '../../../core/services/padron.service';
import { OpcionBuscable } from '../../../shared/components/select-buscable/select-buscable.component';
import { ToastService } from '../../../shared/services/toast.service';

const SECCIONES = {
  formularios: { etiqueta: 'Formularios', titulo: 'Formularios registrados', columna: 'Asignación', detalle: 'Establecimiento' },
  lotes: { etiqueta: 'Desvinculación masiva', titulo: 'Lotes de desvinculación', columna: 'Empresa', detalle: 'Personas' },
  reconocimientos: { etiqueta: 'Reconocimientos', titulo: 'Solicitudes de reconocimiento', columna: 'Empresa', detalle: 'Monto solicitado' },
};

type Vista = keyof typeof SECCIONES;

interface FilaSubsidio {
  lote?: LoteDesvinculacion;
  referencia: string;
  estado: string;
  nombre: string;
  detalle?: string | number;
  monto?: string | number;
}

@Component({
  standalone: false,
  selector: 'app-subsidios',
  templateUrl: './subsidios.page.html',
  styleUrls: ['./subsidios.page.scss'],
})
export class SubsidiosPage implements OnInit, OnDestroy {
  readonly secciones = SECCIONES;
  readonly vistas: Vista[] = ['formularios', 'lotes', 'reconocimientos'];
  readonly porPagina = 10;
  vista: Vista = 'formularios';
  filas: FilaSubsidio[] = [];
  pagina = 1;
  busqueda = '';
  cargando = false;
  errorListado = false;
  guardando = false;
  private consulta?: Subscription;
  private consultaCandidatos?: Subscription;
  private consultaAviso?: Subscription;
  loteAbierto: LoteDesvinculacion | null = null;
  candidatos: PersonaLote[] = [];
  candidatosTotal = 0;
  candidatosPagina = 1;
  candidatosBusqueda = '';
  cargandoCandidatos = false;
  errorCandidatos = '';
  seleccionados = new Set<number>();
  revisionLote = '';

  empresas: OpcionBuscable[] = [];
  empleadores = new Map<number, Empresa>();
  fueraDePlazo = 0;
  avisoTardio: AvisoCotizacion | null = null;
  cargandoAviso = false;
  errorAviso = '';
  cargandoEmpresas = false;
  errorEmpresas = false;
  serie = 'A';
  desde: number | null = null;
  hasta: number | null = null;
  empresaId: number | null = null;
  causal = 'DESVINCULACION';
  readonly causalesEmpresa = [
    { valor: 'CAMBIO_ENTE_GESTOR', etiqueta: 'Cambio de ente gestor' },
    { valor: 'CIERRE_EMPRESA', etiqueta: 'Cierre de la empresa' },
  ];
  @ViewChild('listadoLotes') private listadoLotes?: ElementRef<HTMLElement>;
  fecha = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/La_Paz' }).format(new Date());

  constructor(
    private api: SubsidiosService,
    private padron: PadronService,
    private toast: ToastService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    this.vista = this.route.snapshot.data['vista'] ?? 'formularios';
    if (this.vista === 'lotes') {
      const empresaId = Number(this.route.snapshot.queryParamMap.get('empresaId'));
      if (Number.isSafeInteger(empresaId) && empresaId > 0) this.empresaId = empresaId;
      this.cargarEmpresas();
    }
    this.cargar();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.consultaCandidatos?.unsubscribe();
    this.consultaAviso?.unsubscribe();
  }

  get filasFiltradas(): FilaSubsidio[] {
    const termino = this.busqueda.trim().toLowerCase();
    if (!termino) return this.filas;
    return this.filas.filter(fila => [fila.referencia, fila.nombre, this.etiquetaEstado(fila.estado), fila.detalle]
      .some(valor => String(valor ?? '').toLowerCase().includes(termino)));
  }

  get errorRango(): string | null {
    if (this.desde === null || this.hasta === null) return null;
    if (![this.desde, this.hasta].every(n => Number.isInteger(n) && n >= 1 && n <= 2147483647)) {
      return 'Ingresa números enteros del 1 al 2.147.483.647.';
    }
    if (this.hasta < this.desde) return 'El número final debe ser igual o mayor que el inicial.';
    if (this.hasta - this.desde >= 5000) return 'Puedes cargar hasta 5.000 formularios por rango.';
    return null;
  }

  cargarEmpresas(): void {
    this.cargandoEmpresas = true;
    this.errorEmpresas = false;
    this.padron.listarEmpresas().subscribe({
      next: empresas => {
        this.empleadores = new Map(empresas.map(e => [e.mpr_id, e]));
        this.empresas = empresas.map(e => ({
          valor: e.mpr_id, etiqueta: e.mpr_razon_social,
          detalle: [e.mpr_nit, e.mpr_numero_patronal].filter(Boolean).join(' · '),
        }));
        this.cargandoEmpresas = false;
      },
      error: () => { this.errorEmpresas = true; this.cargandoEmpresas = false; },
    });
  }

  volverAlListado(): void {
    this.consultaCandidatos?.unsubscribe();
    this.consultaAviso?.unsubscribe();
    this.loteAbierto = null;
    this.avisoTardio = null;
    this.cargandoAviso = false;
    this.errorAviso = '';
    this.seleccionados.clear();
    this.revisionLote = '';
    this.listadoLotes?.nativeElement.focus();
    this.listadoLotes?.nativeElement.scrollIntoView({ block: 'start' });
  }

  buscar(termino: string): void {
    this.busqueda = termino;
    this.pagina = 1;
  }

  cargar(): void {
    this.consulta?.unsubscribe();
    this.cargando = true;
    this.errorListado = false;
    const siguiente = (filas: FilaSubsidio[]) => {
      this.filas = filas;
      this.pagina = Math.min(this.pagina, Math.max(1, Math.ceil(this.filasFiltradas.length / this.porPagina)));
      this.cargando = false;
    };
    const error = () => { this.cargando = false; this.errorListado = true; };

    switch (this.vista) {
      case 'formularios':
        this.consulta = this.api.formularios().subscribe({
          next: filas => siguiente(filas.map(f => ({
            referencia: `${f.serie}-${f.numero}`, estado: f.estado,
            nombre: f.medico || 'Sin asignar', detalle: f.establecimiento ?? '—',
          }))), error,
        });
        break;
      case 'lotes':
        this.consulta = this.api.lotes().subscribe({
          next: filas => siguiente(filas.map(l => ({
            lote: l, referencia: l.numero, estado: l.estado, nombre: l.empresa?.razonSocial || 'Sin empresa',
            detalle: l.detalles.length,
          }))), error,
        });
        break;
      case 'reconocimientos':
        this.consulta = this.api.reconocimientos().subscribe({
          next: filas => siguiente(filas.map(r => ({
            referencia: r.numero, estado: r.estado, nombre: r.empresa?.razonSocial || 'Sin empresa',
            monto: r.montoSolicitado,
          }))), error,
        });
        break;
    }
  }

  cargarRango(): void {
    const { desde, hasta } = this;
    const serie = this.serie.trim().toUpperCase();
    if (this.guardando || !serie || desde === null || hasta === null || this.errorRango) return;

    this.guardando = true;
    this.api.cargarFormularios(serie, desde, hasta).subscribe({
      next: resultado => {
        this.guardando = false;
        this.serie = serie;
        this.desde = null;
        this.hasta = null;
        this.toast.exito(`Nuevos: ${resultado.creados}. Ya registrados: ${resultado.existentes}.`);
        this.buscar('');
        this.cargar();
      },
      error: e => {
        this.guardando = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo cargar el rango');
      },
    });
  }

  etiquetaCausal(causal?: string | null): string {
    return this.causalesEmpresa.find(item => item.valor === causal)?.etiqueta ?? causal ?? 'Sin causal';
  }

  nuevoLote(): void {
    const causal = this.causal.trim();
    if (this.guardando || !this.empresaId || !causal) return;

    this.guardando = true;
    this.api.crearLote({ empresaId: this.empresaId, causalPorDefecto: causal, fechaPorDefecto: this.fecha }).subscribe({
      next: lote => {
        this.guardando = false;
        this.abrirLote(lote);
        this.empresaId = null;
        this.causal = 'DESVINCULACION';
        this.toast.exito('Lote creado en borrador');
        this.buscar('');
        this.cargar();
      },
      error: e => {
        this.guardando = false;
        this.toast.error(e?.error?.error?.message ?? 'No se pudo crear el lote');
      },
    });
  }

  abrirLote(lote: LoteDesvinculacion): void {
    this.consultaAviso?.unsubscribe();
    this.loteAbierto = lote;
    this.fueraDePlazo = lote.detalles.filter(d => d.fueraDePlazo).length;
    this.avisoTardio = null;
    this.errorAviso = '';
    this.cargandoAviso = true;
    this.consultaAviso = this.padron.avisoCotizacion(lote.empresaId).subscribe({
      next: aviso => {
        if (this.loteAbierto?.id === lote.id) { this.avisoTardio = aviso; this.cargandoAviso = false; }
      },
      error: () => {
        if (this.loteAbierto?.id === lote.id) {
          this.cargandoAviso = false;
          this.errorAviso = 'No se pudieron consultar los saldos registrados por Cotizaciones.';
        }
      },
    });
    this.candidatosPagina = 1;
    this.candidatosBusqueda = '';
    this.seleccionados.clear();
    this.revisionLote = '';
    if (lote.estado === 'BORRADOR') this.buscarCandidatos();
  }

  buscarCandidatos(): void {
    if (!this.loteAbierto) return;
    this.consultaCandidatos?.unsubscribe();
    this.cargandoCandidatos = true;
    this.errorCandidatos = '';
    this.consultaCandidatos = this.api.candidatosLote(this.loteAbierto.id, this.candidatosBusqueda, this.candidatosPagina).subscribe({
      next: r => { this.candidatos = r.items; this.candidatosTotal = r.total; this.cargandoCandidatos = false; },
      error: e => { this.cargandoCandidatos = false; this.errorCandidatos = e?.error?.error?.message ?? 'No se pudieron cargar los trabajadores'; }
    });
  }

  marcarTrabajador(id: number, marcado: boolean): void {
    if (marcado) this.seleccionados.add(id); else this.seleccionados.delete(id);
  }

  agregarTrabajadores(): void {
    if (!this.loteAbierto || !this.seleccionados.size || this.guardando) return;
    this.guardando = true;
    this.api.agregarTrabajadores(this.loteAbierto.id, [...this.seleccionados]).subscribe({
      next: lote => {
        this.guardando = false; this.abrirLote(lote); this.cargar();
        this.toast.exito('Trabajadores agregados al borrador');
      },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudieron agregar los trabajadores'); }
    });
  }

  guardarFormularioBaja(detalle: LoteDesvinculacion['detalles'][number], numero:string): void {
    if (!this.loteAbierto || this.guardando) return;
    this.guardando = true;
    this.api.guardarFormularioBaja(this.loteAbierto.id, detalle.id, numero).subscribe({
      next: ({data}) => { detalle.numeroFormulario = data.numeroFormulario; this.guardando = false; this.toast.exito('Número de formulario guardado'); },
      error: () => { this.guardando = false; this.toast.error('No se pudo guardar el número de formulario'); },
    });
  }
  quitarTrabajador(detalleId: number): void {
    if (!this.loteAbierto || this.guardando) return;
    const lote = this.loteAbierto;
    this.guardando = true;
    this.api.quitarTrabajador(lote.id, detalleId).subscribe({
      next: () => { this.guardando = false; this.abrirLote({ ...lote, detalles: lote.detalles.filter(d => d.id !== detalleId) }); this.cargar(); },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudo retirar el trabajador'); }
    });
  }

  revisarLote(): void {
    if (!this.loteAbierto || this.guardando) return;
    this.guardando = true;
    this.api.revisarLote(this.loteAbierto.id).subscribe({
      next: r => {
        this.guardando = false; this.loteAbierto = r.lote;
        this.fueraDePlazo = r.lote.detalles.filter(d => d.fueraDePlazo).length;
        this.revisionLote = r.advertencias.length ? r.advertencias.map(a => a.mensaje).join('. ') :
          r.listoParaProcesar ? 'Borrador revisado. Los trabajadores seleccionados mantienen su afiliación activa. Aún no se ejecutó ninguna baja.' : 'Agregue trabajadores para revisar el borrador.';
      },
      error: e => { this.guardando = false; this.toast.error(e?.error?.error?.message ?? 'No se pudo revisar el lote'); }
    });
  }

  etiquetaEstado(estado: string): string {
    const texto = estado.toLowerCase().replace(/_/g, ' ');
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
}
