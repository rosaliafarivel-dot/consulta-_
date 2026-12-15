import { Component, DestroyRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../../core/services/auth.service';
import { DocumentosEmitidosService } from '../../../../core/services/documentos-emitidos.service';
import { DetalleMoraService } from './detalle-mora.service';
import { AccionMora, CongelamientoMora, CorteMora, DetalleCorteMora, DocumentoCobranza, EmpresaMora, FiltroPeriodoMora, NOMBRES_ESTADO_MORA, PeriodoMora, VistaEmpresaMora, VistaPreviaCongelamiento } from './detalle-mora.model';

interface PuntoCorte { fecha: string; total: number; x: number; y: number; }
type RangoHistorico = '7' | '30' | '90' | 'gestion' | 'todo' | 'personalizado';

@Component({
  standalone: false,
  selector: 'app-detalle-empresa-mora',
  templateUrl: './detalle-empresa-mora.component.html',
  styleUrls: ['./detalle-empresa-mora.component.scss']
})
export class DetalleEmpresaMoraComponent implements OnInit {
  private readonly api = inject(DetalleMoraService);
  private readonly documentos = inject(DocumentosEmitidosService);
  imprimiendo = false;
  private readonly destruir = inject(DestroyRef);
  private readonly auth = inject(AuthService);
  @Input({ required: true }) empresa!: EmpresaMora;
  @Input() vistaInicial: VistaEmpresaMora = 'resumen';
  @Input() puedeCongelar = false;
  @Output() volver = new EventEmitter<void>();
  @Output() notificar = new EventEmitter<void>();

  readonly hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit', day: '2-digit' }).format();
  readonly nombresEstado = NOMBRES_ESTADO_MORA;
  readonly vistas: { clave: VistaEmpresaMora; etiqueta: string }[] = [
    { clave: 'resumen', etiqueta: 'Resumen' }, { clave: 'periodos', etiqueta: 'Períodos y liquidación' },
    { clave: 'notas', etiqueta: 'Seguimiento de notas' }, { clave: 'historico', etiqueta: 'Histórico de liquidaciones' },
    { clave: 'planes', etiqueta: 'Planes de pago' }, { clave: 'juridico', etiqueta: 'Congelamiento jurídico' }
  ];
  readonly rangos: { clave: RangoHistorico; etiqueta: string }[] = [
    { clave: '7', etiqueta: 'Últimos 7 días' }, { clave: '30', etiqueta: 'Últimos 30 días' }, { clave: '90', etiqueta: 'Últimos 90 días' },
    { clave: 'gestion', etiqueta: 'Gestión actual' }, { clave: 'todo', etiqueta: 'Todo el historial' },
    { clave: 'personalizado', etiqueta: 'Rango personalizado' }
  ];
  readonly etapas: AccionMora[] = [
    'NOTA_DE_AVISO', 'NOTA_DE_CARGO', 'PROCESO_COACTIVO'
  ];
  vista: VistaEmpresaMora = 'resumen';
  filtroPeriodo: FiltroPeriodoMora = 'TODOS';
  rango: RangoHistorico = '30';
  periodosAbiertos = new Set<string>();
  filtro = { desde: '', hasta: '', gestion: '', periodo: '', rango: '' };
  filtroAplicado = { ...this.filtro };
  cortes: CorteMora[] = [];
  detalleHistorico: DetalleCorteMora | null = null;
  congelamiento: VistaPreviaCongelamiento | null = null;
  informeSeleccionado: number | null = null;
  fechaEfectiva = '';
  motivo = '';
  referencia = '';
  respaldo: File | null = null;
  procesando = false;
  cargandoHistorico = false;
  cargandoCorte = false;
  aviso = '';
  error = '';
  errorCongelamiento = '';
  puntos: PuntoCorte[] = [];
  marcas: { fecha: string; x: number; total: number }[] = [];
  ejeImportes: number[] = [];
  trazado = '';
  paginaHistorico = 1;
  readonly tamanoPagina = 30;
  private aperturaCorte = 0;
  private consultaHistorico = 0;
  private historicoCargado = false;
  private corteCompleto = false;

  get periodosMostrados(): PeriodoMora[] {
    return this.empresa.detallePeriodos.filter(p => this.filtroPeriodo === 'TODOS' ||
      this.filtroPeriodo === 'ACTUACIONES' && p.actuacion?.estado === 'HABILITADA' || p.etapa === this.filtroPeriodo);
  }
  get periodosCorte(): PeriodoMora[] {
    if (this.corteCompleto) return this.detalleHistorico?.periodos || [];
    const { periodo, gestion } = this.filtroAplicado;
    return (this.detalleHistorico?.periodos || []).filter(p => (!periodo || p.periodo === periodo) && (!gestion || p.periodo.startsWith(gestion + '-')));
  }
  get cortesVisibles(): CorteMora[] {
    const inicio = (this.paginaHistorico - 1) * this.tamanoPagina;
    return this.cortes.slice(inicio, inicio + this.tamanoPagina);
  }
  get paginasHistorico(): number { return Math.max(1, Math.ceil(this.cortes.length / this.tamanoPagina)); }
  get variacion(): number {
    return this.puntos.length > 1 ? this.puntos[this.puntos.length - 1].total - this.puntos[0].total : 0;
  }
  cantidadEtapa(etapa: FiltroPeriodoMora): number { return this.empresa.detallePeriodos.filter(p => p.etapa === etapa).length; }

  nombreEstadoPeriodo(periodo: PeriodoMora): string {
    return this.nombresEstado[periodo.congelado ? 'CONGELAMIENTO' : periodo.etapa];
  }

  get corteReciente(): CorteMora | undefined { return this.cortes.find(c => c.filtroCompleto); }
  get responsable(): string {
    const usuario = this.auth.obtenerUsuarioActual();
    return usuario ? `${usuario.srs_nombre} ${usuario.srs_apellido}`.trim() : '';
  }
  get puedeRegistrarCongelamiento(): boolean {
    return this.puedeCongelar && this.empresa.informesCongelables.length > 0;
  }
  get fechaMinimaCongelamiento(): string {
    return this.empresa.informesCongelables.find(i => i.id === this.informeSeleccionado)?.fechaEmision ?? '';
  }
  get fechaCongelamientoValida(): boolean {
    const minima = this.fechaMinimaCongelamiento;
    return Boolean(minima && this.fechaEfectiva >= minima && this.fechaEfectiva <= this.hoy);
  }
  etiquetaMotivo(motivo: string): string {
    const etiquetas: Record<string, string> = {
      CORTE_DIARIO: 'Corte diario', ACTUALIZACION_DE_FUENTES: 'Actualización de fuentes',
      DOCUMENTO_DE_COBRANZA: 'Documento de cobranza', CONGELAMIENTO_JURIDICO: 'Congelamiento jurídico',
      RECONSTRUCCION_UFV_VERIFICADA: 'UFV oficial recuperada'
    };
    return etiquetas[motivo] || motivo;
  }

  ngOnInit(): void {
    this.seleccionarVista(this.vistaInicial);
    this.actualizarEmpresa();
  }

  seleccionarVista(vista: VistaEmpresaMora, filtro?: FiltroPeriodoMora): void {
    this.vista = vista;
    if (filtro) this.filtroPeriodo = filtro;
    else if (vista === 'periodos' || vista === 'notas') this.filtroPeriodo = 'TODOS';
    if (vista === 'historico' && !this.historicoCargado) this.cargarHistorico();
  }

  private actualizarEmpresa(): void {
    this.api.empresa(this.empresa.empresaId).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: empresa => { this.empresa = empresa; },
      error: e => { this.error = this.mensaje(e, 'No se pudo actualizar el detalle de la empresa.'); }
    });
  }

  alternarPeriodo(periodo: string): void {
    if (this.periodosAbiertos.has(periodo)) this.periodosAbiertos.delete(periodo);
    else this.periodosAbiertos.add(periodo);
  }

  elegirRango(rango: RangoHistorico): void {
    this.rango = rango;
    if (rango === 'personalizado') return;
    this.filtro.hasta = rango === '30' ? '' : this.hoy;
    this.filtro.rango = rango === 'todo' ? 'todo' : '';
    this.filtro.desde = rango === 'gestion' ? this.hoy.slice(0, 4) + '-01-01' :
      rango === '7' || rango === '90' ? new Date(Date.parse(this.hoy) - (Number(rango) - 1) * 86400000).toISOString().slice(0, 10) : '';
    this.cargarHistorico();
  }

  cargarHistorico(): void {
    const consulta = ++this.consultaHistorico;
    this.filtroAplicado = { ...this.filtro, rango: this.rango === 'todo' ? 'todo' : '' };
    this.cargandoHistorico = true;
    this.error = '';
    this.detalleHistorico = null;
    this.cargandoCorte = false;
    this.aperturaCorte++;
    this.api.historico(this.empresa.empresaId, this.filtroAplicado).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: cortes => {
        if (consulta !== this.consultaHistorico) return;
        this.cortes = cortes;
        this.graficar(cortes);
        this.paginaHistorico = 1;
        this.historicoCargado = true;
        this.cargandoHistorico = false;
      },
      error: e => {
        if (consulta !== this.consultaHistorico) return;
        this.cortes = [];
        this.graficar([]);
        this.cargandoHistorico = false;
        this.error = this.mensaje(e, 'No se pudo consultar el histórico.');
      }
    });
  }

  private graficar(cortes: CorteMora[]): void {
    const porFecha = new Map<string, CorteMora>();
    for (const c of cortes) if (!porFecha.has(c.fecha)) porFecha.set(c.fecha, c);
    const serie = [...porFecha.values()].reverse().filter(c => c.filtroCompleto)
      .map(c => ({ fecha: c.fecha, total: c.totalFiltrado ?? c.total, dia: Date.parse(c.fecha) / 86400000 }));
    this.marcas = [];
    if (!serie.length) { this.puntos = []; this.trazado = ''; this.ejeImportes = []; return; }
    const valores = serie.map(p => p.total);
    const menor = Math.min(...valores);
    const mayor = Math.max(...valores);
    const minimo = menor === mayor ? 0 : menor;
    const maximo = mayor || 1;
    this.ejeImportes = [maximo, (minimo + maximo) / 2, minimo];
    const primerDia = serie[0].dia;
    const lapso = serie[serie.length - 1].dia - primerDia;
    const x = (dia: number) => lapso ? 98 + (dia - primerDia) * 484 / lapso : 340;
    this.puntos = serie.map(p => ({
      ...p, x: x(p.dia),
      y: maximo === minimo ? 83 : 146 - (p.total - minimo) * 124 / (maximo - minimo)
    }));
    this.trazado = this.puntos.map((p, i) => {
      const continuo = i > 0 && serie[i].dia - serie[i - 1].dia === 1;
      return `${continuo ? 'L' : 'M'} ${p.x} ${p.y}`;
    }).join(' ');
    const congelados = new Map<string, number>();
    for (const c of this.empresa.congelamientos) {
      const { periodo, gestion } = this.filtroAplicado;
      const monto = periodo || gestion ? Object.entries(c.importesPorPeriodo || {})
        .filter(([clave]) => (!periodo || clave === periodo) && (!gestion || clave.startsWith(gestion + '-')))
        .reduce((total, [, importe]) => total + importe, 0) : c.total;
      const dia = Date.parse(c.fecha) / 86400000;
      if (monto > 0 && dia >= primerDia && dia <= primerDia + lapso) congelados.set(c.fecha, monto + (congelados.get(c.fecha) || 0));
    }
    this.marcas = [...congelados].map(([fecha, total]) => ({ fecha, total, x: x(Date.parse(fecha) / 86400000) }));
  }

  verCorte(id: number, completo = false): void {
    const solicitud = ++this.aperturaCorte;
    this.corteCompleto = completo;
    this.error = '';
    this.cargandoCorte = true;
    this.detalleHistorico = null;
    this.api.detalleCorte(this.empresa.empresaId, id).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: corte => {
        if (solicitud !== this.aperturaCorte) return;
        this.detalleHistorico = corte;
        this.cargandoCorte = false;
      },
      error: e => {
        if (solicitud !== this.aperturaCorte) return;
        this.cargandoCorte = false;
        this.error = this.mensaje(e, 'No se pudo consultar el desglose.');
      }
    });
  }

  accion(p: PeriodoMora): DocumentoCobranza | null {
    return p.actuacion?.estado === 'HABILITADA' ? p.actuacion.tipo : null;
  }

  plazo(p: PeriodoMora): string {
    const estado = p.actuacion?.estado;
    const dias = p.actuacion?.dias ?? 0;
    if (estado === 'EN_PLAZO') return `${dias} d restantes`;
    if (estado === 'HABILITADA') return dias < 0 ? `Habilitada hace ${-dias} d` : 'Habilitada hoy';
    if (estado === 'SIN_LIQUIDACION') return 'Requiere liquidación';
    if (estado === 'SIN_SALDO') return 'Saldo cubierto';
    if (estado === 'CONGELADO') return 'Importe congelado';
    return 'Seguimiento';
  }

  etiquetaDocumento(tipo: DocumentoCobranza): string {
    return { aviso: 'Nota de Aviso', cargo: 'Nota de Cobro', informe: 'Informe Coactivo' }[tipo];
  }

  emision: { periodo: string; tipo: DocumentoCobranza } | null = null;
  confirmarEmision(dialogo: HTMLDialogElement): void {
    if (!this.emision || this.procesando) return;
    const { periodo, tipo } = this.emision;
    this.procesando = true;
    this.error = '';
    this.api.emitir(this.empresa.empresaId, periodo, tipo).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: () => {
        this.procesando = false;
        this.aviso = `${this.etiquetaDocumento(tipo)} registrada para ${periodo}.`;
        dialogo.close();
        this.actualizarEmpresa();
      },
      error: e => { this.procesando = false; this.error = this.mensaje(e, 'No se pudo registrar el documento.'); }
    });
  }

  iniciarCongelamiento(dialogo: HTMLDialogElement): void {
    if (!this.puedeRegistrarCongelamiento) return;
    this.informeSeleccionado = this.empresa.informesCongelables.length === 1 ? this.empresa.informesCongelables[0].id : null;
    this.fechaEfectiva = '';
    this.motivo = '';
    this.referencia = '';
    this.respaldo = null;
    this.congelamiento = null;
    this.errorCongelamiento = '';
    dialogo.showModal();
  }

  seleccionarArchivo(evento: Event): void { this.respaldo = (evento.target as HTMLInputElement).files?.[0] ?? null; }

  cambiarInforme(id: number | null): void {
    this.informeSeleccionado = id;
    this.fechaEfectiva = '';
    this.congelamiento = null;
    this.errorCongelamiento = '';
  }

  previsualizarCongelamiento(): void {
    if (!this.puedeRegistrarCongelamiento || !this.informeSeleccionado || !this.fechaCongelamientoValida || this.procesando) return;
    this.procesando = true;
    this.congelamiento = null;
    this.errorCongelamiento = '';
    this.api.previsualizarCongelamiento(this.empresa.empresaId, this.fechaEfectiva, this.informeSeleccionado).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: corte => { this.congelamiento = corte; this.procesando = false; },
      error: e => { this.procesando = false; this.errorCongelamiento = this.mensaje(e, 'No se pudo verificar la liquidación.'); }
    });
  }

  registrarCongelamiento(dialogo: HTMLDialogElement): void {
    if (!this.puedeRegistrarCongelamiento || !this.congelamiento || this.procesando || !this.motivo.trim()) return;
    const datos = new FormData();
    datos.set('fecha', this.congelamiento.fecha);
    datos.set('corteId', String(this.congelamiento.corteId));
    datos.set('informeId', String(this.congelamiento.informeId));
    datos.set('alcance', this.congelamiento.alcance);
    datos.set('motivo', this.motivo);
    if (this.referencia.trim()) datos.set('referencia', this.referencia.trim());
    if (this.respaldo) datos.set('respaldo', this.respaldo);
    this.procesando = true;
    this.errorCongelamiento = '';
    this.api.congelar(this.empresa.empresaId, datos).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: () => {
        this.procesando = false;
        dialogo.close();
        this.aviso = 'Congelamiento jurídico registrado.';
        this.actualizarEmpresa();
        if (this.vista === 'historico') this.cargarHistorico();
      },
      error: e => {
        this.procesando = false;
        this.errorCongelamiento = this.mensaje(e, 'No se pudo registrar el congelamiento.');
        if (e.status === 409) this.congelamiento = null;
      }
    });
  }

  descargar(c: CongelamientoMora): void {
    this.api.respaldo(this.empresa.empresaId, c.id).pipe(takeUntilDestroyed(this.destruir)).subscribe({
      next: archivo => {
        const url = URL.createObjectURL(archivo);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = c.nombreArchivo || 'respaldo-congelamiento.pdf';
        enlace.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
      error: e => { this.error = this.mensaje(e, 'No se pudo descargar el respaldo.'); }
    });
  }

  imprimir(): void {
    if (this.imprimiendo) return;
    this.imprimiendo = true;
    const id = this.empresa.empresaId;
    const cuerpo = { vista: this.vista, seleccion: this.filtroPeriodo,
      corteId: this.vista === 'historico' ? this.detalleHistorico?.id : undefined,
      filtro: this.vista === 'historico' && !this.corteCompleto ? this.filtroAplicado : undefined };
    this.documentos.cotizaciones('reportes/detalle-mora/' + id + '/documentos/detalle', cuerpo)
      .pipe(takeUntilDestroyed(this.destruir)).subscribe({
        next: respuesta => {
          this.imprimiendo = false;
          try {
            const archivo = this.documentos.archivo(respuesta, 'Detalle-Mora.pdf');
            this.documentos.imprimir(archivo.blob, () => this.documentos.descargar(archivo.blob, archivo.nombre));
          } catch {
            this.error = 'El registro documental no devolvió un PDF oficial.';
          }
        },
        error: () => { this.imprimiendo = false; this.error = 'No se pudo emitir el detalle de mora.'; }
      });
  }

  private mensaje(error: { error?: { error?: { message?: string }; message?: string } }, respaldo: string): string {
    return error.error?.error?.message || error.error?.message || respaldo;
  }
}
