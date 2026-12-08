import { Component, DestroyRef, ElementRef, EventEmitter, Injector, Input, OnChanges, OnInit, Output, SimpleChanges, ViewChild, afterNextRender, inject } from '@angular/core';
import { HttpErrorResponse, HttpEvent, HttpEventType } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subscription, finalize, of, switchMap } from 'rxjs';
import { EmpresaPortal } from '../../../core/models/empresa-portal.model';
import {
  BorradorPlanilla, EventoPlanilla, FichaPlanilla, FilaPlanilla, ObservacionPlanilla,
  RegistroSubsanable, Resultados, ValidacionPlanillasService, ValoresPlanilla, VistaResultadosPlanilla,
} from './validacion-planillas.service';

@Component({
  standalone: false,
  selector: 'app-validacion-planillas',
  templateUrl: './validacion-planillas.component.html',
  styleUrls: ['./validacion-planillas.component.scss'],
})
export class ValidacionPlanillasComponent implements OnInit, OnChanges {
  @Input({ required: true }) empresa!: EmpresaPortal;
  @Input() idInicial: string | null = null;
  @Input() periodoInicial: string | null = null;
  @Input() soloListado = false;
  @Output() abrir = new EventEmitter<string>();
  @Output() continuarDeclaracion = new EventEmitter<string>();
  @ViewChild('panelCorreccion') private panelCorreccion?: ElementRef<HTMLElement>;
  private readonly servicio = inject(ValidacionPlanillasService);
  private readonly destruccion = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private consulta?: Subscription;
  readonly estados: Record<string, string> = {
    BORRADOR: 'Borrador', EN_VALIDACION: 'En validación', OBSERVADA: 'Observada',
    EN_SUBSANACION: 'En subsanación', PENDIENTE_REGULARIZACION: 'Pendiente de regularización', VALIDADA: 'Validada',
  };
  readonly eventos: Record<string, string> = {
    CARGA_INICIAL: 'Carga y validación inicial', DESCARGA_SUBSANACION: 'Descarga de Excel de subsanación',
    CORRECCION_INDIVIDUAL: 'Corrección individual', SUBSANACION_EXCEL: 'Subsanación por Excel',
    RETIRO_REGISTRO: 'Retiro de registro', REVALIDACION: 'Validación integral',
  };
  readonly filtros = [
    ['incorrectas', 'Registros incorrectos'], ['OMITIDA', 'Omisiones'], ['DUPLICADO', 'Duplicados'],
    ['SIN_AFILIACION_VALIDA', 'Sin afiliación válida'], ['SALARIO_INVALIDO', 'Datos salariales y sumas'],
    ['TOTALES_PLANILLA_INCONSISTENTES', 'Totales SIGEP inconsistentes'],
    ['PERIODO_INCOMPATIBLE', 'Período incompatible'],
    ['POSIBLE_ERROR_ESCRITURA', 'Posible error ortográfico'], ['IDENTIDAD_INCOMPATIBLE', 'Identidad incompatible'],
    ['DOCUMENTO', 'Documento inválido'], ['PADRON_NO_VERIFICABLE', 'Padrón por regularizar'],
  ];
  readonly periodoMaximo = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'America/La_Paz', year: 'numeric', month: '2-digit',
  }).format(new Date());
  periodo = this.periodoMaximo;
  archivo: File | null = null;
  enviando = '';
  avanceCarga: number | null = null;
  mensaje = '';
  error = '';
  ficha: FichaPlanilla | null = null;
  listado?: Resultados<BorradorPlanilla>;
  observaciones: ObservacionPlanilla[] = [];
  validadas: FilaPlanilla[] = [];
  historial: EventoPlanilla[] = [];
  total = 0;
  pagina = 1;
  vista: VistaResultadosPlanilla = 'observaciones';
  filtro = '';
  buscar = '';
  orden = 'asc';
  consultando = false;
  campos: Record<string, string> = {};
  edicion: RegistroSubsanable | null = null;
  valores: ValoresPlanilla = {};
  confirmarRetiro = false;

  get disponible(): boolean {
    if (this.empresa.contextoEmpresa !== undefined) {
      return this.empresa.contextoEmpresa === 'PUBLICO';
    }
    return String(this.empresa.tipoEmpleador || '').trim().toUpperCase() === 'PUBLICO';
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['periodoInicial'] && !changes['periodoInicial'].firstChange && this.periodoInicial) {
      this.periodo = this.periodoInicial;
    }
    if (changes['idInicial'] && !changes['idInicial'].firstChange && this.disponible) {
      if (this.idInicial) this.seleccionar(this.idInicial);
      else { this.ficha = null; this.cargarListado(); }
    }
  }

  ngOnInit(): void {
    if (this.periodoInicial) this.periodo = this.periodoInicial;
    if (!this.disponible) return;
    if (this.idInicial) this.seleccionar(this.idInicial);
    else this.cargarListado();
    if (!this.soloListado) this.servicio.campos().pipe(takeUntilDestroyed(this.destruccion))
      .subscribe({ next: campos => this.campos = campos, error: err => this.informarError(err) });
  }

  cargarListado(pagina = 1): void {
    this.servicio.listado(pagina).pipe(takeUntilDestroyed(this.destruccion)).subscribe({
      next: listado => this.listado = listado, error: err => this.informarError(err),
    });
  }

  seleccionar(id: string): void {
    if (this.soloListado) {
      this.abrir.emit(id);
      return;
    }
    const peticion = this.servicio.ficha(id).pipe(switchMap(ficha =>
      ficha.estado === 'VALIDADA' ? this.servicio.revalidar(id, ficha.version) : of(ficha)));
    this.iniciar('Recuperando borrador', peticion, ficha => {
      this.vista = 'observaciones';
      this.filtro = '';
      this.buscar = '';
      this.actualizarFicha(ficha);
    });
  }

  volver(): void {
    this.consulta?.unsubscribe();
    this.ficha = null;
    this.edicion = null;
    this.mensaje = '';
    this.error = '';
    this.cargarListado();
  }

  elegirArchivo(evento: Event, subsanacion = false): void {
    const input = evento.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    this.error = '';
    if (!subsanacion) this.archivo = null;
    if (!/\.xlsx$/i.test(archivo.name) || archivo.size > 5 * 1024 * 1024) {
      this.error = 'Seleccione un archivo XLSX de hasta 5 MB.';
    } else if (subsanacion && this.ficha) {
      this.cargar(this.servicio.subsanar(this.ficha.id, this.ficha.version, archivo), 'En subsanación');
    } else if (!subsanacion) {
      this.archivo = archivo;
    }
    input.value = '';
  }

  subir(): void {
    if (this.archivo && this.periodo) this.cargar(this.servicio.crear(this.periodo, this.archivo), 'En validación');
  }

  private cargar(peticion: Observable<HttpEvent<{ data: FichaPlanilla }>>, etiqueta: string): void {
    if (this.enviando) return;
    this.avanceCarga = 0;
    this.iniciar(etiqueta, peticion, evento => {
      if (evento.type === HttpEventType.UploadProgress && evento.total) {
        this.avanceCarga = Math.floor(100 * evento.loaded / evento.total);
      }
      if (evento.type === HttpEventType.Response && evento.body) {
        if (!this.ficha) this.cambiarVista('observaciones');
        this.archivo = null;
        this.actualizarFicha(evento.body.data);
        this.mensaje = 'Borrador guardado y verificado contra Afiliaciones.';
      }
    });
  }

  private actualizarFicha(ficha: FichaPlanilla): void {
    this.ficha = ficha;
    this.edicion = null;
    this.confirmarRetiro = false;
    this.consultar(1);
  }

  cambiarVista(vista: VistaResultadosPlanilla, filtro = ''): void {
    this.vista = vista;
    this.filtro = filtro;
    this.edicion = null;
    this.confirmarRetiro = false;
    this.consultar(1);
  }

  consultar(pagina = 1): void {
    if (!this.ficha) return;
    this.consulta?.unsubscribe();
    this.consultando = true;
    this.pagina = pagina;
    const params = { vista: this.vista, filtro: this.filtro, buscar: this.buscar, orden: this.orden, pagina };
    const id = this.ficha.id;
    if (this.vista === 'observaciones') {
      this.consulta = this.pedirResultados(this.servicio.resultados<ObservacionPlanilla>(id, params), items => this.observaciones = items);
    } else if (this.vista === 'validadas') {
      this.consulta = this.pedirResultados(this.servicio.resultados<FilaPlanilla>(id, params), items => this.validadas = items);
    } else {
      this.consulta = this.pedirResultados(this.servicio.resultados<EventoPlanilla>(id, params), items => this.historial = items);
    }
  }

  private pedirResultados<T>(peticion: Observable<Resultados<T>>, cargar: (items: T[]) => void): Subscription {
    return peticion.pipe(takeUntilDestroyed(this.destruccion), finalize(() => this.consultando = false)).subscribe({
      next: resultado => { this.total = resultado.total; cargar(resultado.items); },
      error: err => { cargar([]); this.total = 0; this.informarError(err); },
    });
  }

  editar(registroId: string): void {
    if (!this.ficha) return;
    this.iniciar('Recuperando registro', this.servicio.registro(this.ficha.id, registroId), registro => {
      this.edicion = registro;
      this.valores = {};
      for (const campo of registro.campos) this.valores[campo] = registro.datos[campo] ?? null;
      this.confirmarRetiro = false;
      afterNextRender(() => this.panelCorreccion?.nativeElement.focus(), { injector: this.injector });
    });
  }

  guardar(retirar = false): void {
    if (!this.ficha || !this.edicion) return;
    const { id, version } = this.ficha;
    this.iniciar('En subsanación', this.servicio.corregir(id, this.edicion.id, version, retirar ? {} : this.valores, retirar), ficha => {
      this.actualizarFicha(ficha);
      this.mensaje = retirar ? 'Fila retirada y padrón verificado nuevamente.' : 'Corrección guardada y padrón verificado nuevamente.';
    });
  }

  validar(): void {
    if (!this.ficha) return;
    this.iniciar('En validación', this.servicio.revalidar(this.ficha.id, this.ficha.version), ficha => {
      this.actualizarFicha(ficha);
      this.mensaje = 'Comprobación integral de Afiliaciones completada.';
    });
  }

  descargar(subsanacion = false): void {
    const id = subsanacion ? this.ficha?.id : undefined;
    this.iniciar('Generando Excel', this.servicio.excel(id, subsanacion ? undefined : this.periodo), archivo => {
      const url = URL.createObjectURL(archivo);
      const a = document.createElement('a');
      a.href = url;
      a.download = subsanacion ? 'subsanacion-planilla.xlsx' : `plantilla-planilla-salarial-sigep-${this.periodo}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      if (this.vista === 'historial') this.consultar();
    });
  }

  descargarSigepConvalidada(): void {
    if (!this.ficha) return;
    const { id, periodo } = this.ficha;
    this.iniciar('Generando planilla SIGEP', this.servicio.exportarSigep(id), archivo => {
      const url = URL.createObjectURL(archivo);
      const a = document.createElement('a');
      a.href = url;
      a.download = `planilla-convalidada-sigep-${periodo}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
  }

  private iniciar<T>(proceso: string, peticion: Observable<T>, siguiente: (valor: T) => void): void {
    if (this.enviando) return;
    this.enviando = proceso;
    this.error = '';
    this.mensaje = '';
    peticion.pipe(takeUntilDestroyed(this.destruccion), finalize(() => {
      this.enviando = '';
      this.avanceCarga = null;
    })).subscribe({ next: siguiente, error: err => this.informarError(err) });
  }

  private informarError(err: HttpErrorResponse): void {
    this.error = err.error?.error?.message || 'No se pudo completar la solicitud. Vuelva a intentar.';
    if (err.error instanceof Blob) {
      void err.error.text().then(texto => {
        try { this.error = JSON.parse(texto).error?.message || this.error; } catch { /* Respuesta sin mensaje estructurado. */ }
      });
    }
  }
}
