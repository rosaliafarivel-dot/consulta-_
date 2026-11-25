import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { EMPTY } from 'rxjs';
import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { EvolucionMoraComponent } from './evolucion-mora.component';
import { PrevisualizacionMoraPortal, ResultadoMoraPortal } from '../../../core/models/liquidacion-portal.model';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PortalEmpleadorPage, TrabajadorGrilla } from './portal-empleador.page';
import { PortalDocumentosPdfService } from './services/portal-documentos-pdf.service';

describe('PortalEmpleadorPage: presentación y continuidad del trámite', () => {
  let fixture: ComponentFixture<PortalEmpleadorPage>;
  let page: PortalEmpleadorPage;
  let element: HTMLElement;
  let consultar: jasmine.Spy;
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
    consultar = jasmine.createSpy('previsualizarLiquidacionPortal').and.returnValue(of(respuesta()));
    await TestBed.configureTestingModule({
      declarations: [PortalEmpleadorPage, EvolucionMoraComponent],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ animated: false })],
      providers: [{ provide: TiempoRealPlanillasService, useValue: { observar: () => EMPTY } },
        { provide: Router, useValue: {} },
        { provide: CotizacionesService, useValue: {
          listarEmpresasDemoPortal: () => of([]),
          listarMisDeclaracionesPortal: () => of([]),
          autogenerarPlanillaPortal: () => of({ trabajadores: [] }),
          previsualizarLiquidacionPortal: consultar,
          declararEnLineaPortal: () => throwError(() => ({ error: { error: { message: 'UFV no disponible' } } }))
        } }
      ]
    }).compileComponents();
    sessionStorage.removeItem('integra_portal_empleador');
    fixture = TestBed.createComponent(PortalEmpleadorPage);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    // Isolate presentation tests from stored sessions and real API calls.
    spyOn(page, 'ngOnInit').and.stub();
    fixture.detectChanges();
  });

  afterEach(() => {
    sessionStorage.removeItem('integra_portal_empleador');
    fixture?.destroy();
  });

  function dashboard(): void {
    page.empresaActiva = {
      emp_id: 1, id: 1, razonSocial: 'Empresa de prueba de interfaz',
      nit: 'PRUEBA', numeroPatronal: 'PRUEBA'
    };
    page.pantalla = 'dashboard';
    page.vistaDashboard = 'asistente';
    page.gestion = 2026; page.mes = 8; page.fechaPagoMora = '2026-10-29';
    page.trabajadoresGrilla = [trabajador()];
    page.recalcularEnVivo();
    fixture.detectChanges();
  }

  it('aplica fondo blanco y texto negro a los formularios al imprimir, incluso con fondos activados', () => {
    dashboard();
    page.liquidacionDisponible = true;
    fixture.detectChanges();
    const impresion = element.querySelector<HTMLElement>('#seccionImpresionOficial')!;
    expect(impresion).not.toBeNull();
    // Dar al fixture un contenedor propio conectado al DOM: la limpieza de
    // raíces de TestBed/Ionic entre suites puede dejarlo desconectado.
    const contenedor = document.createElement('div');
    document.body.appendChild(contenedor);
    contenedor.appendChild(element);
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
    const datos = (page as any).construirDatosPdfActual();
    const t = datos.trabajadores[0];
    expect(t.bonoProduccion).toBe(200);
    expect(t.subsidioFrontera).toBe(50);
    expect(t.trabajoExtraordinario).toBe(150);
    expect(t.pagoDominical).toBe(25);
    expect(t.otrosBonos).toBe(75);
    expect(datos.totales.totalBonoProduccion).toBe(200);
    expect(datos.totales.totalOtrosBonos).toBe(75);
    expect(
      t.haberBasico + t.bonoAntiguedad + t.bonoProduccion + t.subsidioFrontera + t.trabajoExtraordinario + t.pagoDominical + t.otrosBonos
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
    expect(datos.totales.totalDiferenciaSmn).toBe(200);
    expect(datos.representanteLegal.nombre).toBe('REPRESENTANTE QA');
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
      const empresa = { id: 1, razonSocial: 'Empresa QA', debeCambiarPassword };
      const datos = JSON.stringify({ token: 'token-patronal-qa', empresa });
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
      expect(sessionStorage.getItem('integra_portal_empleador')).toBe(datos);
      expect(page.cargarMisDeclaraciones).toHaveBeenCalledTimes(debeCambiarPassword ? 0 : 1);
    });
  }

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
  it('no ofrece contraseñas universales ni envía un acceso con contraseña vacía', () => {
    const alerta = spyOn(page, 'mostrarAlerta').and.resolveTo();
    page.patronalInput = 'PATRONAL-QA'; page.passwordInput = '';
    page.ingresarConCredenciales();
    expect(alerta).toHaveBeenCalledWith('Contraseña requerida', jasmine.any(String));
    expect(element.querySelector('.demo-selector-box')).toBeNull();
    expect(page.cargandoLogin).toBeFalse();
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
    dashboard(); page.irAPaso(3); tick(400); fixture.detectChanges();
    const inputs = element.querySelectorAll<HTMLInputElement>('input[aria-label="Tasa anual institucional"], input[aria-label="Salario cotizable calculado por el servidor"]');
    expect(inputs.length).toBe(2); inputs.forEach(input => expect(input.readOnly).toBeTrue());
  }));

  it('muestra el logo oficial de la CSC y R.A. en la pantalla de login', () => {
    const brand = element.querySelector('.login-brand');
    const logo = element.querySelector<HTMLImageElement>('.login-brand img.login-brand-logo');
    expect(logo).not.toBeNull();
    expect(logo?.getAttribute('src')).toContain('assets/icon/logo-cscra.png');
    expect(brand?.textContent).not.toContain('INTEGRA');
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
    expect(opciones.map((o) => o.textContent?.replace(/\s+/g, ' ').trim())).toEqual(['Nueva declaración', 'Mis declaraciones']);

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

  it('navega por los cuatro pasos con botones nativos sin perder la nómina', fakeAsync(() => {
    dashboard();
    const steps = element.querySelectorAll<HTMLButtonElement>('.step-item');
    expect(steps.length).toBe(4);
    expect(element.querySelector('.stepper-5-steps')).toBeNull();
    expect((page as any).generarReciboAportePaso4).toBeUndefined();
    expect((page as any).confirmarYReportarPagoPaso5).toBeUndefined();
    steps.forEach((button, index) => {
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
  }));

  it('mantiene el bloqueo de liquidación cuando la nómina está vacía', () => {
    dashboard();
    page.trabajadoresGrilla = [];
    const alert = spyOn<any>(page, 'mostrarAlerta');
    element.querySelectorAll<HTMLButtonElement>('.step-item')[2].click();
    fixture.detectChanges();
    expect(page.pasoActual).toBe(1);
    expect(alert).toHaveBeenCalled();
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
    expect(headers[14]).toBe('(5) Trabajo extraordi-nario y nocturno');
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

  it('cambia entre historial y asistente sin sección de plantilla Excel y conserva la sesión', () => {
    dashboard();
    expect(element.querySelector('.nav-resources')).toBeNull();
    const nav = element.querySelectorAll<HTMLButtonElement>('nav[aria-label="Gestión de cotizaciones"] > button');
    expect(nav.length).toBe(3);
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
    fixture.detectChanges();
    expect(element.querySelectorAll('#seccionImpresionOficial .print-page').length).toBe(3);
    const pchLogos = element.querySelectorAll<HTMLImageElement>('#seccionImpresionOficial img.pch-escudo');
    expect(pchLogos.length).toBe(2);
    pchLogos.forEach((img) => expect(img.getAttribute('src')).toContain('assets/icon/logo-cscra.png'));
  });
  it('muestra UFV informativa y el mismo importe del servidor y del gráfico', fakeAsync(() => {
    dashboard(); page.irAPaso(3); tick(300); fixture.detectChanges();
    expect(page.totalLiquidacionMora).toBe(resultado.totalLiquidacionMora);
    expect(page.previsualizacionMora!.puntos[0].totalLiquidacionMora).toBe(page.importeTotalACancelar);
    expect(element.querySelector('input[aria-label="UFV fecha obligación formal"]')).toBeNull();
    expect(element.querySelector('input[aria-label="UFV día anterior al pago"]')).toBeNull();
    expect(element.querySelector<HTMLImageElement>('img.msh-escudo')?.getAttribute('src')).toContain('assets/icon/logo-cscra.png');
    expect(element.querySelector('app-evolucion-mora svg')).not.toBeNull();
    expect(consultar.calls.mostRecent().args[0].ufvFechaObligacion).toBeUndefined();
  }));

  it('bloquea la confirmación para fechas sin publicación y conserva puntos históricos', fakeAsync(() => {
    dashboard();
    consultar.and.returnValue(of({ ...respuesta(), resultado: null, faltantes: ['2026-12-30'], mensaje: 'UFV todavía no disponible' }));
    page.irAPaso(3); tick(300); fixture.detectChanges();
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
    page.irAPaso(3); tick(300);
    page.fechaPagoMora = '2026-10-30'; page.onFechaPagoMoraChange(); tick(300);
    segunda.next({ ...respuesta(), resultado: { ...resultado, totalLiquidacionMora: 410 } });
    primera.next(respuesta());
    expect(page.totalLiquidacionMora).toBe(410);
    expect(consultar.calls.mostRecent().args[0].fechaPago).toBe('2026-10-30');
    primera.complete(); segunda.complete();
  }));

  it('detecta meses en mora, preselecciona el más antiguo y bloquea los posteriores por correlatividad', () => {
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
    fixture.detectChanges();

    expect(element.querySelector('.periodo-diagnostico-panel.is-mora')?.textContent).toContain('Agosto 2026');
    const cards = element.querySelectorAll<HTMLButtonElement>('.periodo-card');
    expect(cards.length).toBe(2);
    expect(cards[0].classList.contains('selected')).toBeTrue();
    expect(cards[1].classList.contains('locked')).toBeTrue();

    const alerta = spyOn<any>(page, 'mostrarAlerta');
    cards[1].click();
    expect(alerta).toHaveBeenCalled();
    expect(page.mes).toBe(8);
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
    const btnEditar = element.querySelector<HTMLButtonElement>('button[aria-label="Corregir declaración"]')!;
    expect(btnEditar).not.toBeNull();
    btnEditar.click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('asistente');
    expect(page.gestion).toBe(2026);
    expect(page.mes).toBe(9);
  });

  it('un error del servidor nunca emite un CUT simulado', fakeAsync(() => {
    dashboard(); page.irAPaso(3); tick(300);
    const alerta = spyOn<any>(page, 'mostrarAlerta');
    page.declararPlanilla();
    expect(page.codigoTramiteCut).toBe('');
    expect(page.declaracionFinalizada).toBeNull();
    expect(alerta).toHaveBeenCalled();
  }));

  it('al emitir el CUT en Paso 4 reemplaza el formulario por la lista de descargas PDF', fakeAsync(() => {
    dashboard();
    page.irAPaso(3);
    tick(300);
    page.irAPaso(4);
    fixture.detectChanges();

    const pdfSrv = TestBed.inject(PortalDocumentosPdfService);
    const spyPdf = spyOn(pdfSrv, 'descargarDocumento').and.resolveTo('archivo.pdf');

    page.codigoTramiteCut = 'CUT-2026-08-9999';
    fixture.detectChanges();

    expect(element.querySelector('.cot01-sheet-wrapper')).toBeNull();
    const view = element.querySelector('.cut-success-view')!;
    expect(view).not.toBeNull();
    expect(view.textContent).toContain('Edificio Gaby, Av. 6 de Agosto');

    let items = element.querySelectorAll('.cut-success-view .pdf-download-item');
    expect(items.length).toBe(3);
    expect(items[0].textContent).toContain('Descargar planilla de sueldos');
    expect(items[1].textContent).toContain('Descargar liquidación y planillas fuera de plazo');
    expect(items[2].textContent).toContain('Descargar COT.01');

    items[2].querySelector<HTMLButtonElement>('.btn-download-pdf')!.click();
    expect(spyPdf).toHaveBeenCalledWith('COT_01', jasmine.any(Object));

    page.esPeriodoEnMora = false;
    page.totalRecargosMora = 0;
    page.diasRetrasoMora = 0;
    fixture.detectChanges();
    items = element.querySelectorAll('.cut-success-view .pdf-download-item');
    expect(items.length).toBe(2);
    expect(items[1].textContent).toContain('Descargar COT.01');
  }));

  it('permite ver, imprimir y descargar los documentos desde Mis declaraciones para trámites enviados, pendientes o en borrador', () => {
    dashboard();
    page.vistaDashboard = 'historial';
    for (const estado of ['PRESENTADA', 'PENDIENTE', 'BORRADOR', 'APROBADA', 'RECHAZADA']) {
      expect(page.puedeDescargarDocumentosHistorial({ estado })).toBeTrue();
    }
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
    expect(panel.textContent).toContain('Imprimir todo (vista navegador)');
    expect(btnPdf.getAttribute('aria-expanded')).toBe('true');
    const items = panel.querySelectorAll('.pdf-download-item');
    expect(items.length).toBe(2);
    expect(items[0].querySelector('.btn-preview-pdf')?.textContent?.trim()).toBe('Ver PDF');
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
    page.irAPaso(3);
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

});
