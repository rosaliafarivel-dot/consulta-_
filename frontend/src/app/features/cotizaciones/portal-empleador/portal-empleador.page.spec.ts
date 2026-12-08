import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { EMPTY } from 'rxjs';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { EvolucionMoraComponent } from './evolucion-mora.component';
import { ValidacionPlanillasComponent } from './validacion-planillas.component';
import { SelectorPagadorComponent } from './selector-pagador.component';
import { PrevisualizacionMoraPortal, ResultadoMoraPortal } from '../../../core/models/liquidacion-portal.model';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { StorageService } from '../../../core/services/storage.service';
import { PortalEmpleadorPage, TrabajadorGrilla } from './portal-empleador.page';
import { PortalDocumentosPdfService } from './services/portal-documentos-pdf.service';
import jsPDF from 'jspdf';
import { datosPdfPortal, ExpedienteDocumentalPortal } from '../planillas/documentos-portal';
import { DocumentosEmitidosService } from '../../../core/services/documentos-emitidos.service';
import { ValidacionPlanillasService } from './validacion-planillas.service';
import { PortalTourService } from './portal-tour.service';

describe('PortalEmpleadorPage: presentación y continuidad del trámite', () => {
  let fixture: ComponentFixture<PortalEmpleadorPage>;
  let page: PortalEmpleadorPage;
  let element: HTMLElement;
  let consultar: jasmine.Spy;
  let verificar: jasmine.Spy;
  let presentar: jasmine.Spy;
  let storage: jasmine.SpyObj<StorageService>;
  let guia: jasmine.SpyObj<PortalTourService>;
  const resultado: ResultadoMoraPortal = {
    fechaPago: '2026-10-29', diasRetrasoMora: 29, esPeriodoEnMora: true,
    factorUfvMora: 1.00399832, aporteBaseMora: 400, aporteActualizadoMora: 401.5993,
    actualizacionMora: 1.6, interesMora: 3.23, multa10InteresMora: 0.32,
    cotizacionUltimaPlanilla: 400, cotizacionUltimaActualizada: 401.6,
    multa1PorcientoPlazoMora: 4.02, totalRecargosMora: 9.17, totalLiquidacionMora: 409.17
  };
  const respuesta = (): PrevisualizacionMoraPortal => ({
    fechaHoy: '2026-10-29', fechaPago: '2026-10-29', fechaObligacionFormal: '2026-09-30',
    fechaAnteriorPago: '2026-10-28', ufvHoy: null,
    ufvObligacion: { fecha: '2026-09-30', valor: 3.35141, fuente: 'BCB', url: '', verificadoEn: null },
    ufvPago: { fecha: '2026-10-28', valor: 3.36481, fuente: 'BCB', url: '', verificadoEn: null },
    ultimaFechaDisponible: '2026-10-28', faltantes: [], mensaje: '', resultado,
    puntos: [{ ...resultado, ufv: null, fechaUfv: '2026-10-28' }]
  });

  const trabajador = (): TrabajadorGrilla => ({
    nro: 1, ci: 'PRUEBA', apellidosNombres: 'Dependiente de prueba',
    paisNacionalidad: 'Bolivia', fechaNacimiento: '15/05/1990', sexo: 'V',
    cargo: 'Administrativo', tipoPersonal: 'PERMANENTE',
    fechaIngreso: '01/03/2020', horasDia: 8, diasPagados: 30,
    haberBasico: 4000, bonoAntiguedad: 0, bonoProduccion: 0, subsidioFrontera: 0,
    trabajoExtraordinario: 0, pagoDominical: 0, otrosBonos: 0, totalGanado: 4000,
    rcIva: 0, otrosDescuentos: 0
  });

  beforeEach(async () => {
    guia = jasmine.createSpyObj<PortalTourService>('PortalTourService', ['debeMostrarAutomaticamente', 'iniciarTour', 'destruirTour']);
    storage = jasmine.createSpyObj<StorageService>('StorageService', ['obtener', 'guardar']);
    storage.obtener.and.returnValue(null);
    storage.obtener.withArgs('portal_vista_identificacion').and.returnValue('expandida');
    consultar = jasmine.createSpy('previsualizarLiquidacionPortal').and.returnValue(of(respuesta()));
    verificar = jasmine.createSpy('verificarPeriodoPortal').and.callFake(() => of({ verificacion: `verificado-${page.mes}`, portal: fuenteDocumental() }));
    presentar = jasmine.createSpy('presentarPeriodosPortal').and.returnValue(throwError(() => ({ error: { error: { message: 'UFV no disponible' } } })));
    await TestBed.configureTestingModule({
      declarations: [PortalEmpleadorPage, EvolucionMoraComponent, ValidacionPlanillasComponent, SelectorPagadorComponent],
      imports: [CommonModule, FormsModule, HttpClientTestingModule, IonicModule.forRoot({ animated: false })],
      providers: [{ provide: TiempoRealPlanillasService, useValue: { observar: () => EMPTY } },
        { provide: PortalTourService, useValue: guia },
        { provide: Router, useValue: {} },
        { provide: StorageService, useValue: storage },
        { provide: CotizacionesService, useValue: {
          listarEmpresasDemoPortal: () => of([]),
          listarAccesosDemo: () => of([]),
          listarMisDeclaracionesPortal: () => of([]),
          obtenerHabilitacionConvenioPortal: () => of({ habilitado: false }),
          autogenerarPlanillaPortal: () => of({ trabajadores: [] }),
          previsualizarLiquidacionPortal: consultar,
          verificarPeriodoPortal: verificar,
          presentarPeriodosPortal: presentar,
          candidatosPagador: () => of([]),
          consultarPagador: () => of({ representante: null, trabajadores: [] })
        } }
      ]
    }).compileComponents();
    sessionStorage.removeItem('integra_portal_empleador');
    fixture = TestBed.createComponent(PortalEmpleadorPage);
    page = fixture.componentInstance;
    spyOnProperty(page, 'fechaMinimaPago', 'get').and.returnValue('2026-10-29');
    element = fixture.nativeElement;
    // Isolate presentation tests from stored sessions and real API calls.
    spyOn(page, 'ngOnInit').and.stub();
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.removeItem('integra_portal_empleador');
    fixture?.destroy();
  });

  it('recupera la planilla validada del periodo publico y conserva su referencia', () => {
    dashboard(); page.empresaActiva!.contextoEmpresa = 'PUBLICO'; page.gestion = 2026; page.mes = 1;
    const consulta = spyOn(TestBed.inject(ValidacionPlanillasService), 'periodo').and.returnValue(of({
      id: 'planilla-qa', version: 3, estado: 'VALIDADA', mensaje: '', trabajadores: [trabajador()],
    }));
    page.autogenerarPlanillaDigital();
    expect(consulta).toHaveBeenCalledOnceWith('2026-01');
    expect(page.trabajadoresGrilla[0].haberBasico).toBe(4000);
    expect(page.convalidacionActual?.version).toBe(3);
    expect(page.origenAutogeneracion).toBe('PLANILLA_CONVALIDADA');
  });
  it('no sustituye una planilla publica observada por datos del padron', () => {
    dashboard(); page.empresaActiva!.contextoEmpresa = 'PUBLICO';
    spyOn(TestBed.inject(ValidacionPlanillasService), 'periodo').and.returnValue(of({
      estado: 'OBSERVADA', mensaje: 'Resuelva las observaciones', trabajadores: [],
    }));
    page.autogenerarPlanillaDigital();
    expect(page.trabajadoresGrilla).toEqual([]);
    expect(page.convalidacionActual?.estado).toBe('OBSERVADA');
  });
  it('conserva el flujo privado sin consultar convalidaciones', () => {
    dashboard(); const consultar = spyOn(TestBed.inject(ValidacionPlanillasService), 'periodo');
    page.autogenerarPlanillaDigital(); expect(consultar).not.toHaveBeenCalled();
  });
  function dashboard(): void {
    page.empresaActiva = {
      emp_id: 1, id: 1, razonSocial: 'Empresa de prueba de interfaz',
      nit: 'PRUEBA', numeroPatronal: 'PRUEBA', contextoEmpresa: 'PRIVADO'
    };
    page.pantalla = 'dashboard';
    page.vistaDashboard = 'asistente';
    page.gestion = 2026; page.mes = 8; page.fechaPagoMora = '2026-10-29';
    page.trabajadoresGrilla = [trabajador()];
    page.recalcularEnVivo();
    fixture.detectChanges();
  }

  function fuenteDocumental(): ExpedienteDocumentalPortal['portal'] {
    return {
      empresa: { razonSocial: page.empresaActiva!.razonSocial, nit: 'QA', numeroPatronal: 'QA' },
      trabajadores: page.trabajadoresGrilla.map(t => ({ ...t, smnVigente: 3300, afp: t.afp ?? 0, liquidoPagable: t.liquidoPagable ?? 0,
        esMenorSmn: !!t.esMenorSmn, diferenciaSmn: t.diferenciaSmn ?? 0, aporteDiferencia10: t.aporteDiferencia10 ?? 0,
        aporteTotalTrabajador: t.aporteTotalTrabajador ?? 0 })),
      totales: { ...page.totalesGrilla, totalOtrosDesc: page.totalesGrilla.totalOtrosDescuentos },
      formulario: { seccionC: page.seccionC },
      liquidacion: { ...respuesta(), resultado,
        parametrosInstitucionales: { tasaInteresAnualMora: 0.0999, salarioCotizableUltimaPlanilla: 4000, gastosJudicialesMora: 0 } }
    };
  }

  function irALiquidacion(): void {
    if (page.pasoActual === 1) page.irAPaso(2);
    page.irAPaso(3);
  }

  function verificarPeriodo(): void {
    irALiquidacion();
    tick(300);
    page.irAPaso(4);
    page.verificarCot01();
  }

  it('aplica fondo blanco y texto negro a los formularios al imprimir, incluso con fondos activados', async () => {
    dashboard();
    page.liquidacionDisponible = true;
    page.imprimiendoHistorial = true;
    fixture.detectChanges();
    const impresion = element.querySelector<HTMLElement>('#seccionImpresionOficial')!;
    expect(impresion).not.toBeNull();
    // Dar al fixture un contenedor propio conectado al DOM: la limpieza de
    // raíces de TestBed/Ionic entre suites puede dejarlo desconectado.
    const contenedor = document.createElement('div');
    document.body.appendChild(contenedor);
    const hostImpresion = document.createElement('div');
    for (const attr of Array.from(element.attributes)) {
      hostImpresion.setAttribute(attr.name, attr.value);
    }
    hostImpresion.appendChild(impresion);
    contenedor.appendChild(hostImpresion);
    await fixture.whenStable();
    const reglas: CSSMediaRule[] = [];
    for (const hoja of Array.from(document.styleSheets)) {
      for (const regla of Array.from(hoja.cssRules)) {
        if (regla instanceof CSSMediaRule && regla.media.mediaText === 'print' && regla.cssText.includes('.print-only')) reglas.push(regla);
      }
    }
    expect(reglas.length).toBeGreaterThan(0);
    try {
      // Activar el bloque print durante la prueba permite verificar el resultado
      // de la cascada real, incluidos fondos y colores inline de la liquidación.
      reglas.forEach(regla => regla.media.mediaText = 'all');
      for (const nodo of [impresion, ...Array.from(impresion.querySelectorAll<HTMLElement>('th, td, h2, h3, h4, strong, small, span'))]) {
        const estilo = getComputedStyle(nodo);
        expect(estilo.backgroundColor).withContext(nodo.tagName).toBe('rgb(255, 255, 255)');
        expect(estilo.color).withContext(nodo.tagName).toBe('rgb(0, 0, 0)');
      }
    } finally {
      reglas.forEach(regla => regla.media.mediaText = 'print');
      contenedor.remove();
    }
  });

  it('incluye producción, frontera, extras, dominicales y otros bonos desglosados en las 26 columnas del PDF', () => {
    dashboard();
    page.trabajadoresGrilla = [{ ...trabajador(), haberBasico: 2500, bonoAntiguedad: 100,
      bonoProduccion: 200, subsidioFrontera: 50, trabajoExtraordinario: 150, pagoDominical: 25, otrosBonos: 75,
      rcIva: 10, otrosDescuentos: 20 }];
    page.recalcularEnVivo();
    const datos = datosPdfPortal({ codigo: 'NTC-QA', gestion: page.gestion, mes: page.mes,
      presentadaEn: '2026-10-29T14:00:00Z', portal: fuenteDocumental() });
    const t = datos.trabajadores[0];
    expect(t.bonoProduccion).toBe(200);
    expect(t.subsidioFrontera).toBe(50);
    expect(t.trabajoExtraordinario).toBe(150);
    expect(t.pagoDominical).toBe(25);
    expect(t.otrosBonos).toBe(75);
    expect(datos.totales.totalBonoProduccion).toBe(200);
    expect(datos.totales.totalOtrosBonos).toBe(75);
    expect(
      t.haberBasico + t.bonoAntiguedad + (t.bonoProduccion ?? 0) + (t.subsidioFrontera ?? 0) +
      (t.trabajoExtraordinario ?? 0) + (t.pagoDominical ?? 0) + t.otrosBonos
    ).toBe(t.totalGanado);
  });

  it('el PDF del historial conserva bonos, descuentos y nivelación de la nómina digital presentada', () => {
    dashboard();
    page.trabajadoresGrilla = [{ ...trabajador(), haberBasico: 2500, bonoAntiguedad: 100,
      bonoProduccion: 200, subsidioFrontera: 50, trabajoExtraordinario: 150, pagoDominical: 25, otrosBonos: 75,
      rcIva: 10, otrosDescuentos: 20 }];
    page.recalcularEnVivo();
    const t = page.trabajadoresGrilla[0];
    const datos = (page as any).construirDatosPdfDesdeHistorial({ codigoTramite: 'NTC-QA', periodoGestion: 2026, periodoMes: 10,
      detalles: [{ ciTrabajador: t.ci, haberBasico: t.haberBasico, totalGanado: t.totalGanado }],
      portalDatos: { trabajadores: [t], formulario: { representanteLegal: { nombre: 'REPRESENTANTE QA', ci: 'QA-1' } } } });
    expect(datos.trabajadores[0].bonoAntiguedad).toBe(100);
    expect(datos.trabajadores[0].bonoProduccion).toBe(200);
    expect(datos.trabajadores[0].otrosBonos).toBe(75);
    expect(datos.trabajadores[0].liquidoPagable).toBe(t.liquidoPagable);
    expect(datos.totales.totalBonoAntiguedad).toBe(100);
    expect(datos.totales.totalDiferenciaSmn).toBe(800);
    expect(datos.representanteLegal.nombre).toBe('REPRESENTANTE QA');
  });

  it('aplica nivelación SMN cuando Haber Básico < 3.300 aunque Total Ganado supere 3.300 por bonos', () => {
    dashboard();
    page.trabajadoresGrilla = [
      { ...trabajador(), haberBasico: 2500, bonoProduccion: 1000, totalGanado: 3500, tipoPersonal: 'PERMANENTE' },
      { ...trabajador(), ci: 'RENT-1', haberBasico: 2000, bonoProduccion: 0, totalGanado: 2000, tipoPersonal: 'RENTISTA' },
    ];
    page.pasoActual = 2;
    page.recalcularEnVivo();
    fixture.detectChanges();

    expect(page.trabajadoresBajoSmnLista.length).toBe(1);
    const nivelado = page.trabajadoresBajoSmnLista[0];
    expect(nivelado.haberBasico).toBe(2500);
    expect(nivelado.totalGanado).toBe(3500);
    expect(nivelado.aporteGeneral10).toBe(350);
    expect(nivelado.diferenciaSmn).toBe(800);
    expect(nivelado.aporteDiferencia10).toBe(80);
    expect(nivelado.aporteTotalTrabajador).toBe(430);
    expect(page.totalAporteEfectivoBajoSmn).toBe(430);
    // 350 + 80 (permanente nivelado) + 60 (rentista 3% sobre 2000 sin nivelación) = 490
    expect(page.totalesGrilla.totalConsolidadoAporte).toBe(490);

    const subtabla = element.querySelector('.subtabla-smn-container');
    expect(subtabla).not.toBeNull();
    expect(subtabla!.textContent).toContain('2,500.00');
    expect(subtabla!.textContent).toContain('3,500.00');
    expect(subtabla!.textContent).toContain('800.00');
    expect(subtabla!.textContent).toContain('430.00');
    expect(subtabla!.textContent).not.toContain('(10% SMN)');
  });

  for (const datos of ['{sesion incompleta', 'null', '{}', '{"token":"","empresa":{"id":1}}', '{"token":"qa","empresa":null}']) {
    it(`descarta una sesión patronal dañada o incompleta: ${datos}`, () => {
      sessionStorage.setItem('integra_portal_empleador', datos);
      (page.ngOnInit as jasmine.Spy).and.callThrough();
      expect(() => page.ngOnInit()).not.toThrow();
      expect(page.pantalla).toBe('login');
      expect(page.empresaActiva).toBeNull();
      expect(page.tokenPortal).toBeNull();
      expect(sessionStorage.getItem('integra_portal_empleador')).toBeNull();
    });
  }

  for (const debeCambiarPassword of [true, false]) {
    it(`restaura una sesión válida y respeta el cambio obligatorio: ${debeCambiarPassword}`, () => {
      const empresa = { id: 1, razonSocial: 'Empresa QA', debeCambiarPassword, contextoEmpresa: 'PUBLICO' };
      const datos = JSON.stringify({ token: 'token-patronal-qa', empresa: { ...empresa, contextoEmpresa: 'PRIVADO' } });
      Object.assign(TestBed.inject(CotizacionesService), { obtenerSesionPortal: () => of(empresa) });
      sessionStorage.setItem('integra_portal_empleador', datos);
      spyOn(page, 'cargarMisDeclaraciones');
      spyOn(page, 'cargarPeriodosSugeridos');
      spyOn(page, 'iniciarTiempoReal');
      spyOn(page, 'autogenerarPlanillaDigital');
      (page.ngOnInit as jasmine.Spy).and.callThrough();
      page.ngOnInit();
      expect(page.pantalla).toBe(debeCambiarPassword ? 'cambio-password' : 'dashboard');
      expect(page.empresaActiva).toEqual(jasmine.objectContaining(empresa));
      expect(page.tokenPortal).toBe('token-patronal-qa');
      expect(JSON.parse(sessionStorage.getItem('integra_portal_empleador')!).empresa.contextoEmpresa).toBe('PUBLICO');
      expect(page.cargarMisDeclaraciones).toHaveBeenCalledTimes(debeCambiarPassword ? 0 : 1);
    });
  }

  it('presenta los dos segmentos y distingue una empresa sin clasificación aplicable', () => {
    dashboard();
    const indicador = () => element.querySelector('.header-contexto-empresa')?.textContent?.trim();
    page.empresaActiva!.contextoEmpresa = null;
    fixture.detectChanges();
    expect(indicador()).toBe('REVISAR TIPO EN AFILIACIONES');
    page.empresaActiva!.contextoEmpresa = 'PUBLICO';
    fixture.detectChanges();
    expect(indicador()).toBe('EMPRESA PÚBLICA');
    page.empresaActiva!.contextoEmpresa = 'PRIVADO';
    page.vistaDashboard = 'historial';
    fixture.detectChanges();
    expect(indicador()).toBe('EMPRESA PRIVADA');
  });

  it('abre Notaría desde el inicio para ambos tipos de empresa', () => {
    dashboard();
    for (const tipo of ['PUBLICO', 'PRIVADO'] as const) {
      page.empresaActiva!.contextoEmpresa = tipo;
      page.abrirVistaDashboard('inicio');
      fixture.detectChanges();
      expect(element.querySelectorAll('.portal-home-option').length).toBe(2);
      element.querySelector<HTMLButtonElement>('.portal-home-notaria')!.click();
      fixture.detectChanges();
      expect(page.vistaDashboard).toBe('notaria');
      expect(element.querySelector('#portal-titulo-vista')?.textContent?.trim()).toBe('Notaría');
      expect(element.querySelector('.portal-notaria')?.textContent).toContain('No hay documentación disponible por el momento');
      expect(element.querySelector('.wizard-container')).toBeNull();
    }
  });

  it('mantiene el evento de acceso y el estado de carga', () => {
    const ingresar = spyOn(page, 'ingresarConCredenciales');
    const button = element.querySelector<HTMLButtonElement>('.btn-primary-hero')!;
    button.click();
    expect(ingresar).toHaveBeenCalledTimes(1);
    page.cargandoLogin = true;
    fixture.detectChanges();
    expect(button.disabled).toBeTrue();
    expect(button.querySelector('ion-spinner')).not.toBeNull();
  });

  it('envía únicamente el identificador escrito y requiere que esté presente', () => {
    const autenticarPortal = jasmine.createSpy('autenticarPortal').and.returnValue(EMPTY);
    Object.assign(TestBed.inject(CotizacionesService), { autenticarPortal });
    const alerta = spyOn(page, 'mostrarAlerta').and.resolveTo();
    page.passwordInput = 'ClaveFixture123!';
    page.patronalInput = '   ';
    page.ingresarConCredenciales();
    expect(alerta).toHaveBeenCalledWith('Dato Requerido', jasmine.any(String));
    expect(autenticarPortal).not.toHaveBeenCalled();

    page.patronalInput = ' 5010101001 ';
    page.ingresarConCredenciales();
    expect(autenticarPortal).toHaveBeenCalledOnceWith({ numeroPatronal: '5010101001', contrasena: 'ClaveFixture123!' });
  });

  it('no ofrece contraseñas universales ni envía un acceso con contraseña vacía', () => {
    const alerta = spyOn(page, 'mostrarAlerta').and.resolveTo();
    page.patronalInput = 'PATRONAL-QA'; page.passwordInput = '';
    page.ingresarConCredenciales();
    expect(alerta).toHaveBeenCalledWith('Contraseña requerida', jasmine.any(String));
    expect(element.querySelector('.demo-selector-box')).toBeNull();
    expect(page.cargandoLogin).toBeFalse();
  });

  it('usa la contraseña de la configuración local de la empresa QA seleccionada', async () => {
    const autenticarPortal = jasmine.createSpy('autenticarPortal').and.returnValue(EMPTY);
    Object.assign(TestBed.inject(CotizacionesService), { autenticarPortal });
    const claveFixture = 'Credencial simulado sin acceso';
    spyOn(window, 'fetch').and.resolveTo(new Response(JSON.stringify({ '900-01-9802': claveFixture })));
    await page.alternarAccesosDemo();
    fixture.detectChanges();
    const accesos = element.querySelectorAll<HTMLButtonElement>('.chip-demo');
    expect(accesos[0].textContent).toContain('900-01-9802');
    accesos[0].click();
    expect(autenticarPortal).toHaveBeenCalledOnceWith({
      numeroPatronal: '900-01-9802', contrasena: claveFixture,
    });
  });
  it('abre una sesión demo compartida con el patronal y sin enviar contraseña', async () => {
    const cuenta = { patronal: '900-01-0002', empresa: 'Demo compartida', nit: '1026111601' };
    const iniciarAccesoDemo = jasmine.createSpy('iniciarAccesoDemo').and.returnValue(EMPTY);
    Object.assign(TestBed.inject(CotizacionesService), { listarAccesosDemo: () => of([cuenta]), iniciarAccesoDemo });
    spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 404 }));
    await page.alternarAccesosDemo();
    fixture.detectChanges();

    element.querySelector<HTMLButtonElement>('.chip-demo')!.click();

    expect(iniciarAccesoDemo).toHaveBeenCalledOnceWith(cuenta.patronal);
    expect(page.passwordInput).toBe('');
  });
  it('no inventa una sesión ante un cambio de contraseña sin token confirmado', () => {
    page.empresaActiva = { id: 1, emp_id: 1, razonSocial: 'QA', nit: 'QA', numeroPatronal: 'QA' };
    page.pantalla = 'cambio-password'; page.passwordActual = 'AnteriorQA!'; page.passwordNuevo = page.passwordConfirmar = 'NuevaClaveQA!';
    Object.assign(TestBed.inject(CotizacionesService), { cambiarPasswordPortal: () => of({ ok: true, mensaje: 'Éxito' }) });
    spyOn(page, 'mostrarAlerta').and.resolveTo();
    page.cambiarContrasenaPatronal();
    expect(page.pantalla).toBe('cambio-password');
    expect(sessionStorage.getItem('integra_portal_empleador')).toBeNull();
    expect(page.cargandoCambioPassword).toBeFalse();
  });
  it('los parámetros institucionales de mora se muestran como solo lectura', fakeAsync(() => {
    dashboard(); irALiquidacion(); tick(400); fixture.detectChanges();
    const inputs = element.querySelectorAll<HTMLInputElement>('input[aria-label="Tasa anual institucional"], input[aria-label="Salario cotizable calculado por el servidor"]');
    expect(inputs.length).toBe(2); inputs.forEach(input => expect(input.readOnly).toBeTrue());
  }));

  it('muestra el logo oficial de la CSC y R.A. en la pantalla de login', () => {
    const brand = element.querySelector('.login-brand');
    const logo = element.querySelector<HTMLImageElement>('.login-brand img.login-brand-logo');
    const emblemaLogin = element.querySelector('.login-card .logo-box svg.brand-emblem-svg');
    expect(logo).not.toBeNull();
    expect(logo?.getAttribute('src')).toContain('assets/icon/logo-cscra.png');
    expect(brand?.textContent).not.toContain('INTEGRA');
    expect(emblemaLogin).not.toBeNull();
  });

  it('muestra el logotipo propio del Portal del Empleador en el encabezado del tablero', () => {
    dashboard();
    const headerBrand = element.querySelector('.portal-header .header-brand');
    const emblemaHeader = headerBrand?.querySelector('.brand-symbol svg.brand-emblem-svg');
    expect(emblemaHeader).not.toBeNull();
    expect(headerBrand?.textContent).toContain('PORTAL DEL EMPLEADOR');
    expect(headerBrand?.textContent).toContain('CAJA DE SALUD DE CAMINOS Y R.A.');
    expect(headerBrand?.textContent).not.toContain('INTEGRA');
    expect(element.querySelector('.portal-header .header-section')).toBeNull();
  });

  it('permite alternar entre modo claro y modo oscuro desde el botón de tema', () => {
    const botonTema = element.querySelector<HTMLButtonElement>('.login-theme-toggle');
    expect(botonTema).not.toBeNull();
    const estadoInicial = page.esModoOscuro;
    botonTema!.click();
    expect(page.esModoOscuro).toBe(!estadoInicial);
  });

  it('conserva los tres campos del cambio obligatorio y sus validaciones', () => {
    page.pantalla = 'cambio-password';
    fixture.detectChanges();
    expect(element.querySelectorAll('input[type="password"]').length).toBe(3);
    const alert = spyOn<any>(page, 'mostrarAlerta');
    page.passwordNuevo = 'corta';
    element.querySelector<HTMLButtonElement>('.btn-primary-hero')!.click();
    expect(alert).toHaveBeenCalled();
    expect(page.pantalla).toBe('cambio-password');
  });

  it('permite retroceder al login desde actualización de contraseña limpiando sesión y claves', () => {
    page.establecerSesion({
      token: 'tmp-token',
      empresa: { id: 1, razonSocial: 'Empresa Demo', nit: '1023456789', numeroPatronal: '730-01-0046', debeCambiarPassword: true },
    });
    page.patronalInput = '730-01-0046';
    page.passwordInput = '123456';
    page.passwordActual = '123456';
    page.passwordNuevo = 'NuevaClave123';
    page.passwordConfirmar = 'NuevaClave123';
    fixture.detectChanges();

    const backBtn = element.querySelector<HTMLButtonElement>('.btn-back-login');
    expect(backBtn).not.toBeNull();
    expect(backBtn?.textContent).toContain('Atrás');
    backBtn!.click();
    fixture.detectChanges();

    expect(page.pantalla).toBe('login');
    expect(sessionStorage.getItem('integra_portal_empleador')).toBeNull();
    expect(page.empresaActiva).toBeNull();
    expect(page.tokenPortal).toBeNull();
    expect(page.patronalInput).toBe('730-01-0046');
    expect(page.passwordInput).toBe('');
    expect(page.passwordActual).toBe('');
    expect(page.passwordNuevo).toBe('');
    expect(page.passwordConfirmar).toBe('');
  });

  it('muestra primero el menú de dos opciones al iniciar sesión sin llevar directo a Nueva declaración', () => {
    page.establecerSesion({
      token: 'ok-token',
      empresa: { id: 1, razonSocial: 'Empresa Demo', nit: '1023456789', numeroPatronal: '730-01-0046', debeCambiarPassword: false },
    });
    fixture.detectChanges();

    expect(page.pantalla).toBe('dashboard');
    expect(page.vistaDashboard).toBe('inicio');
    expect(element.querySelector('.portal-sidebar')).toBeNull();
    expect(element.querySelector('.wizard-container')).toBeNull();
    expect(element.querySelector('.history-container')).toBeNull();

    const opciones = Array.from(element.querySelectorAll<HTMLButtonElement>('.portal-home-option'));
    expect(opciones.length).toBe(2);
    expect(opciones.map((opcion) => opcion.querySelector('.portal-home-title')?.textContent?.trim()))
      .toEqual(['Nueva declaración', 'Mis declaraciones']);

    opciones[0].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('asistente');
    expect(element.querySelector('.portal-sidebar')).not.toBeNull();
    expect(element.querySelector('.wizard-container')).not.toBeNull();

    element.querySelector<HTMLButtonElement>('nav[aria-label="Gestión de cotizaciones"] > button')!.click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('inicio');
    expect(element.querySelector('.portal-sidebar')).toBeNull();

    element.querySelectorAll<HTMLButtonElement>('.portal-home-option')[1].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('historial');
    expect(element.querySelector('.history-container')).not.toBeNull();
  });

  it('recorre los primeros cuatro pasos, conserva la nómina y habilita el quinto tras verificar el COT-01', fakeAsync(() => {
    dashboard();
    const steps = element.querySelectorAll<HTMLButtonElement>('.step-item');
    expect(steps.length).toBe(5);
    expect(steps[4].disabled).toBeTrue();
    expect((page as any).generarReciboAportePaso4).toBeUndefined();
    expect((page as any).confirmarYReportarPagoPaso5).toBeUndefined();
    Array.from(steps).slice(0, 4).forEach((button, index) => {
      expect(button.tagName).toBe('BUTTON');
      button.click();
      tick(300);
      fixture.detectChanges();
      expect(page.pasoActual).toBe((index + 1) as 1 | 2 | 3 | 4);
      expect(button.getAttribute('aria-current')).toBe('step');
      expect(page.trabajadoresGrilla.length).toBe(1);
    });
    const cot01Logo = element.querySelector<HTMLImageElement>('.cot01-escudo');
    expect(cot01Logo?.tagName).toBe('IMG');
    expect(cot01Logo?.getAttribute('src')).toContain('assets/icon/logo-cscra.png');
    expect(element.querySelector('.cot01-sheet')).not.toBeNull();
    page.verificarCot01();
    fixture.detectChanges();
    expect(steps[4].disabled).toBeFalse();
    expect(steps[4].getAttribute('aria-current')).toBe('step');
  }));

  it('mantiene el bloqueo de liquidación cuando la nómina está vacía', () => {
    dashboard();
    page.trabajadoresGrilla = [];
    const alert = spyOn<any>(page, 'mostrarAlerta');
    page.irAPaso(2);
    fixture.detectChanges();
    element.querySelectorAll<HTMLButtonElement>('.step-item')[2].click();
    fixture.detectChanges();
    expect(page.pasoActual).toBe(2);
    expect(alert).toHaveBeenCalled();
  });

  it('comparte la vista de identificación y conserva la nómina al cambiar el ancho de las columnas fijas', () => {
    dashboard();
    page.trabajadoresGrilla[0].haberBasico = 2500;
    page.recalcularEnVivo();
    page.irAPaso(2);
    fixture.detectChanges();
    const trabajadorActual = page.trabajadoresGrilla[0];
    const aporte = page.totalesGrilla.totalConsolidadoAporte;
    const nomina = element.querySelector<HTMLElement>('#tabla-nomina')!;
    const smn = element.querySelector<HTMLElement>('#tabla-smn')!;
    const control = nomina.querySelector<HTMLButtonElement>('.identificacion-control')!;
    const fila = nomina.querySelector('tbody tr');
    const alerta = spyOn(page, 'mostrarAlerta').and.resolveTo();
    nomina.querySelector<HTMLButtonElement>('.identificacion-numero')!.click();
    fixture.detectChanges();
    expect(alerta).toHaveBeenCalledWith(jasmine.any(String), jasmine.stringMatching(/Dependiente de prueba.*\n.*PRUEBA/));

    const marcoNomina = nomina.parentElement!;
    const marcoSmn = smn.parentElement!;
    expect(marcoNomina.dataset['identificacion']).toBe('expandida');
    for (const modo of ['compacta', 'contraida', 'expandida']) {
      control.click();
      fixture.detectChanges();
      expect(marcoNomina.dataset['identificacion']).toBe(modo);
      expect(marcoSmn.dataset['identificacion']).toBe(modo);
      expect(storage.guardar).toHaveBeenCalledWith('portal_vista_identificacion', modo);
      expect(nomina.querySelector('tbody tr')).toBe(fila);
      expect(fila?.classList.contains('fila-seleccionada')).toBeTrue();
      expect(smn.querySelector('tbody tr.fila-seleccionada')).not.toBeNull();
    }
    expect(page.trabajadoresGrilla[0]).toBe(trabajadorActual);
    expect(page.totalesGrilla.totalConsolidadoAporte).toBe(aporte);
  });

  it('conserva cálculo reactivo, 24 columnas MinTrabajo + CSC, bloquea identidad y oculta alta/baja y carga Excel', async () => {
    dashboard();
    expect(element.querySelector('.excel-import-box')).toBeNull();
    page.irAPaso(2);
    fixture.detectChanges();
    await fixture.whenStable();
    const ciInput = element.querySelector<HTMLInputElement>('input[aria-label="CI del dependiente"]')!;
    const nombreInput = element.querySelector<HTMLInputElement>('input[aria-label="Nombre del dependiente"]')!;
    const paisInput = element.querySelector<HTMLInputElement>('input[aria-label="País de nacionalidad"]')!;
    const nacInput = element.querySelector<HTMLInputElement>('input[aria-label="Fecha de nacimiento"]')!;
    const cargoInput = element.querySelector<HTMLInputElement>('input[aria-label="Cargo del dependiente"]')!;
    expect(ciInput.readOnly).toBeTrue();
    expect(nombreInput.readOnly).toBeTrue();
    expect(paisInput.readOnly).toBeTrue();
    expect(nacInput.readOnly).toBeTrue();
    expect(cargoInput.readOnly).toBeFalse();
    expect(element.querySelector('select[aria-label="Tipo de personal"]')).not.toBeNull();

    const headers = Array.from(element.querySelectorAll('.header-cols th')).map((el) => el.textContent?.replace(/\s+/g, ' ').trim());
    expect(headers.length).toBe(26);
    expect(headers[0]).toBe('Nº');
    expect(headers[3]).toBe('País de nacionalidad');
    expect(headers[4]).toBe('Fecha de nacimiento');
    expect(headers[12]).toBe('(3) Bono de producción');
    expect(headers[13]).toBe('(4) Subsidio de frontera');
    expect(headers[14]).toBe('(5) Trabajo extraordinario y nocturno');
    expect(headers[15]).toBe('(6) Pago dominical y domingo trabajado');
    expect(headers[21]).toContain('(12) TOTAL DESCUENTOS');
    expect(headers[23]).toBe('(14) Firma');

    const input = element.querySelector<HTMLInputElement>('input[aria-label="Haber básico"]')!;
    input.value = '5000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    const bonoProdInput = element.querySelector<HTMLInputElement>('input[aria-label="Bono de producción"]')!;
    bonoProdInput.value = '500';
    bonoProdInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.trabajadoresGrilla[0].haberBasico).toBe(5000);
    expect(page.trabajadoresGrilla[0].bonoProduccion).toBe(500);
    expect(page.trabajadoresGrilla[0].totalGanado).toBe(5500);
    expect(page.totalesGrilla.totalBonoProduccion).toBe(500);
    expect(page.totalesGrilla.totalConsolidadoAporte).toBe(550);
    expect(element.querySelector('.btn-add-worker')).toBeNull();
    expect(element.querySelector('.btn-row-del')).toBeNull();
    expect(element.querySelector('.toolbar-afiliacion-note')).not.toBeNull();
  });

  it('abre y cierra la ayuda sin eliminar su texto ni ocultar campos', () => {
    dashboard();
    const details = element.querySelector<HTMLDetailsElement>('.card-title-group details')!;
    expect(details.open).toBeFalse();
    details.querySelector('summary')!.click();
    expect(details.open).toBeTrue();
    expect(details.textContent).toContain('Módulo de Afiliaciones de INTEGRA');
    details.querySelector('summary')!.click();
    expect(details.open).toBeFalse();
    expect(element.querySelector('.periodo-fallback-badge')).not.toBeNull();
  });

  it('abre manualmente la guía interactiva desde el menú lateral', fakeAsync(() => {
    dashboard();
    element.querySelector<HTMLButtonElement>('[data-tour="btn-guia-interactiva"]')!.click();
    tick();
    expect(guia.iniciarTour).toHaveBeenCalledWith(jasmine.objectContaining({ empresaKey: '1', manual: true }));
  }));

  it('cambia entre historial y asistente sin sección de plantilla Excel y diferencia menú lateral público y privado', () => {
    dashboard();
    expect(element.querySelector('.nav-resources')).toBeNull();
    let nav = element.querySelectorAll<HTMLButtonElement>('nav[aria-label="Gestión de cotizaciones"] > button');
    expect(nav.length).toBe(5);
    expect(Array.from(nav).map(b => b.textContent?.trim())).toEqual(['Inicio', 'Nueva declaración', 'Mis declaraciones', 'Notaría', 'Guía interactiva']);

    page.empresaActiva!.contextoEmpresa = 'PUBLICO';
    fixture.detectChanges();
    nav = element.querySelectorAll<HTMLButtonElement>('nav[aria-label="Gestión de cotizaciones"] > button');
    expect(nav.length).toBe(9);
    expect(Array.from(nav).map(b => b.textContent?.trim())).toEqual([
      'Inicio', 'Nueva declaración', 'Mis declaraciones', 'Validación de Planilla Salarial',
      'Notificaciones', 'Guía de usuario', 'Reglamento', 'Notaría', 'Guía interactiva',
    ]);
    nav[4].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('notificaciones');
    expect(element.querySelector('.portal-notaria-vacia')?.textContent).toContain('Notificaciones');

    nav[2].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('historial');
    expect(element.querySelector('.history-container')).not.toBeNull();
    expect(element.querySelectorAll('.history-container th').length).toBe(9);
    nav[1].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('asistente');
    expect(page.empresaActiva?.numeroPatronal).toBe('PRUEBA');
  });

  it('presenta los escenarios A, B/D y C de Convalidación de planillas y bloquea el avance público cuando no está validada', () => {
    dashboard();
    page.empresaActiva!.contextoEmpresa = 'PUBLICO';
    page.gestion = 2026;
    page.mes = 2;
    page.convalidaciones['2026-02'] = {
      estado: 'SIN_PLANILLA',
      mensaje: 'No existe una planilla salarial convalidada para el período seleccionado. Debe cargar y convalidar su planilla antes de continuar con la declaración.',
      trabajadores: [],
    };
    fixture.detectChanges();
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain(
      'No existe una planilla salarial convalidada para el período seleccionado. Debe cargar y convalidar su planilla antes de continuar con la declaración.'
    );
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain('Ir a Convalidación de planillas');
    expect(element.querySelector<HTMLButtonElement>('.step-actions .btn-primary')!.disabled).toBeTrue();

    page.convalidaciones['2026-02'] = {
      id: 'borrador-obs', version: 2, periodo: '2026-02', nombreArchivo: 'planilla-feb.xlsx',
      estado: 'OBSERVADA', mensaje: 'Resuelva las observaciones pendientes y vuelva a validar la planilla antes de continuar.',
      resumen: { declaradas: 2, validadas: 1, incorrectas: 1, omitidas: 0, duplicadas: 0, subsanadas: 0, observaciones: 1, avance: 50 },
      observaciones: [{ id: 'OBS-1', registroId: 'r1', hoja: 'Planilla', fila: 3, celda: 'E3', documento: '991100', nombre: 'Juan Perez', etiqueta: 'Haber básico', oficial: null, codigo: 'SALARIO_INVALIDO', detalle: 'El haber básico debe ser mayor a cero.', accion: 'Corrija el importe.', estado: 'PENDIENTE' }],
      trabajadores: [],
    };
    fixture.detectChanges();
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain('Subsanar observaciones');
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain('El haber básico debe ser mayor a cero.');
    expect(element.querySelector<HTMLButtonElement>('.step-actions .btn-primary')!.disabled).toBeTrue();

    page.convalidaciones['2026-02'] = {
      id: 'borrador-ok', version: 3, periodo: '2026-02', nombreArchivo: 'planilla-feb.xlsx',
      fechaConvalidacion: '2026-03-05T14:30:00Z', estado: 'VALIDADA', mensaje: '',
      trabajadores: [trabajador()],
    };
    page.trabajadoresGrilla = [trabajador()];
    page.recalcularEnVivo();
    fixture.detectChanges();
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain('planilla-feb.xlsx');
    expect(element.querySelector('.convalidacion-vinculo-card')?.textContent).toContain('Versión 3');
    const btnContinuar = element.querySelector<HTMLButtonElement>('.step-actions .btn-primary')!;
    expect(btnContinuar.disabled).toBeFalse();
    expect(btnContinuar.textContent).toContain('Continuar declaración');
  });

  it('muestra tarjeta destacada de declaración rechazada con Volver a declarar, fija el período y conserva el representante/pagador', () => {
    dashboard();
    page.vistaDashboard = 'historial';
    page.misDeclaraciones = [{
      codigoTramite: 'NTC-LP-26-000088',
      periodoGestion: 2026,
      periodoMes: 2,
      numeroEmpleados: 1,
      subtotalAporteGeneral: 400,
      subtotalAporteDiferenciaSmn: 0,
      totalAporteConsolidado: 400,
      estado: 'RECHAZADA',
      editableEnPortal: true,
      motivoRechazo: 'Diferencia en depósito bancario',
      decision: { tipo: 'RECHAZADA', fecha: '2026-03-10T15:00:00Z', motivo: 'Diferencia en depósito bancario' },
      documentosAfectados: [{ tipo: 'PAGO', nombre: 'Comprobante de pago', motivo: 'Importe no coincide' }],
      representantePagador: { tipo: 'OTRO', nombre: 'Pagador Conservado QA', documento: '774411', version: 1 },
      detalles: [],
    }];
    fixture.detectChanges();

    const card = element.querySelector('.declaracion-atencion-card.is-rechazada')!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('Rechazada');
    expect(card.textContent).toContain('Acción pendiente');
    expect(card.textContent).toContain('Diferencia en depósito bancario');
    expect(card.textContent).toContain('Comprobante de pago');
    const btnVolver = card.querySelector<HTMLButtonElement>('button')!;
    expect(btnVolver.textContent).toContain('Volver a declarar');
    btnVolver.click();
    fixture.detectChanges();

    expect(page.vistaDashboard).toBe('asistente');
    expect(page.contextoRectificacion).toEqual(jasmine.objectContaining({ gestion: 2026, mes: 2, estado: 'RECHAZADA', codigoAnterior: 'NTC-LP-26-000088' }));
    expect(page.pagadorAnteriorRectificacion).toEqual(jasmine.objectContaining({ nombre: 'Pagador Conservado QA', documento: '774411' }));
    expect(element.querySelector('.rectificacion-contexto-banner')?.textContent).toContain('NTC-LP-26-000088');
  });

  it('expone el estado del menú y conserva los tres documentos de impresión', () => {
    dashboard();
    const menu = element.querySelector<HTMLButtonElement>('.mobile-menu')!;
    menu.click();
    fixture.detectChanges();
    expect(menu.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('.portal-sidebar.mobile-open')).not.toBeNull();
    menu.click();
    fixture.detectChanges();
    expect(menu.getAttribute('aria-expanded')).toBe('false');
    const collapse = element.querySelector<HTMLButtonElement>('.collapse-menu')!;
    collapse.click();
    fixture.detectChanges();
    expect(element.querySelector('.menu-compacto')).not.toBeNull();
    expect(element.querySelector('#seccionImpresionOficial')).toBeNull();
    page.liquidacionDisponible = true;
    page.imprimiendoHistorial = true;
    fixture.detectChanges();
    expect(element.querySelectorAll('#seccionImpresionOficial .print-page').length).toBe(3);
    const pchLogos = element.querySelectorAll<HTMLImageElement>('#seccionImpresionOficial img.pch-escudo');
    expect(pchLogos.length).toBe(2);
    pchLogos.forEach((img) => expect(img.getAttribute('src')).toContain('assets/icon/logo-cscra.png'));
  });
  it('muestra UFV informativa y el mismo importe del servidor y del gráfico', fakeAsync(() => {
    dashboard(); irALiquidacion(); tick(300); fixture.detectChanges();
    expect(page.totalLiquidacionMora).toBe(resultado.totalLiquidacionMora);
    expect(page.previsualizacionMora!.puntos[0].totalLiquidacionMora).toBe(page.importeTotalACancelar);
    expect(element.querySelector('input[aria-label="UFV fecha obligación formal"]')).toBeNull();
    expect(element.querySelector('input[aria-label="UFV día anterior al pago"]')).toBeNull();
    expect(element.querySelector<HTMLImageElement>('img.msh-escudo')?.getAttribute('src')).toContain('assets/icon/logo-cscra.png');
    expect(element.querySelector('app-evolucion-mora svg')).not.toBeNull();
    expect(consultar.calls.mostRecent().args[0].ufvFechaObligacion).toBeUndefined();
  }));

  it('usa un único selector y sincroniza el resumen, la referencia de UFV y el extremo del gráfico', fakeAsync(() => {
    dashboard();
    const ufvHoy = { ...respuesta().ufvPago!, fecha: '2026-10-29', valor: 3.36901 };
    consultar.and.returnValue(of({ ...respuesta(), ufvHoy }));
    irALiquidacion();
    tick(300);
    fixture.detectChanges();
    const vista = element.querySelector('.step-liquidacion')!;
    const fecha = vista.querySelector<HTMLInputElement>('input[type=date]')!;
    expect(vista.querySelectorAll('input[type=date]').length).toBe(1);
    expect(vista.querySelector('input[type=range], app-evolucion-mora circle')).toBeNull();
    const valorHoy = vista.querySelector('.ufv-today-value')!.textContent;

    const consulta = new Subject<PrevisualizacionMoraPortal>();
    consultar.and.returnValue(consulta);
    fecha.value = '2026-10-30';
    fecha.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(vista.querySelector('.liquidacion-compacta, .liquidacion-detalle, app-evolucion-mora')).toBeNull();
    tick(300);
    expect(consultar.calls.mostRecent().args[0].fechaPago).toBe('2026-10-30');

    const ufvPago = { ...ufvHoy, valor: 3.36866 };
    const nuevo = { ...resultado, fechaPago: '2026-10-30', diasRetrasoMora: 30, totalRecargosMora: 10, totalLiquidacionMora: 410 };
    consulta.next({ ...respuesta(), fechaPago: nuevo.fechaPago, fechaAnteriorPago: ufvPago.fecha, ufvHoy, ufvPago, resultado: nuevo,
      puntos: [...respuesta().puntos, { ...nuevo, ufv: ufvPago, fechaUfv: ufvPago.fecha }] });
    consulta.complete();
    fixture.detectChanges();
    expect(page.importeTotalACancelar).toBe(410);
    expect(page.seccionD.totalRecargos.importe).toBe(10);
    expect(page.fechaAnteriorPagoMora).toBe('2026-10-29');
    expect(vista.querySelector('.ufv-today-value')?.textContent).toBe(valorHoy);
    expect(vista.querySelector('.fecha-ufv')?.textContent).toContain('29/10/2026');
    expect(vista.querySelector('.punto-final')).not.toBeNull();
    expect(vista.querySelector('.eje-x span:last-child')?.textContent).toContain('30/10/2026');
  }));

  it('conserva la referencia base y deja tramos separados si faltan UFV', () => {
    const grafico = TestBed.createComponent(EvolucionMoraComponent);
    grafico.componentRef.setInput('puntos', ['2026-10-25', '2026-10-26', '2026-10-28', '2026-10-29'].map((fechaPago, i) => ({
      ...resultado, fechaPago, totalLiquidacionMora: 405 + i, ufv: null, fechaUfv: ''
    })));
    grafico.componentRef.setInput('fechaPago', '2026-10-30');
    grafico.detectChanges();
    const vista: HTMLElement = grafico.nativeElement;
    expect(vista.querySelectorAll('path.total').length).toBe(2);
    expect(vista.querySelector('line.base')).not.toBeNull();
    expect(vista.querySelector('circle, input, .punto-final')).toBeNull();
    expect(vista.querySelector('.eje-x span:last-child')?.textContent).toContain('30/10/2026');
    expect(vista.querySelector('.nota')?.textContent).toContain('sin UFV oficial');
    grafico.destroy();
  });

  it('bloquea la confirmación para fechas sin publicación y conserva puntos históricos', fakeAsync(() => {
    dashboard();
    consultar.and.returnValue(of({ ...respuesta(), resultado: null, faltantes: ['2026-12-30'], mensaje: 'UFV todavía no disponible' }));
    irALiquidacion(); tick(300); fixture.detectChanges();
    expect(page.liquidacionDisponible).toBeFalse();
    expect(element.querySelector('[role="alert"]')!.textContent).toContain('UFV todavía no disponible');
    expect(element.querySelector('app-evolucion-mora svg')).not.toBeNull();
    const alerta = spyOn<any>(page, 'mostrarAlerta');
    page.irAPaso(4);
    expect(page.pasoActual).toBe(3);
    expect(alerta).toHaveBeenCalled();
  }));

  it('descarta la respuesta anterior cuando cambia la fecha', fakeAsync(() => {
    dashboard();
    const primera = new Subject<PrevisualizacionMoraPortal>();
    const segunda = new Subject<PrevisualizacionMoraPortal>();
    consultar.and.returnValues(primera, segunda);
    irALiquidacion(); tick(300);
    page.fechaPagoMora = '2026-10-30'; page.onFechaPagoMoraChange(); tick(300);
    segunda.next({ ...respuesta(), resultado: { ...resultado, totalLiquidacionMora: 410 } });
    primera.next(respuesta());
    expect(page.totalLiquidacionMora).toBe(410);
    expect(consultar.calls.mostRecent().args[0].fechaPago).toBe('2026-10-30');
    primera.complete(); segunda.complete();
  }));

  it('permite agregar el siguiente mes y retira los dependientes si se desmarca el primer pendiente', () => {
    dashboard();
    page.diagnosticoPeriodos = {
      empresaId: 1,
      fechaConsulta: '2026-11-12',
      mesActualCivil: { gestion: 2026, mes: 11, label: 'Noviembre 2026' },
      alDia: false,
      sinPendientes: false,
      tieneRechazos: false,
      enMoraCount: 2,
      pendientesCount: 1,
      rechazadasCount: 0,
      periodoSugerido: { gestion: 2026, mes: 8, estadoPeriodo: 'EN_MORA', label: 'Agosto 2026' },
      motivoSugerencia: 'MORA_MAS_ANTIGUA',
      mensajeResumen: 'Tiene 2 período(s) vencido(s). Por correlatividad, debe declarar primero Agosto 2026.',
      periodos: [
        {
          gestion: 2026, mes: 8, nombreMes: 'Agosto', label: 'Agosto 2026',
          estadoPeriodo: 'EN_MORA', estadoPlanilla: null, estadoMatriz: 'EN_MORA',
          fechaLimite: '2026-09-30', diasVencidos: 43, codigoTramite: null, motivoRechazo: null,
          habilitado: true, esSugerido: true, motivoBloqueo: null
        },
        {
          gestion: 2026, mes: 9, nombreMes: 'Septiembre', label: 'Septiembre 2026',
          estadoPeriodo: 'EN_MORA', estadoPlanilla: null, estadoMatriz: 'EN_MORA',
          fechaLimite: '2026-10-31', diasVencidos: 12, codigoTramite: null, motivoRechazo: null,
          habilitado: false, esSugerido: false, motivoBloqueo: 'Correlatividad obligatoria: declare primero Agosto 2026.'
        }
      ]
    };
    page.seleccionarPeriodoGuiado(page.diagnosticoPeriodos.periodos[0]);
    fixture.detectChanges();

    expect(element.querySelector('.periodo-diagnostico-panel.is-mora')?.textContent).toContain('Agosto 2026');
    const cards = element.querySelectorAll<HTMLButtonElement>('.periodo-card');
    expect(cards.length).toBe(2);
    expect(cards[0].classList.contains('selected')).toBeTrue();
    expect(cards[1].classList.contains('locked')).toBeFalse();

    cards[1].click();
    fixture.detectChanges();
    expect(cards[1].getAttribute('aria-pressed')).toBe('true');
    expect(page.periodosSeleccionados.map(p => p.mes)).toEqual([8, 9]);
    expect(page.mes).toBe(8);
    cards[0].click();
    fixture.detectChanges();
    expect(cards[1].classList.contains('locked')).toBeTrue();
    expect(page.periodosSeleccionados).toEqual([]);
  });

  it('muestra estado al día sin pendientes y deshabilita avanzar a nómina', () => {
    dashboard();
    page.diagnosticoPeriodos = {
      empresaId: 1,
      fechaConsulta: '2026-11-12',
      mesActualCivil: { gestion: 2026, mes: 11, label: 'Noviembre 2026' },
      alDia: true,
      sinPendientes: true,
      tieneRechazos: false,
      enMoraCount: 0,
      pendientesCount: 0,
      rechazadasCount: 0,
      periodoSugerido: null,
      motivoSugerencia: 'AL_DIA_SIN_PENDIENTES',
      mensajeResumen: 'Su empresa está al día hasta Noviembre 2026. No tiene declaraciones pendientes.',
      periodos: []
    };
    fixture.detectChanges();

    const btnContinuar = element.querySelector<HTMLButtonElement>('.step-actions .btn-primary')!;
    expect(btnContinuar.disabled).toBeTrue();
    expect(btnContinuar.textContent).toContain('Sin períodos pendientes');
  });

  it('muestra declaraciones observadas con su motivo y permite corregir desde Mis declaraciones', () => {
    dashboard();
    page.vistaDashboard = 'historial';
    page.misDeclaraciones = [
      {
        codigoTramite: 'CUT-2026-09-1234',
        periodoGestion: 2026,
        periodoMes: 9,
        numeroEmpleados: 3,
        subtotalAporteGeneral: 1000,
        subtotalAporteDiferenciaSmn: 0,
        totalAporteConsolidado: 1000,
        estado: 'OBSERVADA',
        motivoRechazo: 'Falta sello bancario en boleta de depósito.',
        editableEnPortal: true
      }
    ];
    fixture.detectChanges();

    expect(element.querySelector('.history-container .rechazo-nota')?.textContent).toContain('Falta sello bancario');
    const btnEditar = element.querySelector<HTMLButtonElement>('button[aria-label="Subsanar observaciones"]')!;
    expect(btnEditar).not.toBeNull();
    btnEditar.click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('asistente');
    expect(page.gestion).toBe(2026);
    expect(page.mes).toBe(9);
  });

  it('mantiene la revisión si el servidor rechaza la presentación', fakeAsync(() => {
    dashboard();
    verificarPeriodo();
    page.conformidad = true;
    page.pagadorPresentacion = { tipo: 'OTRO', nombre: 'Persona QA', documento: '12345' };
    page.declararPlanilla();
    expect(page.pasoActual).toBe(5);
    expect(page.declaracionFinalizada).toBeNull();
    expect(page.errorPresentacion).toBe('UFV no disponible');
    expect(page.puedeEmitirDocumentos()).toBeFalse();
  }));

  it('previsualiza documentos antes de la conformidad y habilita descargas al confirmar el CUT', fakeAsync(() => {
    dashboard();
    irALiquidacion();
    tick(300);
    page.irAPaso(4);
    page.irAPaso(5);
    expect(page.pasoActual).toBe(4);
    page.verificarCot01();
    fixture.detectChanges();
    expect(element.querySelector('#titulo-revision-portal')?.textContent).toContain('PASO 5 — REVISIÓN E IMPRESIÓN');
    expect(element.querySelector('.cot01-sheet-wrapper')).toBeNull();
    expect(element.querySelector('.cut-success-view')).toBeNull();
    expect(element.querySelector<HTMLButtonElement>('.revision-periodo .btn-preview-pdf')?.disabled).toBeFalse();
    expect(element.querySelector<HTMLButtonElement>('.revision-periodo .btn-print-pdf')?.disabled).toBeTrue();
    expect(element.querySelector<HTMLButtonElement>('.revision-periodo .btn-download-pdf')?.disabled).toBeTrue();
    page.declararPlanilla();
    expect(presentar).not.toHaveBeenCalled();

    const pdf = TestBed.inject(PortalDocumentosPdfService);
    const borrador = new jsPDF();
    const previsualizar = spyOn(pdf, 'construirDocumento').and.resolveTo({ doc: borrador, nombreArchivo: 'Planilla_QA.pdf' });
    element.querySelector<HTMLButtonElement>('.revision-periodo .btn-preview-pdf')!.click();
    tick();
    fixture.detectChanges();
    expect(previsualizar).toHaveBeenCalledWith('PLANILLA_SUELDOS', jasmine.objectContaining({ mes: 8 }));
    expect(borrador.output()).toContain('BORRADOR');
    expect(element.querySelector<HTMLButtonElement>('.pdf-preview-header .btn-download-pdf')?.disabled).toBeTrue();
    page.cerrarPrevisualizacionPdf();
    const emisor = TestBed.inject(DocumentosEmitidosService);
    const blob = new Blob(['%PDF- registrado'], { type: 'application/pdf' });
    const emitir = spyOn(emisor, 'portal').and.returnValue(of(new HttpResponse({
      body: blob, headers: new HttpHeaders({ 'X-Documento-UUID': 'registro-qa' }),
    })));
    const descargar = spyOn(emisor, 'descargar');
    presentar.and.returnValue(of([{ ...fuenteDocumental(), periodoGestion: 2026, periodoMes: 8,
      codigoTramite: 'NTC-LP-26-000099', presentadaEn: '2026-10-29T14:00:00Z' }]));
    page.conformidad = true;
    page.pagadorPresentacion = { tipo: 'OTRO', nombre: 'Persona QA', documento: '12345' };
    page.declararPlanilla();
    fixture.detectChanges();
    expect(element.querySelector('.cut-success-view')?.textContent).toContain('Edificio Gaby, Av. 6 de Agosto');
    expect(element.querySelectorAll('.revision-periodo .pdf-download-item').length).toBe(3);
    const botones = element.querySelectorAll<HTMLButtonElement>('.revision-periodo .btn-download-pdf');
    botones[2].click();
    tick();
    expect(emitir).toHaveBeenCalledWith('NTC-LP-26-000099', 'COT_01');
    expect(descargar).toHaveBeenCalledWith(blob, 'COT_01.pdf');
  }));

  it('repite los pasos de cada mes y conserva los documentos del mes que no se corrige', fakeAsync(() => {
    dashboard();
    page.periodosSeleccionados = [{ gestion: 2026, mes: 8 }, { gestion: 2026, mes: 9 }];
    verificarPeriodo();
    expect(page.pasoActual).toBe(2);
    expect(page.mes).toBe(9);
    expect(page.periodosCompletados).toBe(1);
    page.irAPaso(5);
    expect(page.pasoActual).toBe(2);
    page.irAPaso(3);
    expect(page.pasoActual).toBe(2);

    page.trabajadoresGrilla = [{ ...trabajador(), ci: 'SEGUNDO', haberBasico: 4400 }];
    verificarPeriodo();
    expect(verificar.calls.mostRecent().args[3]).toEqual(['verificado-8']);
    expect(page.pasoActual).toBe(5);
    expect(page.liquidacionConjunta?.nombreArchivo).toContain('2026-08_2026-09');
    expect(page.documentosRevision.map(d => d.trabajadores[0].ci)).toEqual(['PRUEBA', 'SEGUNDO']);
    expect(page.documentosDelPeriodo(page.documentosRevision[0]).map(d => d.tipo)).toEqual(['PLANILLA_SUELDOS', 'COT_01']);
    const segundaRevision = page.periodosSeleccionados[1].revision;
    page.conformidad = true;
    page.corregirPeriodo(page.periodosSeleccionados[0]);
    expect(page.conformidad).toBeFalse();
    expect(page.revisionHabilitada).toBeFalse();
    expect(page.trabajadoresGrilla[0].haberBasico).toBe(4000);
    page.trabajadoresGrilla[0].haberBasico = 4300;
    verificarPeriodo();
    expect(page.pasoActual).toBe(5);
    expect(page.periodosSeleccionados[1].revision).toBe(segundaRevision);
    expect(page.documentosRevision.map(d => d.trabajadores[0].haberBasico)).toEqual([4300, 4400]);
  }));

  it('renderiza una sola liquidación con los períodos cronológicos y el total de los importes oficiales', async () => {
    dashboard();
    const portal = fuenteDocumental();
    const datos = datosPdfPortal({ codigo: 'NTC-QA', gestion: 2025, mes: 12, presentadaEn: '2026-10-29T14:00:00Z', portal });
    datos.grupo = { id: 'operacion-qa', periodos: [
      { gestion: 2025, mes: 12, salarioCotizable: 4000, liquidacion: portal.liquidacion },
      { gestion: 2026, mes: 1, salarioCotizable: 4000, liquidacion: portal.liquidacion },
      { gestion: 2026, mes: 2, salarioCotizable: 4000, liquidacion: portal.liquidacion },
    ] };
    const pdf = TestBed.inject(PortalDocumentosPdfService);
    spyOn<any>(pdf, 'obtenerLogoCscra').and.resolveTo(null);
    const { doc, nombreArchivo } = await pdf.construirDocumento('LIQUIDACION_MORA', datos);
    const contenido = doc.output();
    expect(nombreArchivo).toBe('Liquidacion_Devengados_2025-12_2026-01_2026-02.pdf');
    expect(contenido).toContain('2025-12, 2026-01, 2026-02');
    expect(contenido.indexOf('(DICIEMBRE)')).toBeLessThan(contenido.indexOf('(ENERO)'));
    expect(contenido.indexOf('(ENERO)')).toBeLessThan(contenido.indexOf('(FEBRERO)'));
    expect(contenido).toContain('1,227.51');
    expect(contenido).toContain('operacion-qa');
  });

  it('permite imprimir y descargar documentos presentados desde Mis declaraciones', () => {
    dashboard();
    page.vistaDashboard = 'historial';
    for (const estado of ['PRESENTADA', 'PENDIENTE', 'BORRADOR', 'APROBADA']) {
      expect(page.puedeDescargarDocumentosHistorial({ estado })).toBeTrue();
    }
    expect(page.puedeDescargarDocumentosHistorial({ estado: 'RECHAZADA' })).toBeFalse();
    page.misDeclaraciones = [
      {
        id: 55,
        codigoTramite: 'NTC-LP-26-000055',
        periodoGestion: 2026,
        periodoMes: 7,
        numeroEmpleados: 1,
        subtotalAporteGeneral: 400,
        subtotalAporteDiferenciaSmn: 0,
        totalAporteConsolidado: 400,
        estado: 'PRESENTADA',
        estadoDescripcion: 'Presentada · Pendiente de revisión',
        motivoRechazo: 'todo okey',
        editableEnPortal: false,
        detalles: [
          {
            ciTrabajador: '123456 LP',
            nombreTrabajador: 'Dependiente de prueba',
            cargo: 'Técnico',
            haberBasico: 4000,
            totalGanado: 4000,
            esMenorSmn: false,
            diferenciaSmn: 0,
            aporteDiferencia10: 0,
            aporteTotalTrabajador: 400,
            observacion: 'Días: 30 | Sexo: V',
          },
        ],
      },
    ];
    fixture.detectChanges();

    expect(element.querySelector('.history-container .status-badge')?.textContent?.trim()).toBe('Presentada');
    expect(element.querySelector('.history-container')?.textContent).not.toContain('todo okey');
    const btnPdf = element.querySelector<HTMLButtonElement>('.history-container .btn-table-pdf')!;
    expect(btnPdf).not.toBeNull();
    expect(btnPdf.textContent?.trim()).toBe('Ver e imprimir documentos');
    expect(btnPdf.getAttribute('aria-expanded')).toBe('false');
    btnPdf.click();
    fixture.detectChanges();

    const panel = element.querySelector('.history-docs-panel')!;
    expect(panel).not.toBeNull();
    expect(panel.textContent).toContain('NTC-LP-26-000055');
    expect(panel.textContent).toContain('Imprimir paquete PDF');
    expect(btnPdf.getAttribute('aria-expanded')).toBe('true');
    const items = panel.querySelectorAll('.pdf-download-item');
    expect(items.length).toBe(2);
    expect(items[0].querySelector('.btn-preview-pdf')?.textContent?.trim()).toBe('Ver borrador');
    expect(items[0].querySelector('.btn-print-pdf')).not.toBeNull();
    expect(items[0].querySelector('.btn-download-pdf')?.textContent?.trim()).toBe('Descargar PDF');
  });

  it('usa el último día calendario del mes siguiente como fecha de obligación formal sin retroceder fines de semana', () => {
    expect(page.calcularUltimoDiaMesSiguiente(2026, 9)).toBe('2026-10-31'); // Sábado
    expect(page.calcularUltimoDiaMesSiguiente(2026, 1)).toBe('2026-02-28'); // Sábado
    expect(page.calcularUltimoDiaMesSiguiente(2024, 1)).toBe('2024-02-29'); // Bisiesto
    expect(page.calcularUltimoDiaMesSiguiente(2026, 12)).toBe('2027-01-31'); // Domingo

    dashboard();
    page.gestion = 2026;
    page.mes = 9;
    page.fechaPagoMora = '2026-10-31';
    page.inicializarHojaMora();
    expect(page.fechaObligacionFormalMora).toBe('2026-10-31');
    expect(page.diasRetrasoMora).toBe(0);
    expect(page.esPeriodoEnMora).toBeFalse();

    page.fechaPagoMora = '2026-11-01';
    page.onFechaPagoMoraChange();
    expect(page.diasRetrasoMora).toBe(1);
    expect(page.esPeriodoEnMora).toBeTrue();
  });

  it('oculta Evolución de la cotización y mora cuando está dentro del plazo legal y muestra N.º NTC y TIPO DE EMPRESA en Paso 4', fakeAsync(() => {
    dashboard();
    page.empresaActiva!.tipoEmpleador = 'PRIVADO';
    page.codigoTramitePreliminar = 'NTC-LP-26-000005';
    irALiquidacion();
    tick(300);

    page.esPeriodoEnMora = false;
    fixture.detectChanges();
    expect(element.querySelector('app-evolucion-mora')).toBeNull();
    expect(element.querySelector('.ufv-today-value')).not.toBeNull();

    page.esPeriodoEnMora = true;
    fixture.detectChanges();
    expect(element.querySelector('app-evolucion-mora')).not.toBeNull();

    page.irAPaso(4);
    fixture.detectChanges();
    const nroVal = element.querySelector('.cot01-cut-number .nro-val')!;
    expect(nroVal.textContent?.trim()).toBe('NTC-LP-26-000005');
    const seccionA = element.querySelector('.cot01-table-meta')!;
    expect(seccionA.textContent).toContain('TIPO DE EMPRESA:');
    expect(seccionA.textContent).toContain('PRIVADA');
  }));

  it('muestra la etiqueta Aplica SMN debajo de (1) Haber básico y no en (8) TOTAL GANADO cuando HB < 3300 aunque TG >= 3300', () => {
    dashboard();
    page.trabajadoresGrilla = [
      { ...trabajador(), haberBasico: 2500, otrosBonos: 1000, tipoPersonal: 'PERMANENTE' }
    ];
    page.recalcularEnVivo();
    page.irAPaso(2);
    fixture.detectChanges();

    const celdaHaber = element.querySelector('.grid-table:not(.sub-table) tbody td.cell-haber-basico')!;
    const celdaTotalGanado = element.querySelector('.grid-table:not(.sub-table) tbody td.col-highlight')!;
    expect(celdaHaber).not.toBeNull();
    expect(celdaHaber.querySelector('input.input-alerta-smn')).not.toBeNull();
    expect(celdaHaber.querySelector('.badge-sub-smn')?.textContent?.trim()).toBe('Aplica SMN');
    expect(celdaTotalGanado.querySelector('.badge-sub-smn')).toBeNull();
    expect(celdaTotalGanado.textContent).toContain('3,500.00');

    const subtabla = element.querySelector('table.sub-table')!;
    expect(subtabla).not.toBeNull();
    const encabezados = Array.from(subtabla.querySelectorAll('thead th')).map(th => th.textContent?.trim() || '');
    expect(encabezados.some(h => h.startsWith('Total Bonos'))).toBeTrue();
    expect(encabezados.some(h => h.startsWith('Aporte 10% Bonos'))).toBeTrue();
    expect(encabezados.some(h => h.includes('10% HB + 10% Bonos + 10% Niv.'))).toBeTrue();

    const celdasFila = Array.from(subtabla.querySelectorAll('tbody tr td')).map(td => td.textContent?.trim());
    expect(celdasFila).toEqual([
      '1', 'PRUEBA', 'Dependiente de prueba', 'Administrativo',
      'Bs 2,500.00', 'Bs 1,000.00', 'Bs 3,500.00', 'Bs 3,300.00',
      'Bs 800.00', 'Bs 100.00', 'Bs 80.00', 'Bs 430.00'
    ]);
    const celdaTotalEfectivo = subtabla.querySelector('tbody tr td.col-csc') as HTMLElement;
    expect(celdaTotalEfectivo.title).toContain('10% HB');
    expect(celdaTotalEfectivo.title).toContain('10% Bonos');
    expect(celdaTotalEfectivo.title).toContain('10% Nivelación');
    expect(page.totalBonosBajoSmn).toBe(1000);
    expect(page.totalAporteBonos10BajoSmn).toBe(100);
  });

  it('muestra Validar planilla salarial solo para empresas PUBLICO y la oculta en empresas PRIVADO o sin segmentar', () => {
    page.pantalla = 'dashboard';
    page.vistaDashboard = 'inicio';
    page.empresaActiva = {
      id: 10,
      razonSocial: 'Constructora Privada S.R.L.',
      nit: '10203040',
      numeroPatronal: '410-01-0010',
      tipoEmpleador: 'PRIVADO',
      contextoEmpresa: 'PRIVADO'
    };
    fixture.detectChanges();

    expect(page.esEmpresaPublica).toBeFalse();
    expect(page.opcionesMenuSuperior).not.toContain('validacion');
    expect(element.querySelector('.portal-home-validacion')).toBeNull();

    page.abrirVistaDashboard('validacion');
    expect(page.vistaDashboard).toBe('inicio');

    page.vistaDashboard = 'historial';
    fixture.detectChanges();
    expect(element.querySelector('app-validacion-planillas')).toBeNull();

    page.empresaActiva = {
      ...page.empresaActiva,
      razonSocial: 'Entidad Pública Estatal',
      tipoEmpleador: 'PUBLICO',
      contextoEmpresa: 'PUBLICO'
    };
    page.vistaDashboard = 'inicio';
    fixture.detectChanges();

    expect(page.esEmpresaPublica).toBeTrue();
    expect(page.opcionesMenuSuperior).toContain('validacion');
    expect(element.querySelector('.portal-home-validacion')).not.toBeNull();
  });

});
