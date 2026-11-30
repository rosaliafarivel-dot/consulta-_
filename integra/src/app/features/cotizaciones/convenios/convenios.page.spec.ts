import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { ConvenioPago } from '../../../core/models/cotizaciones.model';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConveniosPage } from './convenios.page';

describe('Tarjetas de planes de pago', () => {
  let fixture: ComponentFixture<ConveniosPage>;
  const api = jasmine.createSpyObj<CotizacionesService>('CotizacionesService', ['listarConvenios', 'crearConvenio']);
  const registro = (id: number, estado: ConvenioPago['cvp_estado']): ConvenioPago => ({
    cvp_id: id, cvp_empresa_id: id, cvp_numero_convenio: 'CONV-' + id, cvp_fecha_suscripcion: '2026-01-01',
    cvp_monto_total: 10000, cvp_cuota_inicial: 3000, cvp_saldo_insoluto: 7000,
    cvp_numero_cuotas: 12, cvp_tasa_interes_mensual: 1, cvp_estado: estado,
    cvp_cuotas_incumplidas: 0, cvp_aportes_corrientes_al_dia: true
  });

  beforeEach(async () => {
    api.listarConvenios.and.returnValue(of([registro(1, 'VIGENTE'), registro(2, 'INCUMPLIDO'), registro(3, 'CUMPLIDO')]));
    await TestBed.configureTestingModule({
      declarations: [ConveniosPage], imports: [CommonModule, FormsModule, IonicModule.forRoot()],
      providers: [
        { provide: CotizacionesService, useValue: api },
        { provide: PadronService, useValue: { listarEmpresas: () => of([]) } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['advertencia', 'exito']) }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(ConveniosPage);
    fixture.detectChanges();
  });

  it('muestra conteos reales, filtra por estado y recupera los resultados de la búsqueda', () => {
    const pantalla: HTMLElement = fixture.nativeElement;
    const tarjeta = (estado: string) => pantalla.querySelector<HTMLButtonElement>(`.planes-indicadores button[data-estado="${estado}"]`)!;
    expect(tarjeta('TODOS').querySelector('strong')?.textContent).toBe('3');
    expect(tarjeta('RESUELTO').querySelector('strong')?.textContent).toBe('0');
    tarjeta('INCUMPLIDO').click();
    fixture.detectChanges();
    expect(tarjeta('INCUMPLIDO').getAttribute('aria-pressed')).toBe('true');
    expect(pantalla.querySelector('tbody')?.textContent).toContain('CONV-2');
    expect(pantalla.querySelector('tbody')?.textContent).not.toContain('CONV-1');
    fixture.componentInstance.busqueda = 'CONV-3';
    tarjeta('TODOS').click();
    fixture.detectChanges();
    expect(tarjeta('TODOS').querySelector('strong')?.textContent).toBe('1');
    expect(pantalla.querySelector('tbody')?.textContent).toContain('CONV-3');
  });

  it('expone el fallo de lectura y permite reintentar', () => {
    api.listarConvenios.and.returnValue(throwError(() => new Error('Sin conexión')));
    fixture.componentInstance.cargarConvenios();
    fixture.detectChanges();
    const pantalla: HTMLElement = fixture.nativeElement;
    expect(pantalla.querySelector('[role="alert"]')?.textContent).toContain('Reintentar');
    expect(pantalla.querySelector('tbody')).toBeNull();
    api.listarConvenios.and.returnValue(of([registro(1, 'VIGENTE')]));
    fixture.componentInstance.cargarConvenios();
    fixture.detectChanges();
    expect(pantalla.querySelector('tbody')?.textContent).toContain('CONV-1');
  });
});
