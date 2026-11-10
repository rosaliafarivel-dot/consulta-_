import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Router } from '@angular/router';
import { of } from 'rxjs';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PortalEmpleadorPage, TrabajadorGrilla } from './portal-empleador.page';

describe('PortalEmpleadorPage: presentación y continuidad del trámite', () => {
  let fixture: ComponentFixture<PortalEmpleadorPage>;
  let page: PortalEmpleadorPage;
  let element: HTMLElement;

  const trabajador = (): TrabajadorGrilla => ({
    nro: 1, ci: 'PRUEBA', apellidosNombres: 'Dependiente de prueba', sexo: 'V',
    cargo: 'Administrativo', tipoPersonal: 'PERMANENTE', diasPagados: 30,
    haberBasico: 4000, bonoAntiguedad: 0, bonoProduccion: 0, subsidioFrontera: 0,
    trabajoExtraordinario: 0, pagoDominical: 0, otrosBonos: 0, totalGanado: 4000,
    rcIva: 0, otrosDescuentos: 0
  });

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PortalEmpleadorPage],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ animated: false })],
      providers: [
        { provide: Router, useValue: {} },
        { provide: CotizacionesService, useValue: {
          listarEmpresasDemoPortal: () => of([])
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

  it('navega por los cuatro pasos con botones nativos sin perder la nómina', () => {
    dashboard();
    const steps = element.querySelectorAll<HTMLButtonElement>('.step-item');
    expect(steps.length).toBe(4);
    steps.forEach((button, index) => {
      expect(button.tagName).toBe('BUTTON');
      button.click();
      fixture.detectChanges();
      expect(page.pasoActual).toBe((index + 1) as 1 | 2 | 3 | 4);
      expect(button.getAttribute('aria-current')).toBe('step');
      expect(page.trabajadoresGrilla.length).toBe(1);
    });
    expect(element.querySelector('.cot01-sheet')).not.toBeNull();
  });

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
    expect(element.querySelectorAll('#seccionImpresionOficial .print-page').length).toBe(3);
  });
});
