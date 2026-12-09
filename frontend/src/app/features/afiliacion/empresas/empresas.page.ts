import { Component, ElementRef, OnInit, ViewChild } from '@angular/core';
import { AlertController } from '@ionic/angular';
import { DetallePlanillaCotizacion, Empresa, PlanillaCotizacion } from '../../../core/models/persona.model';
import { correoValido, requiereRepresentanteLegal } from '../../../core/utils/empresa.util';
import { PadronService } from '../../../core/services/padron.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/services/toast.service';
import { imprimirDocumento } from '../../enfermeria/print-document';

@Component({
  standalone: false,
  selector: 'app-empresas',
  templateUrl: './empresas.page.html',
  styleUrls: ['./empresas.page.scss']
})
export class EmpresasPage implements OnInit {
  empresas: Empresa[] = [];
  filtradas: Empresa[] = [];
  readonly empresasPorPagina = 10;
  paginaEmpresas = 1;
  @ViewChild('tablaEmpresas') private tablaEmpresas?: ElementRef<HTMLDivElement>;
  cargando = false;
  cargado = false;
  errorCarga = false;
  modoUltimas = false;
  terminoBusqueda = '';
  vista: 'listado' | 'detalle' | 'nuevo' | 'planillas' | 'planilla-form' | 'planilla-afiliacion' = 'listado';
  seleccionada: Empresa | null = null;
  mostrandoDesafiliacion = false;
  causalDesafiliacion = '';
  resolucionDesafiliacion = '';
  readonly causalesDesafiliacion = [
    { valor: 'CAMBIO_ENTE_GESTOR', etiqueta: 'Cambio de ente gestor' },
    { valor: 'CIERRE_EMPRESA', etiqueta: 'Cierre de la empresa' },
  ];

  form: Partial<Empresa> = this.formVacio();
  patronalPrevisto = '';
  estadoPatronal = '';
  private consultaPatronal = 0;

  // Normalizados a mayúsculas: antes convivían 'Servicios' y 'agropecuario'.
  readonly sectores = ['SALUD', 'EDUCACION', 'CONSTRUCCION', 'COMERCIO', 'INDUSTRIA', 'MANUFACTURA',
    'SERVICIOS', 'MINERIA', 'AGROPECUARIO', 'OTRO'];
  readonly tiposEmpleador = [
    { valor: 'PRIVADO', etiqueta: 'Privada' },
    { valor: 'PUBLICO', etiqueta: 'Pública' },
    { valor: 'MICROEMPRESA', etiqueta: 'Microempresa' },
    { valor: 'PASIVO', etiqueta: 'Pasivo' },
    { valor: 'VOLUNTARIO', etiqueta: 'Voluntario' },
  ];

