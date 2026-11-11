import { fakeAsync, TestBed, tick } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Subject, of, throwError } from 'rxjs';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { RespuestaSeguimiento, SeguimientoPlanillasService } from './seguimiento-planillas.service';

describe('SeguimientoPlanillasComponent', () => {
  let servicio: jasmine.SpyObj<SeguimientoPlanillasService>;
  let componente: SeguimientoPlanillasComponent;
  const respuesta: RespuestaSeguimiento = {
    registros: [], resumen: { empresas: 0, PENDIENTE: 0, POR_PAGAR: 0, AL_DIA: 0, FUERA_PLAZO: 0, SIN_CLASIFICAR: 0 },
    total: 0, pagina: 1, paginas: 1, fechaConsulta: '2026-11-11',
  };
  beforeEach(() => {
    servicio = jasmine.createSpyObj('SeguimientoPlanillasService', ['consultar']);
    servicio.consultar.and.returnValue(of(respuesta));
    TestBed.configureTestingModule({
      declarations: [SeguimientoPlanillasComponent],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ mode: 'md' })],
      providers: [{ provide: SeguimientoPlanillasService, useValue: servicio }],
    });
    componente = TestBed.runInInjectionContext(() => new SeguimientoPlanillasComponent());
  });
  afterEach(() => componente.ngOnDestroy());
  it('busca en todas las categorías y limpia filtros', () => {
    componente.categoria = 'FUERA_PLAZO';
    componente.consulta = '  Empresa  ';
    componente.buscarEnTodas();
    expect(servicio.consultar).toHaveBeenCalledWith('Empresa', 'TODAS', 'asc', 1);
    componente.limpiar();
    expect(servicio.consultar).toHaveBeenCalledWith('', 'PENDIENTE', 'asc', 1);
  });
  it('descarta una respuesta anterior cuando cambia la consulta', () => {
    const anterior = new Subject<RespuestaSeguimiento>();
    servicio.consultar.and.returnValue(anterior);
    componente.cargar();
    servicio.consultar.and.returnValue(of(respuesta));
    componente.buscarEnTodas();
    anterior.next({ ...respuesta, total: 99 });
    expect(componente.datos?.total).toBe(0);
  });
  it('muestra error y permite reintentar sin presentar contadores obsoletos', () => {
    componente.cargar();
    servicio.consultar.and.returnValue(throwError(() => new Error('Sin conexión')));
    componente.cargar();
    expect(componente.datos).toBeNull();
    expect(componente.error).toContain('No se pudo');
    expect(componente.cargando).toBeFalse();
    servicio.consultar.and.returnValue(of(respuesta));
    componente.cargar();
    expect(componente.error).toBe('');
  });
  it('libera el refresco al salir de la pestaña', fakeAsync(() => {
    componente.ngOnInit();
    componente.ngOnDestroy();
    tick(120000);
    expect(servicio.consultar).toHaveBeenCalledTimes(1);
  }));
  it('renderiza una página completa y abre el detalle en un panel con scroll independiente', () => {
    servicio.consultar.and.returnValue(of({ ...respuesta, total: 60, paginas: 3,
      registros: Array.from({ length: 25 }, (_, i) => ({
        clave: `planilla-${i}`, empresaId: i, razonSocial: `Empresa de prueba ${i}`, nit: `NIT-${i}`,
        planillaId: i + 1, periodo: '2026-10', categoria: 'PENDIENTE' as const, estado: 'PRESENTADA',
        estadoAporte: 'PENDIENTE', estadoPago: null, fechaRegistro: '2026-11-01', fechaLimite: '2026-11-30',
        fechaPago: null, diasRestantes: 19, diasVencidos: 0, regularizadaFueraPlazo: false, importePendiente: null, indicador: 'Pendiente',
      })),
    }));
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent);
    fixture.detectChanges();
    const elemento: HTMLElement = fixture.nativeElement;
    expect(elemento.querySelectorAll('tbody tr').length).toBe(25);
    (elemento.querySelector('tbody button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(elemento.querySelector('aside')?.textContent).toContain('Empresa de prueba 0');
    expect(getComputedStyle(elemento.querySelector('.detalle-scroll')!).overflowY).toBe('auto');
    expect(getComputedStyle(elemento.querySelector('.tabla-scroll')!).maxHeight).not.toBe('none');
    expect(elemento.textContent).not.toContain('Portal del Empleador');
    fixture.destroy();
  });
});
