import { catchError, of, Subject, switchMap, takeUntil, timer } from 'rxjs';
import { generarMatricula } from '../../../core/utils/matricula.util';
import { sanearNombrePersona } from '../../../core/utils/nombres-persona.util';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { AlertController, IonContent, ToastController } from '@ionic/angular';
import { ActivatedRoute } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { normalizarRegional } from '../regional-afiliacion';
import { PadronService, PersonaEnPlanilla, RegistroGrupoFamiliar } from '../../../core/services/padron.service';
import {
  Afiliacion, CategoriaPadron, Empresa, Paciente, PacienteBeneficiario, Parentesco, ValidacionIdentidad,
} from '../../../core/models/persona.model';
import {
  CONDICION_CON_DETALLE, CONDICIONES, ETIQUETA_AFILIACION, ETIQUETA_CONDICION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO,
  ETIQUETA_RELACION, EXPEDICIONES, PARENTESCOS, TIPOS_DOCUMENTO, TONO_AFILIACION,
  TONO_IDENTIDAD, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';
import { GRUPOS_SANGUINEOS } from '../../../core/utils/sangre.util';

type Vista = 'listado' | 'detalle' | 'formulario';

interface BeneficiarioEnFormulario {
  modo: 'nuevo' | 'existente';
  persona: Record<string, string>;
  parentesco: Parentesco | '';
  discapacidad: boolean;
  numeroCertificadoDiscapacidad: string;
  resolucionProcedencia: string;
  fechaInicio: string;
  consulta: string;
  resultados: Paciente[];
  existente: Paciente | null;
}

const CAMPOS_REGISTRO: Record<string, string> = {
  tipoDocumento: 'Seleccione el tipo de documento.',
  numeroDocumento: 'Ingrese el número de documento.',
  lugarExpedicion: 'Seleccione el lugar de expedición.',
  telefonoMovil: 'Ingrese el teléfono móvil.',
  estadoCivil: 'Seleccione el estado civil.',
  nacionalidad: 'Ingrese la nacionalidad.',
};
const CAMPOS_NOMBRE = ['nombres', 'primerApellido', 'segundoApellido'];
const NOMBRE_VALIDO = /^[A-Za-zÑñ]+(?: +[A-Za-zÑñ]+)*$/;

/**
 * Padrón de personas. Sustituye a la antigua pantalla de "asegurados", que
 * mezclaba identidad, afiliación y estado en un solo formulario.
 *
 * La identidad (esta pantalla) se edita aparte de la afiliación, porque la
 * normativa las trata como dimensiones distintas y la afiliación además lleva
 * historial: no se sobrescribe, se cierra y se abre otra.
 */
@Component({
  standalone: false,
  selector: 'app-personas',
  templateUrl: './personas.page.html',
  styleUrls: ['./personas.page.scss']
})
export class PersonasPage implements OnInit, OnDestroy {
  readonly tiposDocumento = TIPOS_DOCUMENTO;
  readonly expediciones = EXPEDICIONES;
  readonly condiciones = CONDICIONES;
  readonly parentescos = PARENTESCOS;
  readonly modalidadesContrato = [
    { valor: 'INDEFINIDO', etiqueta: 'Indefinido' },
    { valor: 'LABORAL_EVENTUAL', etiqueta: 'Laboral eventual' },
    { valor: 'PLAZO_FIJO', etiqueta: 'Plazo fijo' },
    { valor: 'OBRA_DETERMINADA', etiqueta: 'Obra o servicio determinado' },
    { valor: 'CONSULTOR_LINEA', etiqueta: 'Consultor en línea' },
    { valor: 'CONSULTOR_PRODUCTO', etiqueta: 'Consultor por producto' },
    { valor: 'SERVICIOS_PROFESIONALES', etiqueta: 'Servicios profesionales' },
    { valor: 'INTERINATO', etiqueta: 'Interinato' },
    { valor: 'PASANTIA', etiqueta: 'Pasantía' },
    { valor: 'OTRO', etiqueta: 'Otro' },
  ];
  readonly etiquetasParentesco = ETIQUETA_PARENTESCO;
  beneficiariosEnFormulario: BeneficiarioEnFormulario[] = [];
  rolSeccion: '' | 'TITULAR' | 'BENEFICIARIO' = '';

  get tituloPadron(): string {
    if (this.rolSeccion === 'TITULAR') return 'Titulares';
    if (this.rolSeccion === 'BENEFICIARIO') return 'Beneficiarios';
    return 'Padrón de personas';
  }

  get regionalEnteGestor(): string {
    return normalizarRegional(this.formAfiliacion['regional']) ?? this.regionalDeSesion ?? '';
  }

  get nombreCompletoEnteGestor(): string {
    const regional = this.regionalEnteGestor.trim();
    if (!regional || /Caja de salud de Caminos/i.test(regional)) return regional;
    const nombre = regional.toUpperCase() === regional
      ? regional.toLocaleLowerCase('es').replace(/(^|\s)\p{L}/gu, letra => letra.toLocaleUpperCase('es'))
      : regional;
    const etiqueta = /^Regional\b/i.test(nombre) ? nombre : 'Regional ' + nombre;
    return etiqueta + ' - Caja de salud de Caminos y R.A';
  }

  private get regionalDeSesion(): string | null {
    const sede = this.auth.obtenerEstablecimientoOperacion();
    const regional = sede?.stb_nombre?.match(/^Regional ([^\/–-]+)(?:[\/–-]|$)/i)?.[1];
    return normalizarRegional(regional || sede?.stb_departamento);
  }

  get condicionPideResolucion(): boolean {
    return this.formAfiliacion['condicion'] === 'VOLUNTARIO';
  }

  readonly etiquetaCondicion = ETIQUETA_CONDICION;

  /**
   * OTROS es la única condición que pide explicar de qué se trata; el servidor
   * exige el detalle en esa y lo descarta en las demás.
   */
  get condicionPideDetalle(): boolean {
    return this.formAfiliacion['condicion'] === CONDICION_CON_DETALLE;
  }

  /** Al dejar OTROS, el detalle describía algo que ya no es: se borra. */
  alCambiarCondicion(): void {
    if (!this.condicionPideDetalle) this.formAfiliacion['condicionDetalle'] = '';
    if (!this.condicionPideResolucion) this.formAfiliacion['nroResolucionAsuss'] = '';
    if (!this.condicionEsTrabajador) this.formAfiliacion['modalidadContrato'] = '';
    // Empresa y número patronal son opcionales en otras condiciones; nunca
    // se descartan los datos que el usuario ya escribió.
  }

  get condicionEsTrabajador(): boolean { return this.formAfiliacion['condicion'] === 'TRABAJADOR'; }
  get condicionEsRentista(): boolean { return this.formAfiliacion['condicion'] === 'RENTISTA'; }
  modalidadContratoEtiqueta(valor?: string | null): string {
    return this.modalidadesContrato.find(opcion => opcion.valor === valor)?.etiqueta ?? valor ?? 'Sin dato';
  }
  get condicionEsDerechohabiente(): boolean { return this.formAfiliacion['condicion'] === 'DERECHOHABIENTE'; }

  alCambiarEmpleador(valor: string | number | null): void {
    const empleador = this.empresas.find(e => e.mpr_id === Number(valor));
    this.formAfiliacion['numeroPatronal'] = empleador?.mpr_numero_patronal ?? '';
  }

  vista: Vista = 'listado';
  cargando = false;
  termino = '';
  filtroRol: '' | CategoriaPadron = '';
  soloObservaciones = false;
  resultados: Paciente[] = [];
  total = 0;
  readonly personasPorPagina = 10;
  paginaActual = 1;
  private consultaListado = 0;
  private terminoConsultado = '';
  @ViewChild(IonContent) private contenido?: IonContent;

  seleccionado: Paciente | null = null;
  afiliaciones: Afiliacion[] = [];
  beneficiarios: PacienteBeneficiario[] = [];
  validaciones: ValidacionIdentidad[] = [];
  private _empresas: Empresa[] = [];
  opcionesEmpleadores: { valor: string; etiqueta: string; detalle: string }[] = [];
  get empresas(): Empresa[] { return this._empresas; }
  set empresas(lista: Empresa[]) {
    this._empresas = lista;
    this.opcionesEmpleadores = lista.map(e => ({
      valor: String(e.mpr_id),
      etiqueta: e.mpr_razon_social,
      detalle: [e.mpr_numero_patronal && `Patronal ${e.mpr_numero_patronal}`, e.mpr_nit && `NIT: ${e.mpr_nit}`]
        .filter(Boolean).join(' · '),
    }));
    if (this.planillaSeleccionada) this.incluirEmpleadorDePlanilla(this.planillaSeleccionada.empresa);
  }

  private incluirEmpleadorDePlanilla(empresa: PersonaEnPlanilla['empresa']): void {
    const valor = String(empresa.id);
    if (this.opcionesEmpleadores.some(opcion => opcion.valor === valor)) return;
    this.opcionesEmpleadores = [...this.opcionesEmpleadores, {
      valor, etiqueta: empresa.razonSocial, detalle: empresa.numeroPatronal ?? '',
    }];
  }


  /**
   * Los ocho grupos ABO/Rh, de `core/utils/sangre.util.ts`: la misma lista que
   * usa banco de sangre. El servidor valida contra su propio espejo, así que
   * agregar uno acá sin agregarlo allá no alcanza.
   */
  readonly gruposSanguineos = GRUPOS_SANGUINEOS;

  formPersona: Record<string, string> = this.formularioVacio();
  formAfiliacion: Record<string, string> = {};
  guardando = false;
  errorFormulario = '';
  intentoRegistro = false;

  /** El formulario es el mismo para el alta y la edición; sólo cambia a dónde escribe. */
  editandoId: number | null = null;

  constructor(
    private padron: PadronService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private elemento: ElementRef<HTMLElement>,
    private auth: AuthService,
    private route: ActivatedRoute
  ) {}

  matriculaPropuesta: string | null = null;
  consultandoMatricula = false;
  avisoMatricula = '';
  private readonly cambioMatricula = new Subject<string | null>();
  private readonly cambioPlanilla = new Subject<{ numeroDocumento: string; complemento: string; tipoDocumento: string } | null>();
  private readonly cambioDocumento = new Subject<{ numeroDocumento: string; complemento: string; tipoDocumento: string } | null>();
  coincidenciasPlanilla: PersonaEnPlanilla[] = [];
  planillaSeleccionada: PersonaEnPlanilla | null = null;
  consultandoPlanilla = false;
  consultandoDocumento = false;
  documentoRegistrado: Paciente | null = null;
  documentoRequiereComplemento = false;
  errorPlanilla = '';
  private camposDesdePlanilla: { destino: Record<string, string>; campo: string; valor: string; anterior: string }[] = [];
  private readonly finPagina = new Subject<void>();

  get mensajeDocumentoRegistrado(): string {
    if (this.documentoRequiereComplemento) return 'Ya hay carnets registrados con este número. Ingrese el complemento para identificar el carnet.';
    if (this.documentoRegistrado) {
      return `Este carnet ya está registrado en el padrón${this.documentoRegistrado.nombreCompleto ? ` a nombre de ${this.documentoRegistrado.nombreCompleto}` : ''}.`;
    }
    return '';
  }

  alCambiarTipoDocumento(): void {
    if (this.formPersona['tipoDocumento'] === 'CIE') this.formPersona['nacionalidad'] = 'EXTRANJERA';
    this.alCambiarDocumento();
  }

  alCambiarDocumento(): void {
    this.consultarPlanilla();
    this.consultarDocumentoRegistrado();
  }

  private consultarDocumentoRegistrado(): void {
    const numeroDocumento = this.formPersona['numeroDocumento']?.trim().toUpperCase() || '';
    const complemento = this.formPersona['complemento']?.trim().toUpperCase() || '';
    const tipoDocumento = this.formPersona['tipoDocumento'] || 'CI';
    const formatoValido = tipoDocumento === 'CI' ? /^\d{1,10}$/.test(numeroDocumento) : /^[A-Z0-9-]{1,40}$/.test(numeroDocumento);
    if (!formatoValido || !/^[A-Z0-9]{0,16}$/.test(complemento)) {
      this.consultandoDocumento = false;
      this.documentoRegistrado = null;
      this.documentoRequiereComplemento = false;
      this.cambioDocumento.next(null);
      return;
    }
    this.consultandoDocumento = true;
    this.documentoRegistrado = null;
    this.documentoRequiereComplemento = false;
    this.cambioDocumento.next({ numeroDocumento, complemento, tipoDocumento });
  }

  ngOnDestroy(): void {
    this.finPagina.next();
    this.finPagina.complete();
  }

  consultarMatriculaPrevia(): void {
    const datos = this.formPersona;
    const base = !this.editandoId && datos['sexo'] && !this.nombreInvalido(datos)
      ? generarMatricula(datos) : null;
    this.matriculaPropuesta = null;
    this.consultandoMatricula = !!base;
    this.avisoMatricula = '';
    this.cambioMatricula.next(base);
  }

  ngOnInit(): void {
    this.cambioMatricula.pipe(
      switchMap(base => base ? timer(280).pipe(
        switchMap(() => this.padron.preverMatricula(base)),
        catchError(err => of(err?.error?.error?.message ? { aviso: err.error.error.message as string }
          : { aviso: 'No se pudo consultar la matrícula. Se calculará al registrar.' }))
      ) : of(null)),
      takeUntil(this.finPagina)
    ).subscribe(resultado => {
      this.consultandoMatricula = false;
      this.matriculaPropuesta = typeof resultado === 'string' ? resultado : null;
      this.avisoMatricula = typeof resultado === 'object' && resultado !== null ? resultado.aviso : '';
    });

    this.cambioPlanilla.pipe(
      switchMap(ci => ci ? timer(320).pipe(
        switchMap(() => this.padron.buscarEnPlanillas(ci.numeroDocumento, ci.complemento, ci.tipoDocumento)),
        catchError(() => of(null)),
      ) : of([])),
      takeUntil(this.finPagina),
    ).subscribe(filas => {
      this.consultandoPlanilla = false;
      this.errorPlanilla = filas === null ? 'No se pudo consultar la planilla. Puedes continuar el registro manualmente.' : '';
      this.coincidenciasPlanilla = (filas ?? []).filter(fila =>
        this.editandoId === null || fila.personaId === this.editandoId);
      if (this.coincidenciasPlanilla.length === 1) this.aplicarPlanilla(this.coincidenciasPlanilla[0]);
    });

    this.cambioDocumento.pipe(
      switchMap(documento => documento ? timer(350).pipe(
        switchMap(() => this.padron.verificarDerechos(documento.numeroDocumento, documento.tipoDocumento, documento.complemento || undefined)),
        catchError(() => of(null)),
      ) : of(null)),
      takeUntil(this.finPagina),
    ).subscribe(resultado => {
      this.consultandoDocumento = false;
      this.documentoRegistrado = null;
      this.documentoRequiereComplemento = false;
      if (!resultado) return;
      const actual = this.editandoId;
      if (resultado.requiereComplemento) {
        this.documentoRequiereComplemento = (resultado.coincidencias ?? []).some(persona => persona.id !== actual);
      } else if (resultado.encontrado && resultado.paciente?.id !== actual) {
        this.documentoRegistrado = resultado.paciente;
      }
    });

    this.rolSeccion = this.route.snapshot.data['rol'] ?? '';
    this.filtroRol = this.rolSeccion;
    this.padron.listarEmpresas().subscribe(lista => (this.empresas = lista));
    this.buscar();
    const id = Number(this.route.snapshot.queryParamMap.get('personaId'));
    if (Number.isInteger(id) && id > 0) {
      this.padron.obtenerPaciente(id).subscribe({
        next: persona => this.abrir(persona),
        error: () => this.avisar('No se pudo abrir la ficha del padrón')
      });
    }
  }

  // ── Listado ───────────────────────────────────────────────────────

  buscar(pagina = 1): void {
    const termino = this.termino.trim();
    if (termino !== this.terminoConsultado) pagina = 1;
    this.terminoConsultado = termino;
    const consulta = ++this.consultaListado;
    this.cargando = true;
    this.padron.buscarPacientes({
      q: termino || undefined,
      rol: this.rolSeccion || undefined,
      categoriaPadron: this.rolSeccion ? undefined : this.filtroRol || 'TODAS',
      conObservaciones: this.soloObservaciones || undefined,
      page: pagina,
      limit: this.personasPorPagina
    }).subscribe({
      next: respuesta => {
        if (consulta !== this.consultaListado) return;
        const ultimaPagina = Math.max(1, Math.ceil(respuesta.total / this.personasPorPagina));
        if (pagina > ultimaPagina) { this.buscar(ultimaPagina); return; }
        this.resultados = respuesta.items;
        this.total = respuesta.total;
        this.paginaActual = pagina;
        this.cargando = false;
      },
      error: () => {
        if (consulta !== this.consultaListado) return;
        this.cargando = false;
        this.avisar('No se pudo consultar el padrón');
      }
    });
  }

  cambiarPagina(pagina: number): void {
    if (pagina === this.paginaActual || this.cargando) return;
    this.buscar(pagina);
    void this.contenido?.scrollToTop(200);
  }

  aplicarRol(rol: '' | CategoriaPadron): void {
    this.filtroRol = rol;
    this.buscar();
  }

  alternarObservaciones(): void {
    this.soloObservaciones = !this.soloObservaciones;
    this.buscar();
  }

  abrir(persona: Paciente): void {
    this.seleccionado = persona;
    this.afiliaciones = [];
    this.beneficiarios = [];
    this.validaciones = [];
    this.vista = 'detalle';
    this.cargarDetalle(persona.id);
  }

  private cargarDetalle(personaId: number): void {
    this.padron.historialAfiliaciones(personaId).subscribe(l => {
      if (this.seleccionado?.id === personaId) this.afiliaciones = l;
    });
    this.padron.beneficiariosDe(personaId, true).subscribe(l => (this.beneficiarios = l));
    this.padron.historialValidaciones(personaId).subscribe(l => (this.validaciones = l));
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.buscar(this.paginaActual);
  }

  // ── Alta ──────────────────────────────────────────────────────────

  nueva(): void {
    this.resetearPlanilla();
    this.cambioMatricula.next(null);
    this.cambioDocumento.next(null);
    this.consultandoDocumento = false;
    this.documentoRegistrado = null;
    this.documentoRequiereComplemento = false;
    this.editandoId = null;
    this.seleccionado = null;
    this.afiliaciones = [];
    this.errorFormulario = '';
    this.intentoRegistro = false;
    this.beneficiariosEnFormulario = [];
    this.formPersona = this.formularioVacio();
    this.formAfiliacion = this.afiliacionVacia();
    this.vista = 'formulario';
  }

  /**
   * Edita la identidad de la persona abierta. La afiliación NO se toca acá: se
   * cambia con sus propias acciones porque lleva historial (se cierra una y se
   * abre otra), no se sobrescribe.
   */
  editar(agregarVinculo = false, fila?: PersonaEnPlanilla): void {
    if (!this.seleccionado) return;
    this.errorFormulario = '';
    this.intentoRegistro = false;
    const persona = this.seleccionado;
    this.padron.historialAfiliaciones(persona.id).subscribe({
      next: historial => {
        if (this.seleccionado?.id !== persona.id || this.vista !== 'detalle') return;
        this.afiliaciones = historial;
        this.editandoId = persona.id;
        this.formPersona = this.formularioDesde(persona);
        if (this.formPersona['tipoDocumento'] === 'CIE') this.formPersona['nacionalidad'] = 'EXTRANJERA';
        this.formAfiliacion = this.afiliacionVigente
          ? this.afiliacionDesde(this.afiliacionVigente)
          : this.afiliacionVacia();
        this.beneficiariosEnFormulario = [];
        this.vista = 'formulario';
        this.consultarDocumentoRegistrado();
        if (!this.afiliacionBloqueada) {
          if (fila && fila.personaId === persona.id) this.aplicarPlanilla(fila);
          else this.consultarPlanilla();
        }
        if (agregarVinculo && this.permiteBeneficiarios) this.agregarBeneficiario();
      },
      error: () => this.avisar('No se pudo cargar la afiliación para editar')
    });
  }

  /** La afiliación abierta de la persona en pantalla, si tiene alguna. */
  get afiliacionVigente(): Afiliacion | null {
    return this.afiliaciones.find(a => a.vigente) ?? null;
  }

  /**
   * Con afiliación vigente, el empleador, la condición y la fecha de inicio se
   * muestran pero no se editan: definen el período y cambiarlos in situ borraría
   * el historial. Para eso están "Cambiar empleador" y "Desafiliar".
   */
  get afiliacionBloqueada(): boolean {
    return !!this.editandoId && !!this.afiliacionVigente;
  }

  get tituloFormulario(): string {
    return this.editandoId ? 'Editar persona' : 'Nueva persona';
  }

  get subtituloFormulario(): string {
    if (!this.editandoId) return 'Primero la identidad; la afiliación es opcional y puede registrarse después.';
    return this.afiliacionVigente
      ? 'Identidad y datos de la afiliación vigente.'
      : 'Esta persona todavía no está afiliada: puede afiliarla acá mismo.';
  }

  /** Volver del formulario: al detalle si se estaba editando, al padrón si era un alta. */
  cancelarFormulario(): void {
    this.resetearPlanilla();
    this.cambioMatricula.next(null);
    this.cambioDocumento.next(null);
    this.consultandoDocumento = false;
    this.documentoRegistrado = null;
    this.documentoRequiereComplemento = false;
    this.vista = this.editandoId && this.seleccionado ? 'detalle' : 'listado';
    this.editandoId = null;
  }

  consultarPlanilla(): void {
    this.resetearPlanilla();
    const rol = this.auth.obtenerRolActual()?.rls_codigo;
    if (this.vista !== 'formulario' || this.afiliacionBloqueada || this.requiereSucursalOperacion ||
        (rol !== 'admin' && rol !== 'recepcionista')) return;
    const numeroDocumento = this.formPersona['numeroDocumento']?.trim() || '';
    const complemento = this.formPersona['complemento']?.trim().toUpperCase() || '';
    const tipoDocumento = this.formPersona['tipoDocumento'];
    if (!(tipoDocumento === 'CI' ? /^\d{1,10}$/ : /^[A-Z0-9-]{1,40}$/i).test(numeroDocumento) || !/^[A-Z0-9]{0,16}$/.test(complemento)) return;
    this.consultandoPlanilla = true;
    this.cambioPlanilla.next({ numeroDocumento, complemento, tipoDocumento });
  }

  aplicarPlanilla(fila: PersonaEnPlanilla): void {
    this.limpiarCamposDesdePlanilla();
    this.planillaSeleccionada = fila;

    if (fila.campos && fila.campos.length >= 17) {
      const [, , , expedicion, nombres, primerApellido, segundoApellido, fecha, sexo, civil,
        nacionalidad, telefono, telefonoMovil, zona, direccion, sangre, correoContacto] = fila.campos;
      const estados: Record<string,string> = { S:'SOLTERO', C:'CASADO', D:'DIVORCIADO', V:'VIUDO' };
      const partes = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(fecha);
      const fechaNacimiento = partes ? [partes[3], partes[2].padStart(2,'0'), partes[1].padStart(2,'0')].join('-') : fecha;
      const sexos: Record<string,string> = { MASCULINO: 'M', FEMENINO: 'F' };
      const datos = { nombres, primerApellido, segundoApellido, fechaNacimiento, sexo: sexos[sexo.toUpperCase()] ?? sexo.toUpperCase(),
        lugarExpedicion: expedicion.toUpperCase(), estadoCivil: estados[civil.toUpperCase()] ?? civil.toUpperCase(),
        nacionalidad, telefono, telefonoMovil, zona, direccion, grupoSanguineo: sangre.toUpperCase(), correoContacto };
      for (const [campo, valor] of Object.entries(datos)) this.completarDesdePlanilla(this.formPersona, campo, valor);
    } else {
      const nombres = this.sugerirNombrePlanilla(fila.nombreCompleto);
      for (const campo of CAMPOS_NOMBRE) this.completarDesdePlanilla(this.formPersona, campo, nombres[campo]);
    }
    this.completarDesdePlanilla(this.formPersona, 'complemento', fila.complemento);
    if (!this.formAfiliacion['empleadorId']) {
      this.incluirEmpleadorDePlanilla(fila.empresa);
      this.completarDesdePlanilla(this.formAfiliacion, 'empleadorId', String(fila.empresa.id));
      this.completarDesdePlanilla(this.formAfiliacion, 'numeroPatronal', fila.empresa.numeroPatronal ?? '');
      this.completarDesdePlanilla(this.formAfiliacion, 'condicion', 'TRABAJADOR');
      if (fila.campos?.length === 22) {
        const [cargo, modalidad, salario, fechaIngreso, fechaAfiliacion] = fila.campos.slice(17);
        this.completarDesdePlanilla(this.formAfiliacion, 'cargo', cargo, true);
        this.completarDesdePlanilla(this.formAfiliacion, 'modalidadContrato', modalidad, true);
        this.completarDesdePlanilla(this.formAfiliacion, 'totalGanado', salario, true);
        this.completarDesdePlanilla(this.formAfiliacion, 'fechaIngresoTrabajo', fechaIngreso, true);
        this.completarDesdePlanilla(this.formAfiliacion, 'fechaInicio', fechaAfiliacion, true);
      }
    }
    if (this.formPersona['tipoDocumento'] === 'CIE') this.formPersona['nacionalidad'] = 'EXTRANJERA';
    this.consultarMatriculaPrevia();
    this.consultarDocumentoRegistrado();
  }

  abrirPersonaDePlanilla(fila: PersonaEnPlanilla): void {
    if (!fila.personaId) return;
    this.padron.obtenerPaciente(fila.personaId).pipe(takeUntil(this.finPagina)).subscribe({
      next: persona => {
        if (this.planillaSeleccionada !== fila || this.vista !== 'formulario') return;
        this.resetearPlanilla();
        this.abrir(persona);
        this.editar(false, fila);
      },
      error: () => this.avisar('No se pudo abrir la ficha del padrón'),
    });
  }

  private sugerirNombrePlanilla(nombre: string): Record<string, string> {
    const limpiar = (valor: string) => sanearNombrePersona(valor).trim();
    const partes = nombre.split(',').map(limpiar);
    if (partes.length === 3) {
      const [primerApellido, segundoApellido, nombres] = partes;
      return { nombres, primerApellido, segundoApellido };
    }
    if (partes.length === 2) {
      const [apellido, nombres] = partes;
      const [primerApellido = '', ...resto] = apellido.split(' ');
      return { nombres, primerApellido, segundoApellido: resto.join(' ') };
    }
    const palabras = limpiar(nombre).split(' ').filter(Boolean);
    const cantidadApellidos = palabras.length > 2 ? 2 : Math.max(0, palabras.length - 1);
    const nombres = palabras.splice(0, palabras.length - cantidadApellidos).join(' ');
    const [primerApellido = '', segundoApellido = ''] = palabras;
    return { nombres, primerApellido, segundoApellido };
  }

  private completarDesdePlanilla(destino: Record<string, string>, campo: string, valor: string, reemplazar = false): void {
    const anterior = destino[campo] ?? '';
    if (!valor || (!reemplazar && anterior.trim() && !(campo === 'nacionalidad' && anterior === 'BOLIVIANA'))) return;
    destino[campo] = valor;
    this.camposDesdePlanilla.push({ destino, campo, valor, anterior });
  }

  private limpiarCamposDesdePlanilla(): void {
    for (const { destino, campo, valor, anterior } of this.camposDesdePlanilla) {
      if (destino[campo] === valor) destino[campo] = anterior;
    }
    this.camposDesdePlanilla = [];
  }

  private resetearPlanilla(): void {
    const teniaDatos = this.camposDesdePlanilla.length > 0;
    this.limpiarCamposDesdePlanilla();
    this.planillaSeleccionada = null;
    this.cambioPlanilla.next(null);
    if (teniaDatos) this.consultarMatriculaPrevia();
  }

  get requiereSucursalOperacion(): boolean {
    const sesion = this.auth.obtenerSesion();
    return sesion?.alcanceDatos === 'global_local' && !this.auth.obtenerEstablecimientoOperacion();
  }

  guardarFormulario(): void {
    if (this.guardando || this.consultandoPlanilla || this.consultandoDocumento) return;
    if (this.editandoId === null && this.planillaSeleccionada?.personaId) {
      this.abrirPersonaDePlanilla(this.planillaSeleccionada);
      return;
    }
    if (this.requiereSucursalOperacion) {
      this.errorFormulario = 'Selecciona la sucursal de operación en la barra superior antes de guardar.';
      return;
    }
    if (!this.validarRegistro()) return;
    const solicitud: RegistroGrupoFamiliar = {
      persona: this.sinVacios(this.formPersona),
      beneficiarios: this.beneficiariosEnFormulario.map(b => ({
        parentesco: b.parentesco,
        discapacidad: b.discapacidad,
        numeroCertificadoDiscapacidad: b.numeroCertificadoDiscapacidad,
        resolucionProcedencia: b.resolucionProcedencia,
        fechaInicio: b.fechaInicio,
        ...(b.existente ? { personaId: b.existente.id } : { persona: this.sinVacios(b.persona) })
      }))
    };
    const vigente = this.afiliacionVigente;
    const a = this.formAfiliacion;
    if (this.afiliacionBloqueada && vigente) {
      const correcciones = this.sinVacios({
        enteGestor: a['enteGestor'],
        numeroPatronal: a['numeroPatronal'],
        cargo: a['cargo'],
        modalidadContrato: a['modalidadContrato'],
        regional: this.regionalEnteGestor,
        totalGanado: a['totalGanado'],
        fechaIngresoTrabajo: a['fechaIngresoTrabajo'],
        ...(this.condicionPideDetalle ? { condicionDetalle: a['condicionDetalle'] } : {}),
        ...(this.condicionPideResolucion ? { nroResolucionAsuss: a['nroResolucionAsuss'] } : {})
      });
      const comoTexto = (v: unknown) => v == null || v === '' ? null : String(v);
      const cambios: Record<string, string | null> = {};
      for (const [campo, valor] of Object.entries(correcciones)) {
        if (comoTexto(valor) !== comoTexto(vigente[campo as keyof Afiliacion])) cambios[campo] = valor;
      }
      if (Object.keys(cambios).length) solicitud.correccion = { id: vigente.id, datos: cambios };
    } else if (a['condicion']) {
      const datosAfiliacion = this.sinVacios(a);
      solicitud.afiliacion = {
        ...datosAfiliacion,
        regional: this.regionalEnteGestor || null,
        empleadorId: a['empleadorId'] ? Number(a['empleadorId']) : null,
        totalGanado: datosAfiliacion['totalGanado'] === null ? null : Number(datosAfiliacion['totalGanado'])
      };
    }
    const editando = this.editandoId !== null;
    this.guardando = true;
    this.padron.guardarGrupoFamiliar(solicitud, this.editandoId).subscribe({
      next: persona => {
        this.guardando = false;
        this.editandoId = null;
        this.avisar(solicitud.beneficiarios.length ? 'Grupo familiar registrado' :
          editando ? 'Datos guardados' : 'Persona registrada');
        this.resetearPlanilla();
        this.abrir(persona);
      },
      error: err => {
        this.guardando = false;
        this.errorFormulario = this.mensaje(err);
        this.avisar(this.errorFormulario);
      }
    });
  }

  get requiereRevalidacion(): boolean {
    return !!this.validaciones.length && this.seleccionado?.derechos.estadoIdentidad === 'PENDIENTE';
  }

  get permiteBeneficiarios(): boolean {
    return !this.condicionEsDerechohabiente && (this.afiliacionBloqueada || !!this.formAfiliacion['condicion']);
  }

  agregarBeneficiario(): void {
    if (!this.permiteBeneficiarios) return;
    const persona = this.formularioVacio();
    persona['direccion'] = this.formPersona['direccion'] ?? '';
    persona['numeroDireccion'] = this.formPersona['numeroDireccion'] ?? '';
    persona['zona'] = this.formPersona['zona'] ?? '';
    this.beneficiariosEnFormulario.push({
      modo: 'nuevo', persona, parentesco: '',
      discapacidad: false, numeroCertificadoDiscapacidad: '', resolucionProcedencia: '',
      fechaInicio: this.formAfiliacion['fechaInicio'], consulta: '', resultados: [], existente: null
    });
  }

  quitarBeneficiario(indice: number): void {
    this.beneficiariosEnFormulario.splice(indice, 1);
  }

  buscarBeneficiario(b: BeneficiarioEnFormulario): void {
    const consulta = b.consulta.trim();
    b.existente = null;
    b.resultados = [];
    this.padron.buscar(consulta).subscribe({
      next: resultados => {
        if (b.modo === 'existente' && consulta === b.consulta.trim()) {
          b.resultados = resultados.filter(p => p.id !== this.editandoId);
          if (!b.resultados.length) this.avisar('No se encontraron personas con esos datos');
        }
      },
      error: () => this.avisar('No se pudo buscar a la persona')
    });
  }

  cambiarModoBeneficiario(b: BeneficiarioEnFormulario): void {
    b.existente = null;
    b.resultados = [];
  }

  nombreInvalido(datos: Record<string, string>, original?: Paciente | null): boolean {
    return CAMPOS_NOMBRE.some(campo => {
      const valor = datos[campo]?.trim();
      const anterior = original?.[campo as 'nombres' | 'primerApellido' | 'segundoApellido']?.trim();
      return !!valor && valor.toUpperCase() !== anterior?.toUpperCase() && !NOMBRE_VALIDO.test(valor);
    });
  }

  faltantesRegistro(datos: Record<string, string>): string[] {
    return Object.keys(CAMPOS_REGISTRO).filter(campo => !datos[campo]?.trim());
  }

  private identidadValida(p: Record<string, string>, original?: Paciente | null): boolean {
    return !!(p['nombres']?.trim() && p['primerApellido']?.trim() && p['fechaNacimiento'] && p['sexo'])
      && (p['tipoDocumento'] !== 'CI' || !p['numeroDocumento']?.trim() || !!p['lugarExpedicion'])
      && !this.nombreInvalido(p, original);
  }

  /** Lo que está en blanco es "sin dato" (null), no una cadena vacía. */
  private sinVacios(form: Record<string, string | number | null | undefined>): Record<string, string | null> {
    const datos: Record<string, string | null> = {};
    Object.keys(form).forEach(clave => {
      const valor = String(form[clave] ?? '').trim();
      datos[clave] = valor === '' ? null : clave === 'zona' ? valor.toLocaleUpperCase('es') : valor;
    });
    return datos;
  }

  private mensaje(err: unknown, alternativa = 'No se pudieron guardar los datos. Intente nuevamente.'): string {
    const respuesta = err as { error?: { error?: { message?: string }; message?: string } };
    const cuerpo = err as { error?: { error?: { code?: string } } };
    if (cuerpo?.error?.error?.code === 'persona_duplicada') return 'Este carnet ya está registrado en el padrón. Verifique el documento antes de continuar.';
    return respuesta?.error?.error?.message || respuesta?.error?.message  || alternativa;
  }
  get erroresRegistro(): Record<string, string> {
    const errores: Record<string, string> = {};
    const p = this.formPersona, a = this.formAfiliacion;
    if (this.editandoId === null) {
      for (const campo of this.faltantesRegistro(p)) errores['persona.' + campo] = CAMPOS_REGISTRO[campo];
    }
    if (this.documentoRegistrado) errores['persona.numeroDocumento'] = 'Este carnet ya está registrado en el padrón.';
    if (this.documentoRequiereComplemento) errores['persona.numeroDocumento'] = 'Ingrese el complemento para identificar el carnet registrado.';
    if (!p['nombres']?.trim()) errores['persona.nombres'] = 'Ingrese los nombres.';
    if (!p['primerApellido']?.trim()) errores['persona.primerApellido'] = 'Ingrese el primer apellido.';
    if (!p['fechaNacimiento']) errores['persona.fechaNacimiento'] = 'Ingrese la fecha de nacimiento.';
    if (!p['sexo']) errores['persona.sexo'] = 'Seleccione el sexo.';
    if (p['tipoDocumento'] === 'CI' && p['numeroDocumento']?.trim() && !p['lugarExpedicion']) errores['persona.lugarExpedicion'] = 'Seleccione el lugar de expedición del documento.';
    const correo = p['correoContacto']?.trim();
    if (correo && !/^[a-z0-9]+(?:\.[a-z0-9]+)*@[a-z0-9]+(?:\.[a-z0-9]+)+$/i.test(correo)) errores['persona.correoContacto'] = 'Ingrese un correo válido, por ejemplo nombre@correo.com.';
    const afiliar = this.afiliacionBloqueada || ['condicion','empleadorId','numeroPatronal','totalGanado','cargo','condicionDetalle','nroResolucionAsuss'].some(c => String(a[c] ?? '').trim());
    if (afiliar) {
      if (!a['enteGestor']?.trim()) errores['afiliacion.enteGestor'] = 'Ingrese el ente gestor.';
      if (!this.afiliacionBloqueada) {
        if (!a['condicion']) errores['afiliacion.condicion'] = 'Seleccione la condición de afiliación.';
        if (this.condicionEsTrabajador && !a['empleadorId']) errores['afiliacion.empleadorId'] = 'Seleccione la entidad empleadora.';
        if (!a['fechaInicio']) errores['afiliacion.fechaInicio'] = 'Ingrese la fecha de inicio.';
      }
      if (this.condicionEsTrabajador && !a['fechaIngresoTrabajo']) errores['afiliacion.fechaIngresoTrabajo'] = 'Ingrese la fecha de ingreso al trabajo.';
      if (this.condicionPideDetalle && !a['condicionDetalle']?.trim()) errores['afiliacion.condicionDetalle'] = 'Describa la condición Otros.';
      if (a['totalGanado'] !== '' && (!Number.isFinite(Number(a['totalGanado'])) || Number(a['totalGanado']) < 0)) errores['afiliacion.totalGanado'] = 'Ingrese un monto mayor o igual a cero.';
    }
    for (const campo of CAMPOS_NOMBRE) {
      if (this.nombreInvalido({ [campo]: p[campo] }, this.editandoId ? this.seleccionado : null)) {
        errores['persona.' + campo] = 'Use letras sin tilde, Ñ y espacios.';
      }
    }
    if (this.condicionPideResolucion && !a['nroResolucionAsuss']?.trim()) {
      errores['afiliacion.nroResolucionAsuss'] = 'Ingrese el número de resolución ASUSS.';
    }
    if (this.beneficiariosEnFormulario.length && !this.permiteBeneficiarios) {
      errores['afiliacion.condicion'] = this.condicionEsDerechohabiente
        ? 'Quita los beneficiarios del formulario para guardar con la condición Derechohabiente.'
        : 'Seleccione una condición para registrar beneficiarios.';
    }
    this.beneficiariosEnFormulario.forEach((b, i) => {
      if (!b.parentesco || !b.fechaInicio || (b.modo === 'nuevo' ? (!this.identidadValida(b.persona) || !!this.faltantesRegistro(b.persona).length) : !b.existente)) {
        errores['beneficiario.' + i] = 'Complete el parentesco, la fecha y los datos de la persona.';
      }
    });
    return errores;
  }

  errorCampo(clave: string): string | null { return this.intentoRegistro ? this.erroresRegistro[clave] || null : null; }

  private validarRegistro(): boolean {
    this.intentoRegistro = true;
    if (!Object.keys(this.erroresRegistro).length) { this.errorFormulario = ''; return true; }
    this.errorFormulario = 'Revise los campos señalados con el icono rojo antes de registrar.';
    setTimeout(() => {
      const campo = this.elemento.nativeElement.querySelector<HTMLElement>('app-form-field.ff-invalido');
      campo?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      const entrada = campo?.querySelector<HTMLElement & { setFocus?: () => Promise<void> }>('ion-input, ion-select, button, input');
      if (entrada?.setFocus) void entrada.setFocus();
      else entrada?.focus({ preventScroll: true });
    });
    return false;
  }

  private afiliacionDesde(a: Afiliacion): Record<string, string> {
    return {
      enteGestor: a.enteGestor ?? '',
      condicion: a.condicion ?? '',
      condicionDetalle: a.condicionDetalle ?? '',
      nroResolucionAsuss: a.nroResolucionAsuss ?? '',
      empleadorId: a.empleadorId != null ? String(a.empleadorId) : '',
      numeroPatronal: a.numeroPatronal ?? '',
      totalGanado: a.totalGanado != null ? String(a.totalGanado) : '',
      cargo: a.cargo ?? '',
      modalidadContrato: a.modalidadContrato ?? '',
      regional: a.regional ?? '',
      fechaInicio: (a.fechaInicio ?? '').slice(0, 10),
      fechaIngresoTrabajo: (a.fechaIngresoTrabajo ?? a.fechaInicio ?? '').slice(0, 10)
    };
  }

  // ── Acciones sobre el detalle ─────────────────────────────────────

  validarIdentidad(): void {
    if (!this.seleccionado) return;
    if (this.requiereSucursalOperacion) {
      this.avisar('Selecciona la sucursal de operación en la barra superior antes de contrastar con SEGIP.');
      return;
    }
    const id = this.seleccionado.id;
    this.padron.validarIdentidad(id).subscribe({
      next: v => {
        this.avisar(`${v.resultado}: ${v.mensaje ?? ''}`);
        this.padron.obtenerPaciente(id).subscribe(p => {
          this.seleccionado = p;
          this.cargarDetalle(id);
        });
      },
      error: err => this.avisar(this.mensaje(err, 'No se pudo contrastar la identidad'))
    });
  }

  async cambiarEmpleador(): Promise<void> {
    if (!this.seleccionado) return;
    const opciones = this.empresas.map(e => ({
      name: 'empleadorId',
      type: 'radio' as const,
      label: e.mpr_razon_social,
      value: String(e.mpr_id)
    }));

    const alert = await this.alertCtrl.create({
      header: 'Cambio de entidad empleadora',
      message: 'Se cerrará la afiliación vigente y se abrirá una nueva. La anterior queda en el historial.',
      inputs: opciones,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Continuar',
          handler: (empleadorId: string) => {
            if (empleadorId) this.pedirFechaCambio(Number(empleadorId));
          }
        }
      ]
    });
    await alert.present();
  }

  private async pedirFechaCambio(empleadorId: number): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Fecha de inicio',
      inputs: [
        { name: 'fechaInicio', type: 'date', value: new Date().toISOString().slice(0, 10) },
        { name: 'motivo', type: 'text', placeholder: 'Motivo del cambio' }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Confirmar',
          handler: (datos: { fechaInicio: string; motivo: string }) => {
            this.padron.cambiarEmpleador(this.seleccionado!.id, {
              empleadorId,
              fechaInicio: datos.fechaInicio,
              motivo: datos.motivo || 'Cambio de entidad empleadora'
            }).subscribe({
              next: () => {
                this.avisar('Empleador actualizado');
                this.recargarSeleccionado();
              },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo cambiar el empleador')
            });
          }
        }
      ]
    });
    await alert.present();
  }

  async desafiliar(): Promise<void> {
    if (!this.seleccionado) return;
    const alert = await this.alertCtrl.create({
      header: 'Desafiliar',
      message: 'La afiliación se cierra con fecha de fin; el historial se conserva.',
      inputs: [
        { name: 'fechaFin', type: 'date', value: new Date().toISOString().slice(0, 10) },
        { name: 'motivo', type: 'text', placeholder: 'Motivo (obligatorio)' }
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Desafiliar',
          role: 'destructive',
          handler: (datos: { fechaFin: string; motivo: string }) => {
            if (!datos.motivo?.trim()) {
              this.avisar('El motivo es obligatorio');
              return false;
            }
            this.padron.desafiliar(this.seleccionado!.id, datos.motivo, datos.fechaFin).subscribe({
              next: () => {
                this.avisar('Persona desafiliada');
                this.recargarSeleccionado();
              },
              error: err => this.avisar(err?.error?.error?.message ?? 'No se pudo desafiliar')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
  }

  private recargarSeleccionado(): void {
    if (!this.seleccionado) return;
    const id = this.seleccionado.id;
    this.padron.obtenerPaciente(id).subscribe(p => {
      this.seleccionado = p;
      this.cargarDetalle(id);
    });
  }

  // ── Presentación ──────────────────────────────────────────────────

  /** Iniciales para el avatar: ancla visual al escanear una lista larga. */
  iniciales(p: Paciente): string {
    return `${p.primerApellido?.[0] ?? ''}${p.nombres?.[0] ?? ''}`.toUpperCase();
  }

  /**
   * Un registro conforme no lleva ningún distintivo: sólo se marca lo que
   * requiere acción. Si esto devuelve vacío, la fila se muestra en silencio.
   */
  observaciones(p: Paciente): string[] {
    const notas: string[] = [];
    if (!p.derechos.vigente) notas.push(p.derechos.motivo);
    if (p.derechos.estadoIdentidad && p.derechos.estadoIdentidad !== 'VALIDADO') {
      notas.push(ETIQUETA_IDENTIDAD[p.derechos.estadoIdentidad].toLowerCase());
    }
    if (p.derechos.estadoRelacion && p.derechos.estadoRelacion !== 'VALIDADA') {
      notas.push(ETIQUETA_RELACION[p.derechos.estadoRelacion].toLowerCase());
    }
    return notas;
  }

  /** Grave = no puede atenderse. Leve = se atiende, pero no cuenta como validado. */
  gravedad(p: Paciente): 'grave' | 'leve' | null {
    if (!p.derechos.vigente) return 'grave';
    return this.observaciones(p).length ? 'leve' : null;
  }

  readonly categoriasPadron: Record<CategoriaPadron, string> = {
    TITULAR: 'Titular', BENEFICIARIO: 'Beneficiario', BAJA: 'De baja', OTRO: 'Sin afiliación vigente'
  };

  puedeCrearCarnet(p: Paciente, afiliacionAbierta = false): boolean {
    if (!p.matricula) return false;
    if (p.categoriaPadron) return p.categoriaPadron === 'TITULAR' || p.categoriaPadron === 'BENEFICIARIO';
    return afiliacionAbierta || !!p.titularPersonaId || (p.derechos.vigente && p.derechos.estadoAfiliacion === 'ACTIVA');
  }

  contexto(p: Paciente): string {
    if (p.rol === 'BENEFICIARIO') {
      return `${p.parentesco ? ETIQUETA_PARENTESCO[p.parentesco] : 'Beneficiario'} de ${p.titularNombre ?? '—'}`;
    }
    return p.empleador?.razonSocial ?? 'Sin entidad empleadora';
  }

  tonoIdentidad(p: Paciente): TonoEstado {
    return p.derechos.estadoIdentidad ? TONO_IDENTIDAD[p.derechos.estadoIdentidad] : 'neutral';
  }

  textoIdentidad(p: Paciente): string {
    return p.derechos.estadoIdentidad ? ETIQUETA_IDENTIDAD[p.derechos.estadoIdentidad] : 'Sin validar';
  }

  tonoAfiliacion(p: Paciente): TonoEstado {
    return p.derechos.estadoAfiliacion ? TONO_AFILIACION[p.derechos.estadoAfiliacion] : 'neutral';
  }

  textoAfiliacion(p: Paciente): string {
    return p.derechos.estadoAfiliacion ? ETIQUETA_AFILIACION[p.derechos.estadoAfiliacion] : 'Sin afiliación';
  }

  tonoRelacionBeneficiario(b: PacienteBeneficiario): TonoEstado {
    return b.vencidoPorEdad ? TONO_RELACION.TERMINADA : TONO_RELACION[b.estadoRelacion];
  }

  textoRelacionBeneficiario(b: PacienteBeneficiario): string {
    return b.vencidoPorEdad ? 'Vencido por edad' : ETIQUETA_RELACION[b.estadoRelacion];
  }

  etiquetaParentesco(b: PacienteBeneficiario): string {
    return b.parentesco ? ETIQUETA_PARENTESCO[b.parentesco] : '';
  }

  nombreEmpresa(id: number | null | undefined): string {
    if (!id) return '—';
    return this.empresas.find(e => e.mpr_id === id)?.mpr_razon_social ?? `Empresa #${id}`;
  }

  /** Precarga el formulario con lo que hay hoy en el padrón. */
  private formularioDesde(p: Paciente): Record<string, string> {
    return {
      tipoDocumento: p.tipoDocumento ?? 'CI',
      numeroDocumento: p.numeroDocumento ?? '',
      complemento: p.complemento ?? '',
      lugarExpedicion: p.lugarExpedicion ?? '',
      nombres: p.nombres ?? '',
      primerApellido: p.primerApellido ?? '',
      segundoApellido: p.segundoApellido ?? '',
      fechaNacimiento: (p.fechaNacimiento ?? '').slice(0, 10),
      sexo: p.sexo ?? '',
      nacionalidad: p.nacionalidad ?? '',
      estadoCivil: p.estadoCivil ?? '',
      telefono: p.telefono ?? '',
      telefonoMovil: p.telefonoMovil ?? '',
      direccion: (p.rol === 'BENEFICIARIO' ? p.titularDireccion : p.direccion) ?? p.direccion ?? '',
      numeroDireccion: (p.rol === 'BENEFICIARIO' ? p.titularNumeroDireccion : p.numeroDireccion) ?? p.numeroDireccion ?? '',
      zona: ((p.rol === 'BENEFICIARIO' ? p.titularZona : p.zona) ?? p.zona)?.toLocaleUpperCase('es') ?? '',
      correoContacto: p.correoContacto ?? '',
      nombreContacto: p.nombreContacto ?? '',
      numeroContacto: p.numeroContacto ?? '',
      grupoSanguineo: p.grupoSanguineo ?? ''
    };
  }

  private formularioVacio(): Record<string, string> {
    return {
      tipoDocumento: 'CI', numeroDocumento: '', complemento: '', lugarExpedicion: '',
      nombres: '', primerApellido: '', segundoApellido: '', fechaNacimiento: '',
      sexo: '', nacionalidad: 'BOLIVIANA', estadoCivil: '',
      telefono: '', telefonoMovil: '', direccion: '', numeroDireccion: '', zona: '', grupoSanguineo: ''
      ,correoContacto: '', nombreContacto: '', numeroContacto: ''
    };
  }

  private afiliacionVacia(): Record<string, string> {
    return {
      enteGestor: this.auth.obtenerEstablecimientoOperacion()?.stb_ente_gestor || 'CNS', condicion: '', condicionDetalle: '', nroResolucionAsuss: '', empleadorId: '', numeroPatronal: '',
      totalGanado: '', cargo: '', modalidadContrato: '', regional: this.regionalDeSesion ?? '',
      fechaInicio: new Date().toISOString().slice(0, 10), fechaIngresoTrabajo: new Date().toISOString().slice(0, 10)
    };
  }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2600, position: 'bottom' });
    await toast.present();
  }
}