  get opcionesTipoEmpresa(): { valor: string; etiqueta: string }[] {
    const anterior = this.seleccionada?.mpr_tipo_empleador;
    if (anterior && !this.tiposEmpleador.some(t => t.valor === anterior)) {
      return [...this.tiposEmpleador, { valor: anterior, etiqueta: `${anterior.replace(/_/g, ' ')} (registro anterior)` }];
    }
    return this.tiposEmpleador;
  }
  readonly actividadesPatronales = new Map([
    ['AGROPECUARIO', '000 · Agricultura'],
    ['MINERIA', '100 · Minería'],
    ['INDUSTRIA', '200 · Industrias'],
    ['MANUFACTURA', '300 · Industrias manufactureras'],
    ['CONSTRUCCION', '400 · Construcción'],
    ['ELECTRICIDAD', '500 · Electricidad'],
    ['COMERCIO', '600 · Comercio'],
    ['SEGUROS', '700 · Seguros'],
    ['TRANSPORTE', '800 · Transporte'],
    ['SERVICIOS', '900 · Servicios'],
  ]);
  readonly actividadesCaeb = new Map<string, string>();
  errorRubros = false;
  private rubrosCatalogados: { valor: string; etiqueta: string }[] = [];
  get opcionesActividad(): { valor: string; etiqueta: string }[] {
    if (!this.seleccionada) return this.rubrosCatalogados;
    const anteriores = new Set([...this.sectores, this.seleccionada.mpr_sector].filter(valor =>
      valor && !this.actividadesPatronales.has(valor)));
    return [...this.rubrosCatalogados, ...Array.from(anteriores, valor => ({
      valor, etiqueta: valor + ' (sin clave patronal)',
    }))];
  }
  get descripcionRubro(): string {
    const etiqueta = this.actividadesPatronales.get(this.form.mpr_sector ?? '');
    return etiqueta?.split(' · ').slice(1).join(' · ') || '';
  }
  readonly regionalesPatronales = [
    ['01', 'La Paz'], ['02', 'Cochabamba'], ['03', 'Santa Cruz'], ['04', 'Oruro'],
    ['05', 'Potosí'], ['06', 'Sucre'], ['07', 'Tarija'], ['08', 'Trinidad'],
    ['09', 'Pando'], ['10', 'Tupiza'], ['21', 'Riberalta'],
  ];
  readonly estadosEmpresa = [
    { valor: 'alta', etiqueta: 'Alta' },
    { valor: 'baja', etiqueta: 'Baja' },
    { valor: 'baja_temporal', etiqueta: 'Baja temporal' },
  ];

  guardando = false;

  // ── Planillas de cotización ────────────────────────────────────────
  // Cuelgan de la empresa: se entra desde su fila en el listado.

  /** Tipos de asegurado del detalle: las mismas condiciones de la afiliación. */
  readonly tiposAsegurado = ['TRABAJADOR', 'RENTISTA', 'OTROS'];
  readonly meses = [
    { valor: 1, nombre: 'Enero' }, { valor: 2, nombre: 'Febrero' }, { valor: 3, nombre: 'Marzo' },
    { valor: 4, nombre: 'Abril' }, { valor: 5, nombre: 'Mayo' }, { valor: 6, nombre: 'Junio' },
    { valor: 7, nombre: 'Julio' }, { valor: 8, nombre: 'Agosto' }, { valor: 9, nombre: 'Septiembre' },
    { valor: 10, nombre: 'Octubre' }, { valor: 11, nombre: 'Noviembre' }, { valor: 12, nombre: 'Diciembre' },
  ];

  empresaPlanillas: Empresa | null = null;
  planillas: PlanillaCotizacion[] = [];
  cargandoPlanillas = false;
  planillaEditada: PlanillaCotizacion | null = null;
  formPlanilla = this.formPlanillaVacio();

  nombreMes(valor: number): string {
    return this.meses.find(m => m.valor === valor)?.nombre ?? String(valor);
  }

  /** Abre las planillas de una empresa desde su fila del listado. */
  verPlanillas(e: Empresa, evento?: Event): void {
    evento?.stopPropagation();   // la fila entera abre el detalle; el botón no
    this.empresaPlanillas = e;
    this.vista = 'planillas';
    this.cargarPlanillas();
  }

  private cargarPlanillas(): void {
    if (!this.empresaPlanillas) return;
    this.cargandoPlanillas = true;
    this.padron.listarPlanillas(this.empresaPlanillas.mpr_id).subscribe({
      next: lista => { this.planillas = lista; this.cargandoPlanillas = false; },
      error: () => {
        this.cargandoPlanillas = false;
        this.toastService.error('No se pudieron cargar las planillas');
      }
    });
  }

