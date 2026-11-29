import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { AlertController, IonContent, ToastController } from '@ionic/angular';
import { Observable, of } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { PadronService } from '../../../core/services/padron.service';
import {
  Afiliacion, Empresa, Paciente, PacienteBeneficiario, ValidacionIdentidad,
} from '../../../core/models/persona.model';
import {
  CONDICION_CON_DETALLE, CONDICIONES, ETIQUETA_AFILIACION, ETIQUETA_CONDICION, ETIQUETA_IDENTIDAD, ETIQUETA_PARENTESCO,
  ETIQUETA_RELACION, EXPEDICIONES, TIPOS_DOCUMENTO, TONO_AFILIACION,
  TONO_IDENTIDAD, TONO_RELACION,
} from '../estados-afiliacion';
import { TonoEstado } from '../../../shared/components/status-chip/status-chip.component';
import { generarMatricula } from '../../../core/utils/matricula.util';
import { GRUPOS_SANGUINEOS } from '../../../core/utils/sangre.util';

type Vista = 'listado' | 'detalle' | 'formulario';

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
export class PersonasPage implements OnInit {
  readonly tiposDocumento = TIPOS_DOCUMENTO;
  readonly expediciones = EXPEDICIONES;
  readonly condiciones = CONDICIONES;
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
    // Empresa y número patronal son opcionales en otras condiciones; nunca
    // se descartan los datos que el usuario ya escribió.
  }

  get condicionEsTrabajador(): boolean { return this.formAfiliacion['condicion'] === 'TRABAJADOR'; }
  get condicionEsRentista(): boolean { return this.formAfiliacion['condicion'] === 'RENTISTA'; }

  alCambiarEmpleador(valor: string | number | null): void {
    const empleador = this.empresas.find(e => e.mpr_id === Number(valor));
    this.formAfiliacion['numeroPatronal'] = empleador?.mpr_numero_patronal ?? '';
  }

  vista: Vista = 'listado';
  cargando = false;
  termino = '';
  filtroRol: '' | 'TITULAR' | 'BENEFICIARIO' = '';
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
    this.opcionesEmpleadores = lista.map(e => ({ valor: String(e.mpr_id), etiqueta: e.mpr_razon_social, detalle: e.mpr_nit ? `NIT: ${e.mpr_nit}` : '' }));
  }


  /**
   * Los ocho grupos ABO/Rh, de `core/utils/sangre.util.ts`: la misma lista que
   * usa banco de sangre. El servidor valida contra su propio espejo, así que
   * agregar uno acá sin agregarlo allá no alcanza.
   */
  readonly gruposSanguineos = GRUPOS_SANGUINEOS;

  formPersona: Record<string, string> = this.formularioVacio();
  formAfiliacion: Record<string, string> = this.afiliacionVacia();
  guardando = false;
  errorFormulario = '';
  intentoRegistro = false;

  /** El formulario es el mismo para el alta y la edición; sólo cambia a dónde escribe. */
  editandoId: number | null = null;

  constructor(
    private padron: PadronService,
    private alertCtrl: AlertController,
    private toastCtrl: ToastController,
    private elemento: ElementRef<HTMLElement>
  ) {}

  ngOnInit(): void {
    this.padron.listarEmpresas().subscribe(lista => (this.empresas = lista));
    this.buscar();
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
      rol: this.filtroRol || undefined,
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

  aplicarRol(rol: '' | 'TITULAR' | 'BENEFICIARIO'): void {
    this.filtroRol = rol;
    this.buscar();
  }

  alternarObservaciones(): void {
    this.soloObservaciones = !this.soloObservaciones;
    this.buscar();
  }

  abrir(persona: Paciente): void {
    this.seleccionado = persona;
    this.vista = 'detalle';
    this.cargarDetalle(persona.id);
  }

  private cargarDetalle(personaId: number): void {
    this.padron.historialAfiliaciones(personaId).subscribe(l => (this.afiliaciones = l));
    this.padron.beneficiariosDe(personaId).subscribe(l => (this.beneficiarios = l));
    this.padron.historialValidaciones(personaId).subscribe(l => (this.validaciones = l));
  }

  volver(): void {
    this.vista = 'listado';
    this.seleccionado = null;
    this.buscar(this.paginaActual);
  }

  // ── Alta ──────────────────────────────────────────────────────────

  nueva(): void {
    this.editandoId = null;
    this.seleccionado = null;
    this.afiliaciones = [];
    this.errorFormulario = '';
    this.intentoRegistro = false;
    this.formPersona = this.formularioVacio();
    this.formAfiliacion = this.afiliacionVacia();
    this.vista = 'formulario';
  }

  /**
   * Edita la identidad de la persona abierta. La afiliación NO se toca acá: se
   * cambia con sus propias acciones porque lleva historial (se cierra una y se
   * abre otra), no se sobrescribe.
   */
  editar(): void {
    if (!this.seleccionado) return;
    this.errorFormulario = '';
    this.intentoRegistro = false;
    this.editandoId = this.seleccionado.id;
    this.formPersona = this.formularioDesde(this.seleccionado);
    this.formAfiliacion = this.afiliacionVigente
      ? this.afiliacionDesde(this.afiliacionVigente)
      : this.afiliacionVacia();
    this.vista = 'formulario';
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

  /**
   * Vista previa de la matrícula mientras se llena el alta. La definitiva la
   * asigna el servidor, que es el único que puede detectar una clave repetida y
   * agregarle el dígito de diferenciación.
   */
  get matriculaPrevia(): string | null {
    return generarMatricula(this.formPersona);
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
    this.vista = this.editandoId && this.seleccionado ? 'detalle' : 'listado';
    this.editandoId = null;
  }

  guardarFormulario(): void {
    if (this.guardando) return;
    if (!this.validarRegistro()) return;
    if (this.editandoId) this.guardarEdicion();
    else this.guardarAlta();
  }

  private guardarEdicion(): void {
    if (!this.altaValida || this.guardando || !this.editandoId) return;
    const id = this.editandoId;
    // Se calcula ANTES de guardar: después `seleccionado` ya es el registro nuevo.
    const tocoIdentidad = this.identidadTocada;
    this.guardando = true;

    // A diferencia del alta, acá sí se mandan todos los campos: vaciar un
    // teléfono es una edición válida. Lo que va en blanco viaja como null —
    // una cadena vacía guardada en el documento vuelve invisible a la persona
    // en toda búsqueda por CI.
    this.padron.actualizarPersona(id, this.sinVacios(this.formPersona)).pipe(
      switchMap(persona => this.guardarAfiliacionEditada(id).pipe(
        // Un fallo conserva la identidad registrada y el formulario para reintentar.
        switchMap(aviso => of({ persona, aviso }))
      ))
    ).subscribe({
      next: ({ persona, aviso }) => {
        this.guardando = false;
        this.editandoId = null;
        this.avisar(
          aviso ?? (tocoIdentidad && persona.derechos.estadoIdentidad === 'PENDIENTE'
            ? 'Datos actualizados. Cambió la identidad: hay que contrastar de nuevo con el SEGIP.'
            : 'Datos actualizados')
        );
        this.seleccionado = persona;
        this.vista = 'detalle';
        this.cargarDetalle(id);
      },
      error: err => {
        this.guardando = false;
        this.errorFormulario = this.mensaje(err);
        this.avisar(this.errorFormulario);
      }
    });
  }

  /**
   * La persona ya se contrastó alguna vez pero volvió a PENDIENTE: alguien
   * editó sus datos de identidad después de esa contrastación.
   */
  get requiereRevalidacion(): boolean {
    return !!this.validaciones.length
      && this.seleccionado?.derechos.estadoIdentidad === 'PENDIENTE';
  }

  /**
   * Según el estado de la persona, la sección de afiliación corrige la vigente
   * o crea la primera. Devuelve el aviso a mostrar, o null si no hubo nada que
   * hacer. Propaga errores para conservar el formulario y permitir reintentar.
   */
  private guardarAfiliacionEditada(personaId: number): Observable<string | null> {
    const a = this.formAfiliacion;
    const vigente = this.afiliacionVigente;

    if (vigente) {
      // El detalle sólo se manda si la afiliación vigente es OTROS: en
      // cualquier otra condición el servidor lo rechaza, y con razón.
      const corrigeDetalle = vigente.condicion === CONDICION_CON_DETALLE;
      const correcciones = this.sinVacios({
        enteGestor: a['enteGestor'],
        numeroPatronal: a['numeroPatronal'],
        cargo: a['cargo'],
        regional: a['regional'],
        totalGanado: a['totalGanado'],
        ...(corrigeDetalle ? { condicionDetalle: a['condicionDetalle'] } : {})
      });
      const campos = ['enteGestor', 'numeroPatronal', 'cargo', 'regional', 'totalGanado',
        ...(corrigeDetalle ? ['condicionDetalle'] : [])] as (keyof Afiliacion)[];
      // El formulario guarda todo como texto y la respuesta trae el total
      // ganado como número: sin normalizar, 4500 nunca sería igual a '4500' y
      // cada guardado escribiría una corrección que no corrigió nada.
      const comoTexto = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));
      const sinCambios = campos.every(c => comoTexto(correcciones[c]) === comoTexto(vigente[c]));
      if (sinCambios) return of(null);

      return this.padron.actualizarAfiliacion(vigente.id, correcciones).pipe(
        switchMap(() => of('Datos de identidad y afiliación actualizados')),
        // Propagar el fallo mantiene el formulario abierto y conserva el borrador.
      );
    }

    // Sin afiliación vigente: se crea si el usuario llenó lo mínimo.
    if (!a['enteGestor'] || !a['condicion']) return of(null);

    return this.padron.crearAfiliacion({
      personaId,
      enteGestor: a['enteGestor'],
      condicion: a['condicion'],
      condicionDetalle: a['condicionDetalle'] || null,
      empleadorId: a['empleadorId'] ? Number(a['empleadorId']) : null,
      numeroPatronal: a['numeroPatronal'] || null,
      totalGanado: a['totalGanado'] === '' ? null : Number(a['totalGanado']),
      cargo: a['cargo'] || null,
      regional: a['regional'] || null,
      fechaInicio: a['fechaInicio'] || new Date().toISOString().slice(0, 10)
    }).pipe(
      switchMap(() => of('Datos actualizados y persona afiliada')),
      // Un fallo se corrige en este mismo formulario, sin repetir el alta.
    );
  }

  /** Lo que está en blanco es "sin dato" (null), no una cadena vacía. */
  private sinVacios(form: Record<string, string>): Record<string, string | null> {
    const datos: Record<string, string | null> = {};
    Object.keys(form).forEach(clave => {
      const valor = (form[clave] ?? '').trim();
      datos[clave] = valor === '' ? null : valor;
    });
    return datos;
  }

  private mensaje(err: unknown): string {
    const respuesta = err as { error?: { error?: { message?: string }; message?: string } };
    return respuesta?.error?.error?.message || respuesta?.error?.message || 'No se pudieron guardar los datos. Intente nuevamente.';
  }
  get erroresRegistro(): Record<string, string> {
    const errores: Record<string, string> = {};
    const p = this.formPersona, a = this.formAfiliacion;
    if (!p['nombres']?.trim()) errores['persona.nombres'] = 'Ingrese los nombres.';
    if (!p['primerApellido']?.trim()) errores['persona.primerApellido'] = 'Ingrese el primer apellido.';
    if (!p['fechaNacimiento']) errores['persona.fechaNacimiento'] = 'Ingrese la fecha de nacimiento.';
    if (!p['sexo']) errores['persona.sexo'] = 'Seleccione el sexo.';
    if (p['tipoDocumento'] === 'CI' && p['numeroDocumento']?.trim() && !p['lugarExpedicion']) errores['persona.lugarExpedicion'] = 'Seleccione el lugar de expedición del documento.';
    const correo = p['correoContacto']?.trim();
    if (correo && !/^[a-z0-9]+(?:\.[a-z0-9]+)*@[a-z0-9]+(?:\.[a-z0-9]+)+$/i.test(correo)) errores['persona.correoContacto'] = 'Ingrese un correo válido, por ejemplo nombre@correo.com.';
    const afiliar = this.afiliacionBloqueada || ['condicion','empleadorId','numeroPatronal','totalGanado','cargo','regional','condicionDetalle'].some(c => String(a[c] ?? '').trim());
    if (afiliar) {
      if (!a['enteGestor']?.trim()) errores['afiliacion.enteGestor'] = 'Ingrese el ente gestor.';
      if (!this.afiliacionBloqueada) {
        if (!a['condicion']) errores['afiliacion.condicion'] = 'Seleccione la condición de afiliación.';
        if (this.condicionEsTrabajador && !a['empleadorId']) errores['afiliacion.empleadorId'] = 'Seleccione la entidad empleadora.';
        if (!a['fechaInicio']) errores['afiliacion.fechaInicio'] = 'Ingrese la fecha de inicio.';
      }
      if (this.condicionPideDetalle && !a['condicionDetalle']?.trim()) errores['afiliacion.condicionDetalle'] = 'Describa la condición Otros.';
      if (a['totalGanado'] !== '' && (!Number.isFinite(Number(a['totalGanado'])) || Number(a['totalGanado']) < 0)) errores['afiliacion.totalGanado'] = 'Ingrese un monto mayor o igual a cero.';
    }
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
      empleadorId: a.empleadorId != null ? String(a.empleadorId) : '',
      numeroPatronal: a.numeroPatronal ?? '',
      totalGanado: a.totalGanado != null ? String(a.totalGanado) : '',
      cargo: a.cargo ?? '',
      regional: a.regional ?? '',
      fechaInicio: (a.fechaInicio ?? '').slice(0, 10)
    };
  }

  /** ¿La edición tocó alguno de los campos que contrasta el SEGIP? */
  private get identidadTocada(): boolean {
    const p = this.seleccionado;
    if (!p) return false;
    const f = this.formPersona;
    return f['tipoDocumento'] !== (p.tipoDocumento ?? '')
      || f['numeroDocumento'] !== (p.numeroDocumento ?? '')
      || f['complemento'] !== (p.complemento ?? '')
      || f['nombres'] !== p.nombres
      || f['primerApellido'] !== p.primerApellido
      || f['segundoApellido'] !== (p.segundoApellido ?? '')
      || f['fechaNacimiento'] !== (p.fechaNacimiento ?? '').slice(0, 10);
  }

  get altaValida(): boolean {
    const p = this.formPersona;
    const identidadOk = !!(p['nombres']?.trim() && p['primerApellido']?.trim() && p['fechaNacimiento'] && p['sexo']);
    // Si se declara documento, la expedición es obligatoria (regla del backend).
    const documentoOk = p['tipoDocumento'] !== 'CI' || !p['numeroDocumento']?.trim() || !!p['lugarExpedicion'];
    return identidadOk && documentoOk;
  }

  guardarAlta(): void {
    if (this.guardando || !this.validarRegistro()) return;
    this.guardando = true;

    // Se omiten los campos vacíos para no mandar cadenas en blanco donde el
    // backend espera null.
    const datos: Record<string, unknown> = {};
    Object.keys(this.formPersona).forEach(clave => {
      const valor = this.formPersona[clave];
      if (valor !== '' && valor !== null && valor !== undefined) datos[clave] = valor;
    });

    if (this.formAfiliacion['condicion']) {
      const a = this.formAfiliacion;
      datos['afiliacionInicial'] = {
        enteGestor: a['enteGestor'], condicion: a['condicion'], condicionDetalle: a['condicionDetalle'] || null,
        empleadorId: a['empleadorId'] ? Number(a['empleadorId']) : null, numeroPatronal: a['numeroPatronal'] || null,
        totalGanado: a['totalGanado'] === '' ? null : Number(a['totalGanado']), cargo: a['cargo'] || null,
        regional: a['regional'] || null, fechaInicio: a['fechaInicio']
      };
    }
    this.padron.crearPersona(datos as never).subscribe({
      next: persona => {
        this.guardando = false;
        this.editandoId = null;
        this.avisar(datos['afiliacionInicial'] ? 'Persona y afiliación registradas' : 'Persona registrada');
        this.abrir(persona);
      },
      error: err => {
        this.guardando = false;
        this.errorFormulario = this.mensaje(err);
        this.avisar(this.errorFormulario);
      }
    });
  }

  // ── Acciones sobre el detalle ─────────────────────────────────────

  validarIdentidad(): void {
    if (!this.seleccionado) return;
    const id = this.seleccionado.id;
    this.padron.validarIdentidad(id).subscribe({
      next: v => {
        this.avisar(`${v.resultado}: ${v.mensaje ?? ''}`);
        this.padron.obtenerPaciente(id).subscribe(p => {
          this.seleccionado = p;
          this.cargarDetalle(id);
        });
      },
      error: () => this.avisar('No se pudo contrastar la identidad')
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
    return TONO_RELACION[b.estadoRelacion];
  }

  textoRelacionBeneficiario(b: PacienteBeneficiario): string {
    return ETIQUETA_RELACION[b.estadoRelacion];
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
      direccion: p.direccion ?? '',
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
      telefono: '', telefonoMovil: '', direccion: '', grupoSanguineo: ''
      ,correoContacto: '', nombreContacto: '', numeroContacto: ''
    };
  }

  private afiliacionVacia(): Record<string, string> {
    return {
      enteGestor: 'CNS', condicion: '', condicionDetalle: '', empleadorId: '', numeroPatronal: '',
      totalGanado: '', cargo: '', regional: '', fechaInicio: new Date().toISOString().slice(0, 10)
    };
  }

  private async avisar(mensaje: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message: mensaje, duration: 2600, position: 'bottom' });
    await toast.present();
  }
}
