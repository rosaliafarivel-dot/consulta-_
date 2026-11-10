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
    nro: 1, ci: 'PRUEBA', apellidosNombres: 'Dependiente de prueba', sexo: 'V',
    cargo: 'Administrativo', tipoPersonal: 'PERMANENTE', diasPagados: 30,
    haberBasico: 4000, bonoAntiguedad: 0, bonoProduccion: 0, subsidioFrontera: 0,
    trabajoExtraordinario: 0, pagoDominical: 0, otrosBonos: 0, totalGanado: 4000,
    rcIva: 0, otrosDescuentos: 0
  });

  beforeEach(async () => {
    consultar = jasmine.createSpy('previsualizarLiquidacionPortal').and.returnValue(of(respuesta()));
    await TestBed.configureTestingModule({
      declarations: [PortalEmpleadorPage, EvolucionMoraComponent],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ animated: false })],
      providers: [
        { provide: Router, useValue: {} },
        { provide: CotizacionesService, useValue: {
          listarEmpresasDemoPortal: () => of([]),
          previsualizarLiquidacionPortal: consultar,
          declararEnLineaPortal: () => throwError(() => ({ error: { error: { message: 'UFV no disponible' } } })),
          generarReciboAporte: () => of({}),
          reportarPagoEmpleador: () => of({}),
          descargarExcelRecibo: () => of(new Blob()),
          obtenerUrlExcelRecibos: (id: number) => `/api/recibos/${id}/excel`,
          obtenerUrlPdfRecibos: (id: number) => `/api/recibos/${id}/pdf`
        } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(PortalEmpleadorPage);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    // Isolate presentation tests from stored sessions and real API calls.
    spyOn(page, 'ngOnInit').and.stub();
    fixture.detectChanges();
  });

  function dashboard(): void {
    page.empresaActiva = {
      emp_id: 1, id: 1, razonSocial: 'Empresa de prueba de interfaz',
      nit: 'PRUEBA', numeroPatronal: 'PRUEBA'
    };
    page.pantalla = 'dashboard';
    page.gestion = 2026; page.mes = 8; page.fechaPagoMora = '2026-10-29';
    page.trabajadoresGrilla = [trabajador()];
    page.recalcularEnVivo();
    fixture.detectChanges();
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

  it('navega por los cinco pasos con botones nativos sin perder la nómina', fakeAsync(() => {
    dashboard();
    const steps = element.querySelectorAll<HTMLButtonElement>('.step-item');
    expect(steps.length).toBe(5);
    steps.forEach((button, index) => {
      expect(button.tagName).toBe('BUTTON');
      button.click();
      tick(300);
      fixture.detectChanges();
      expect(page.pasoActual).toBe((index + 1) as 1 | 2 | 3 | 4 | 5);
      expect(button.getAttribute('aria-current')).toBe('step');
      expect(page.trabajadoresGrilla.length).toBe(1);
    });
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

  it('conserva edición, cálculo reactivo, las 16 columnas y las acciones de nómina', async () => {
    dashboard();
    page.irAPaso(2);
    fixture.detectChanges();
    await fixture.whenStable();
    const input = element.querySelector<HTMLInputElement>('input[aria-label="Haber básico"]')!;
    input.value = '5000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(page.trabajadoresGrilla[0].haberBasico).toBe(5000);
    expect(page.totalesGrilla.totalConsolidadoAporte).toBe(500);
    expect(element.querySelectorAll('.header-cols th').length).toBe(16);
    const agregar = spyOn(page, 'agregarTrabajador');
    const eliminar = spyOn(page, 'eliminarTrabajador');
    element.querySelector<HTMLButtonElement>('.btn-add-worker')!.click();
    element.querySelector<HTMLButtonElement>('.btn-row-del')!.click();
    expect(agregar).toHaveBeenCalled();
    expect(eliminar).toHaveBeenCalledWith(0);
  });

  it('abre y cierra la ayuda sin eliminar su texto ni ocultar campos', () => {
    dashboard();
    const details = element.querySelector<HTMLDetailsElement>('.card-title-group details')!;
    expect(details.open).toBeFalse();
    details.querySelector('summary')!.click();
    expect(details.open).toBeTrue();
    expect(details.textContent).toContain('recupera automáticamente los datos del mes anterior');
    details.querySelector('summary')!.click();
    expect(details.open).toBeFalse();
    expect(element.querySelector('select[aria-label="Gestión"]')).not.toBeNull();
  });

  it('cambia entre historial y asistente conservando la descarga y la sesión', () => {
    dashboard();
    const nav = element.querySelectorAll<HTMLButtonElement>('nav[aria-label="Gestión de cotizaciones"] > button');
    nav[1].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('historial');
    expect(element.querySelector('.history-container')).not.toBeNull();
    expect(element.querySelectorAll('.history-container th').length).toBe(8);
    nav[0].click();
    fixture.detectChanges();
    expect(page.vistaDashboard).toBe('asistente');
    expect(page.empresaActiva?.numeroPatronal).toBe('PRUEBA');
    const descargar = spyOn(page, 'descargarPlantilla');
    element.querySelector<HTMLButtonElement>('.nav-resources button')!.click();
    expect(descargar).toHaveBeenCalled();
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
  });
  it('muestra UFV informativa y el mismo importe del servidor y del gráfico', fakeAsync(() => {
    dashboard(); page.irAPaso(3); tick(300); fixture.detectChanges();
    expect(page.totalLiquidacionMora).toBe(resultado.totalLiquidacionMora);
    expect(page.previsualizacionMora!.puntos[0].totalLiquidacionMora).toBe(page.importeTotalACancelar);
    expect(element.querySelector('input[aria-label="UFV fecha obligación formal"]')).toBeNull();
    expect(element.querySelector('input[aria-label="UFV día anterior al pago"]')).toBeNull();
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

  it('un error del servidor nunca emite un CUT simulado', fakeAsync(() => {
    dashboard(); page.irAPaso(3); tick(300);
    const alerta = spyOn<any>(page, 'mostrarAlerta');
    page.declararPlanilla();
    expect(page.codigoTramiteCut).toBe('');
    expect(page.declaracionFinalizada).toBeNull();
    expect(alerta).toHaveBeenCalled();
  }));

});