  /**
   * El formulario siempre muestra los tres tipos; los que queden en cero no se
   * envían, porque un tipo sin nada que declarar no es un renglón de la planilla.
   */
  private formPlanillaVacio(): {
    periodoGestion: number; periodoMes: number; fechaRegistro: string;
    numeroEmpleados: number | null; detalles: DetallePlanillaCotizacion[];
  } {
    const hoy = new Date();
    // Por defecto, el mes anterior: es el que normalmente se está declarando.
    const mesDevengado = hoy.getMonth() === 0 ? 12 : hoy.getMonth();
    return {
      periodoGestion: hoy.getMonth() === 0 ? hoy.getFullYear() - 1 : hoy.getFullYear(),
      periodoMes: mesDevengado,
      fechaRegistro: this.hoy(),
      numeroEmpleados: null,
      detalles: this.tiposAsegurado.map(tipo => ({
        dpc_tipo_asegurado: tipo,
        dpc_cantidad_titulares: 0,
        dpc_cantidad_beneficiarios: 0,
        dpc_monto_titulares: 0,
        dpc_monto_beneficiarios: 0,
      })),
    };
  }

  nuevaPlanilla(): void {
    this.planillaEditada = null;
    this.formPlanilla = this.formPlanillaVacio();
    this.vista = 'planilla-form';
  }

  editarPlanilla(p: PlanillaCotizacion): void {
    this.planillaEditada = p;
    const base = this.formPlanillaVacio();
    // Se parte de los tres tipos y se rellenan los que la planilla trae, para
    // que el formulario permita agregar un tipo que antes no estaba.
    this.formPlanilla = {
      periodoGestion: p.plc_periodo_gestion,
      periodoMes: p.plc_periodo_mes,
      fechaRegistro: p.plc_fecha_registro,
      numeroEmpleados: p.plc_numero_empleados,
      detalles: base.detalles.map(d => {
        const guardado = p.detalles.find(x => x.dpc_tipo_asegurado === d.dpc_tipo_asegurado);
        return guardado ? { ...guardado } : d;
      }),
    };
    this.vista = 'planilla-form';
  }

  /** Suma en vivo de una columna del detalle, para que el usuario vea el total. */
  totalColumna(campo: keyof DetallePlanillaCotizacion): number {
    const suma = this.formPlanilla.detalles.reduce((acc, d) => acc + Number(d[campo] ?? 0), 0);
    return Math.round(suma * 100) / 100;
  }

  get totalPlanillaForm(): number {
    return Math.round((this.totalColumna('dpc_monto_titulares') + this.totalColumna('dpc_monto_beneficiarios')) * 100) / 100;
  }

  /** Un renglón entra a la planilla sólo si declara algo. */
  private declaraAlgo(d: DetallePlanillaCotizacion): boolean {
    return Number(d.dpc_cantidad_titulares) > 0 || Number(d.dpc_cantidad_beneficiarios) > 0
      || Number(d.dpc_monto_titulares) > 0 || Number(d.dpc_monto_beneficiarios) > 0;
  }

  get planillaFormValida(): boolean {
    return this.formPlanilla.numeroEmpleados !== null
      && Number(this.formPlanilla.numeroEmpleados) >= 0
      && !!this.formPlanilla.fechaRegistro
      && this.formPlanilla.detalles.some(d => this.declaraAlgo(d));
  }

