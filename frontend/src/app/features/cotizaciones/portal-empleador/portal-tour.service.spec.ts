import { TestBed } from '@angular/core/testing';
import { PortalTourService } from './portal-tour.service';
import { ThemeService } from '../../../core/services/theme.service';

describe('PortalTourService', () => {
  let service: PortalTourService;
  let themeMock: { oscuroActivo: jasmine.Spy };

  beforeEach(() => {
    localStorage.clear();
    themeMock = {
      oscuroActivo: jasmine.createSpy('oscuroActivo').and.returnValue(true)
    };

    TestBed.configureTestingModule({
      providers: [
        PortalTourService,
        { provide: ThemeService, useValue: themeMock }
      ]
    });

    service = TestBed.inject(PortalTourService);
  });

  afterEach(() => {
    service.destruirTour();
    localStorage.clear();
  });

  it('debe indicar que el tour automático se muestra solo la primera vez por empresa', () => {
    const empresaKey = '730-01-0046';
    expect(service.debeMostrarAutomaticamente(empresaKey)).toBeTrue();

    service.marcarComoVisto(empresaKey);
    expect(localStorage.getItem(`portal_empleador_tour_v1_${empresaKey}`)).toBe('visto');
    expect(service.debeMostrarAutomaticamente(empresaKey)).toBeFalse();
  });

  it('debe retornar false si empresaKey está vacío', () => {
    expect(service.debeMostrarAutomaticamente('')).toBeFalse();
  });

  it('debe tener driver.css cargado globalmente (popover fixed, sin lo cual el globo se descoloca y "Siguiente" cierra el tour)', () => {
    const popover = document.createElement('div');
    popover.className = 'driver-popover';
    document.body.appendChild(popover);
    expect(getComputedStyle(popover).position).toBe('fixed');
    popover.remove();
  });

  it('debe avanzar al paso 2 al pulsar "Siguiente" sin cerrar el tour', () => {
    const crear = (tour: string, tag = 'div') => {
      const el = document.createElement(tag);
      el.setAttribute('data-tour', tour);
      el.style.cssText = 'position:fixed;left:20px;width:120px;height:32px;';
      el.style.top = tour === 'empresa-identidad' ? '10px' : '80px';
      document.body.appendChild(el);
      return el;
    };
    const el1 = crear('empresa-identidad');
    const el2 = crear('nav-inicio', 'button');

    service.iniciarTour({ empresaKey: 'emp-next' });
    const titulo = () => document.querySelector('.driver-popover-title')?.textContent;
    expect(titulo()).toBe('Bienvenido al Portal del Empleador');

    (document.querySelector('.driver-popover-next-btn') as HTMLButtonElement).click();

    expect(titulo()).toBe('Resumen y Estado de Aportes');
    expect(document.querySelector('.driver-popover')).not.toBeNull();

    service.destruirTour();
    el1.remove();
    el2.remove();
  });

  it('debe construir pasos visibles y marcar como visto al destruir el tour', () => {
    const elEmpresa = document.createElement('div');
    elEmpresa.setAttribute('data-tour', 'empresa-identidad');
    elEmpresa.style.width = '120px';
    elEmpresa.style.height = '32px';
    document.body.appendChild(elEmpresa);

    const elNavInicio = document.createElement('button');
    elNavInicio.setAttribute('data-tour', 'nav-inicio');
    elNavInicio.style.width = '120px';
    elNavInicio.style.height = '32px';
    document.body.appendChild(elNavInicio);

    const onFinalizar = jasmine.createSpy('onFinalizar');

    const iniciado = service.iniciarTour({
      empresaKey: 'emp-1',
      manual: false,
      procesoCoactivoActivo: true,
      onFinalizar
    });

    expect(iniciado).toBeTrue();
    service.destruirTour();

    expect(service.debeMostrarAutomaticamente('emp-1')).toBeFalse();
    expect(onFinalizar).toHaveBeenCalled();

    elEmpresa.remove();
    elNavInicio.remove();
  });
});