  guardarPlanilla(): void {
    if (!this.planillaFormValida) {
      this.toastService.advertencia('Completa la fecha, los empleados y al menos un tipo de asegurado');
      return;
    }
    const cuerpo = {
      periodoGestion: Number(this.formPlanilla.periodoGestion),
      periodoMes: Number(this.formPlanilla.periodoMes),
      fechaRegistro: this.formPlanilla.fechaRegistro,
      numeroEmpleados: Number(this.formPlanilla.numeroEmpleados),
      detalles: this.formPlanilla.detalles
        .filter(d => this.declaraAlgo(d))
        .map(d => ({
          tipoAsegurado: d.dpc_tipo_asegurado,
          cantidadTitulares: Number(d.dpc_cantidad_titulares ?? 0),
          cantidadBeneficiarios: Number(d.dpc_cantidad_beneficiarios ?? 0),
          montoTitulares: Number(d.dpc_monto_titulares ?? 0),
          montoBeneficiarios: Number(d.dpc_monto_beneficiarios ?? 0),
        })),
    };

    this.guardando = true;
    const alTerminar = (mensaje: string) => {
      this.guardando = false;
      this.toastService.exito(mensaje);
      this.vista = 'planillas';
      this.cargarPlanillas();
    };
    const alFallar = (err: { error?: { error?: { message?: string } } }) => {
      this.guardando = false;
      this.toastService.error(err?.error?.error?.message ?? 'No se pudo guardar la planilla');
    };

    if (this.planillaEditada) {
      this.padron.actualizarPlanilla(this.planillaEditada.plc_id, cuerpo)
        .subscribe({ next: () => alTerminar('Planilla actualizada'), error: alFallar });
    } else {
      this.padron.crearPlanilla(this.empresaPlanillas!.mpr_id, cuerpo)
        .subscribe({ next: () => alTerminar('Planilla registrada'), error: alFallar });
    }
  }

  eliminarPlanilla(p: PlanillaCotizacion): void {
    const periodo = `${this.nombreMes(p.plc_periodo_mes)} ${p.plc_periodo_gestion}`;
    if (!confirm(`¿Eliminar la planilla de ${periodo}? Se borra junto con su detalle.`)) return;
    this.padron.eliminarPlanilla(p.plc_id).subscribe({
      next: () => { this.toastService.exito('Planilla eliminada'); this.cargarPlanillas(); },
      error: () => this.toastService.error('No se pudo eliminar la planilla'),
    });
  }

  volverAPlanillas(): void { this.vista = 'planillas'; }

  volverDePlanillas(): void {
    this.vista = 'listado';
    this.empresaPlanillas = null;
    this.planillas = [];
  }

  /**
   * Un empleador INDEPENDIENTE se representa a sí mismo: la casilla del
   * representante legal ni se muestra ni se exige. La misma regla la aplica el
   * servidor al guardar.
   */
  get pideRepresentante(): boolean {
    return requiereRepresentanteLegal(this.form.mpr_tipo_empleador);
  }

  /** Al pasar a INDEPENDIENTE se limpia el representante que ya no aplica. */
  alCambiarTipoEmpleador(): void {
    if (!this.pideRepresentante) {
      this.form.mpr_representante_legal = null;
      this.form.mpr_telefono_representante = null;
      this.form.mpr_correo_representante = null;
    }
  }

  etiquetaEstado(estado: string): string {
    return this.estadosEmpresa.find(x => x.valor === estado)?.etiqueta ?? estado;
  }

  /** Clase del badge del listado: verde en alta, ámbar en baja temporal, gris en baja. */
  claseEstado(estado: string): string {
    if (estado === 'alta') return 'estado-activo';
    if (estado === 'baja_temporal') return 'estado-temporal';
    return 'estado-inactivo';
  }

  constructor(private padron: PadronService, private auth: AuthService, private alertas: AlertController, private toastService: ToastService) {}

  get puedePrepararDesafiliacion(): boolean {
    const rol = this.auth.obtenerRolActual()?.rls_codigo;
    return rol === 'admin' || rol === 'asuss';
  }

  get puedeConsultarPlanillaAfiliacion(): boolean {
    const rol = this.auth.obtenerRolActual()?.rls_codigo;
    return rol === 'admin' || rol === 'recepcionista';
  }

  ngOnInit(): void {
    this.padron.listarActividadesCaeb().subscribe({
      next: actividades => {
        actividades.forEach(({ codigo, nombre }) => {
          const etiqueta = `${codigo} · ${nombre}`;
          this.actividadesCaeb.set(codigo, etiqueta);
        });
      },
      error: () => this.toastService.error('No se pudo cargar el catálogo CAEB-2022'),
    });
    this.cargarRubros();
    this.cargar();
  }

  cargarRubros(): void {
    this.errorRubros = false;
    this.padron.listarActividadesEconomicas().subscribe({
      next: actividades => {
        for (const { codigo, nombre } of actividades) {
          this.actividadesPatronales.set(codigo, `${codigo.padStart(3, '0')} · ${nombre}`);
        }
        this.rubrosCatalogados = Array.from(this.actividadesPatronales, ([valor, etiqueta]) => ({ valor, etiqueta }))
          .sort((a, b) => a.etiqueta.localeCompare(b.etiqueta, 'es'));
      },
      error: () => { this.errorRubros = true; },
    });
  }

  cargar(): void {
    if (this.cargando) return;
    this.cargando = true;
    this.errorCarga = false;
    this.padron.listarEmpresas().subscribe({
      next: lista => {
        this.empresas = lista;
        this.cargando = false;
        this.cargado = true;
        this.aplicarVista();
      },
      error: () => {
        this.cargando = false;
        this.errorCarga = true;
      }
    });
  }

  /** Trae la lista completa (si aún no se cargó) y muestra solo las 5 empresas más recientes por id. */
  verUltimas5(): void {
    this.modoUltimas = true;
    this.terminoBusqueda = '';
    this.cambiarPaginaEmpresas(1);
    if (this.cargado) {
      this.aplicarVista();
      return;
    }
    this.cargar();
  }

  filtrar(termino: string): void {
    this.modoUltimas = false;
    this.terminoBusqueda = termino;
    this.cambiarPaginaEmpresas(1);
    this.aplicarVista();
  }

  get empresasEnPagina(): Empresa[] {
    const inicio = (this.paginaEmpresas - 1) * this.empresasPorPagina;
    return this.filtradas.slice(inicio, inicio + this.empresasPorPagina);
  }

  cambiarPaginaEmpresas(pagina: number): void {
    this.paginaEmpresas = pagina;
    if (this.tablaEmpresas) this.tablaEmpresas.nativeElement.scrollTop = 0;
  }

  private aplicarVista(): void {
    const termino = this.terminoBusqueda.trim().toLowerCase();
    if (this.modoUltimas) {
      this.filtradas = [...this.empresas].sort((a, b) => b.mpr_id - a.mpr_id).slice(0, 5);
    } else if (!termino) {
      this.filtradas = this.empresas;
    } else {
      this.filtradas = this.empresas.filter(e =>
        e.mpr_razon_social.toLowerCase().includes(termino) ||
        e.mpr_nit.includes(termino) ||
        (e.mpr_numero_patronal?.toLowerCase().includes(termino) ?? false)
      );
    }

    const ultimaPagina = Math.max(1, Math.ceil(this.filtradas.length / this.empresasPorPagina));
    this.paginaEmpresas = Math.min(this.paginaEmpresas, ultimaPagina);
  }

  get estadosEmpresaEditables(): { valor: string; etiqueta: string }[] {
    return this.estadosEmpresa.filter(estado => estado.valor !== 'baja' || this.seleccionada?.mpr_estado === 'baja');
  }

  get requiereResolucionDesafiliacion(): boolean {
    return this.causalDesafiliacion === 'CAMBIO_ENTE_GESTOR';
  }

  abrirDesafiliacion(): void {
    this.causalDesafiliacion = '';
    this.resolucionDesafiliacion = '';
    this.mostrandoDesafiliacion = true;
  }

  async confirmarDesafiliacion(): Promise<void> {
    const empresa = this.seleccionada;
    const causal = this.causalDesafiliacion;
    const resolucion = this.resolucionDesafiliacion?.trim() ?? '';
    if (!empresa || empresa.mpr_estado === 'baja' || this.guardando || !causal ||
        (this.requiereResolucionDesafiliacion && !resolucion)) return;
    const alerta = await this.alertas.create({
      header: 'Confirmar desafiliación',
      message: `Se dará de baja el registro de ${empresa.mpr_razon_social}. Las afiliaciones de sus titulares y beneficiarios se tramitan por separado.`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Desafiliar empresa', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role } = await alerta.onDidDismiss();
    if (role !== 'confirm' || this.guardando || this.seleccionada !== empresa) return;

    this.guardando = true;
    this.padron.desafiliarEmpresa(empresa.mpr_id, causal, resolucion).subscribe({
      next: () => this.finalizarGuardado(resolucion
        ? 'Empresa desafiliada. Resolución ASUSS registrada.'
        : 'Empresa desafiliada por cierre.'),
      error: err => {
        this.guardando = false;
        this.toastService.error(err?.error?.error?.message ?? 'No se pudo desafiliar la empresa');
      },
    });
  }

  verDetalle(e: Empresa): void {
    this.seleccionada = e;
    this.montoLiquidado = '';
    this.referenciaLiquidacion = '';
    this.avisoTardio = null;
    this.errorAviso = '';
    this.padron.avisoCotizacion(e.mpr_id).subscribe({
      next: aviso => { if (this.seleccionada?.mpr_id === e.mpr_id) this.avisoTardio = aviso; },
      error: err => { if (err.status !== 403 && this.seleccionada?.mpr_id === e.mpr_id) this.errorAviso = 'No se pudo consultar el aviso de cotizaciones.'; },
    });
    this.mostrandoDesafiliacion = false;
    this.form = { ...e };
    this.vista = 'detalle';
  }
  montoLiquidado = '';
  referenciaLiquidacion = '';
  get liquidacionCompleta(): boolean {
    return /^\d{1,12}([.,]\d{1,2})?$/.test(this.montoLiquidado) && !!this.referenciaLiquidacion.trim();
  }
  avisoTardio: { tramites: number } | null = null;
  errorAviso = '';
  imprimirAviso(elemento: HTMLElement): void {
    imprimirDocumento('Aviso de presentación fuera de plazo', elemento.outerHTML, 'portrait');
  }
  correoAviso(empresa: Empresa, elemento: HTMLElement): void {
    const correo = empresa.mpr_correo_oficial?.trim();
    if (!correo) return;
    const asunto = 'INTEGRA · Aviso de cotizaciones por presentación fuera de plazo';
    window.location.href = 'mailto:' + encodeURIComponent(correo) + '?subject=' +
      encodeURIComponent(asunto) + '&body=' + encodeURIComponent(elemento.innerText);
  }

  abrirNuevo(): void {
    this.seleccionada = null;
    this.form = this.formVacio();
    this.vista = 'nuevo';
    this.actualizarPatronalPrevisto();
  }

  actualizarPatronalPrevisto(): void {
    const consulta = ++this.consultaPatronal;
    this.patronalPrevisto = '';
    this.estadoPatronal = '';
    const { mpr_sector: sector, mpr_regional_patronal: regional } = this.form;
    if (this.vista !== 'nuevo' || !sector || !regional) return;

    this.estadoPatronal = 'Calculando número patronal…';
    this.padron.previsualizarPatronal(sector, regional).subscribe({
      next: numero => {
        if (consulta !== this.consultaPatronal || this.vista !== 'nuevo') return;
        this.patronalPrevisto = numero;
        this.estadoPatronal = 'Número previsto. Se confirma al guardar.';
      },
      error: err => {
        if (consulta !== this.consultaPatronal || this.vista !== 'nuevo') return;
        this.estadoPatronal = err?.error?.error?.message ?? 'No se pudo calcular el número previsto.';
      },
    });
  }

  guardar(): void {
    if (this.guardando) return;
    if (!this.form.mpr_razon_social || !this.form.mpr_nit) {
      this.toastService.advertencia('Completa los campos requeridos');
      return;
    }
    if (!this.seleccionada && !this.form.mpr_regional_patronal) {
      this.toastService.advertencia('Selecciona la regional del número patronal');
      return;
    }
    // La licencia y el representante sólo se exigen al registrar: las empresas
    // cargadas antes de esta regla no los tienen y bloquearlas impediría
    // corregirles cualquier otro dato.
    if (!this.seleccionada && !this.form.mpr_fecha_emision_licencia) {
      this.toastService.advertencia('Indica la fecha de emisión de la licencia de funcionamiento');
      return;
    }
    if (!this.seleccionada && !(this.pideRepresentante && this.form.mpr_representante_legal?.trim()) &&
        !this.form.mpr_empleado_contacto?.trim()) {
      this.toastService.advertencia('Indica un representante legal o un empleado de contacto');
      return;
    }
    const celularOficial = this.form.mpr_celular_oficial?.trim();
    const correoOficial = this.form.mpr_correo_oficial?.trim();
    if ((!this.seleccionada || celularOficial) && !/^[0-9]{8}$/.test(celularOficial ?? '')) {
      this.toastService.advertencia('Indica un celular oficial de ocho dígitos');
      return;
    }
    if ((!this.seleccionada || correoOficial) && !correoValido(correoOficial ?? '')) {
      this.toastService.advertencia('Indica un correo electrónico oficial válido');
      return;
    }
    const correo = this.form.mpr_correo_representante?.trim();
    if (this.pideRepresentante && correo && !correoValido(correo)) {
      this.toastService.advertencia('Escribe un correo válido para el representante, como nombre@empresa.com');
      return;
    }
    const seprec = this.form.mpr_seprec?.trim();
    if (seprec && seprec !== this.seleccionada?.mpr_seprec?.trim() && !/^\d+\/\d{4}$/.test(seprec)) {
      this.toastService.advertencia('Escribe la matrícula SEPREC en formato 57653/2026');
      return;
    }
    this.guardando = true;
    if (this.seleccionada) {
      const cambios = { ...this.form };
      if (cambios.mpr_estado === this.seleccionada.mpr_estado) delete cambios.mpr_estado;
      if (!this.seleccionada.mpr_fecha_emision_licencia && !cambios.mpr_fecha_emision_licencia) {
        delete cambios.mpr_fecha_emision_licencia;
      }
      if (!this.seleccionada.mpr_representante_legal?.trim() && !cambios.mpr_representante_legal?.trim()) {
        delete cambios.mpr_representante_legal;
      }
      this.padron.actualizarEmpresa(this.seleccionada.mpr_id, cambios).subscribe({
        next: () => this.finalizarGuardado('Empresa actualizada correctamente'),
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo actualizar la empresa');
        }
      });
    } else {
      this.padron.crearEmpresa(this.form).subscribe({
        next: empresa => this.finalizarGuardado(empresa.mpr_numero_patronal
          ? `Empresa registrada. Número patronal: ${empresa.mpr_numero_patronal}`
          : 'Empresa registrada correctamente'),
        error: err => {
          this.guardando = false;
          this.toastService.error(err?.error?.error?.message ?? 'No se pudo registrar la empresa');
        }
      });
    }
  }
  private finalizarGuardado(mensaje: string): void {
    this.guardando = false;
    this.volver();
    this.cargar();
    this.toastService.exito(mensaje);
  }

  volver(): void {
    if (this.guardando) return;
    this.vista = 'listado';
    this.seleccionada = null;
  }

  hoy(): string {
    return new Date().toISOString().split('T')[0];
  }

  private formVacio(): Partial<Empresa> {
    return {
      mpr_razon_social: '', mpr_nit: '', mpr_tipo_empleador: 'PRIVADO', mpr_direccion: '',
      mpr_telefono: '', mpr_sector: 'SERVICIOS', mpr_fecha_afiliacion: this.hoy(), mpr_estado: 'alta',
      mpr_nro_resolucion_asuss: '', mpr_fecha_emision_licencia: '', mpr_representante_legal: '',
      mpr_telefono_representante: '', mpr_correo_representante: '', mpr_fecha_constitucion: '', mpr_seprec: ''
    };
  }
}
