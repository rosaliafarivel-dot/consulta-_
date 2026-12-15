import { CommonModule } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { ConvenioPago, UfvTablaAmortizacionInfo } from '../../../core/models/cotizaciones.model';
import { Empresa } from '../../../core/models/persona.model';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ConveniosPage } from './convenios.page';

describe('Convenios · Recepción de Pagos', () => {
  let fixture: ComponentFixture<ConveniosPage>;
  let pantalla: HTMLElement;
  let http: HttpTestingController;
  const rutaCotizaciones = `${environment.apiUrl}/cotizaciones`;
  const rutaConvenios = `${rutaCotizaciones}/convenios`;
  const fecha = '2026-01-15';
  const empresas: Empresa[] = [1, 2, 3].map(id => ({
    mpr_id: id, mpr_razon_social: `Empleador ${id}`, mpr_nit: `1000${id}`, mpr_tipo_empleador: 'JURÍDICO',
    mpr_direccion: 'La Paz', mpr_telefono: '', mpr_sector: 'Privado', mpr_fecha_afiliacion: fecha, mpr_estado: 'alta',
  }));
  const registro = (id: number, estado: ConvenioPago['cvp_estado']): ConvenioPago => ({
    cvp_id: id, cvp_empresa_id: id, cvp_numero_convenio: `CONV-${id}`, cvp_fecha_suscripcion: fecha,
    cvp_monto_total: 10000, cvp_cuota_inicial: 3000, cvp_saldo_insoluto: 7000,
    cvp_numero_cuotas: 12, cvp_tasa_interes_mensual: 1, cvp_estado: estado,
    cvp_cuotas_incumplidas: 0, cvp_aportes_corrientes_al_dia: true,
  });
  const convenios = [registro(1, 'VIGENTE'), registro(2, 'RESUELTO'), registro(3, 'CUMPLIDO')];
  const ufv: UfvTablaAmortizacionInfo = {
    fechaReporte: fecha, fechaAnterior: '2026-01-14', esFinDeSemana: false, ufvReporte: 2.5,
    ufvDiaReporte: 2.5, tasaInteresAnual: 9.99, tasaAmortizacionMensual: 1,
  };

  function conveniosSolicitados(query = '') {
    return http.expectOne({ method: 'GET', url: `${rutaConvenios}${query}` });
  }

  function numerosVisibles(): string[] {
    return Array.from(pantalla.querySelectorAll('tbody tr td:first-child'), celda => celda.textContent?.trim() ?? '');
  }

  function boton(texto: string): HTMLElement {
    return Array.from(pantalla.querySelectorAll<HTMLElement>('ion-button'))
      .find(elemento => elemento.textContent?.trim() === texto)!;
  }

  function seleccionarEstado(estado: string): void {
    const selector = pantalla.querySelector<HTMLSelectElement>('.filters-row select')!;
    selector.selectedIndex = Array.from(selector.options).findIndex(opcion => opcion.text === estado);
    selector.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ConveniosPage], imports: [CommonModule, FormsModule, IonicModule.forRoot()],
      providers: [provideHttpClient(), provideHttpClientTesting(),
        { provide: PadronService, useValue: { listarEmpresas: () => of(empresas) } },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['error', 'advertencia', 'exito']) },
      ],
    }).compileComponents();

    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ConveniosPage);
    pantalla = fixture.nativeElement;
    fixture.componentInstance.fechaReporte = fecha;
    fixture.detectChanges();

    http.expectOne(`${rutaConvenios}/ufv/${fecha}`).flush({ data: ufv });
    http.expectOne(`${rutaConvenios}/empresas-resumen-mora`).flush({ data: [] });
    http.expectOne(`${rutaCotizaciones}/notas-aviso`).flush({ data: [] });
    http.expectOne(`${rutaCotizaciones}/notas-cargo`).flush({ data: [] });
    http.expectOne(`${rutaCotizaciones}/informes-coactivos`).flush({ data: [] });
    for (const consulta of http.match(req => req.url === `${rutaConvenios}/deuda-empresa/1`)) {
      consulta.flush({}, { status: 503, statusText: 'Servicio no disponible' });
    }
    conveniosSolicitados().flush({ data: convenios });

    boton('Recepción de Pagos').click();
    conveniosSolicitados().flush({ data: convenios });
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('consulta el listado por estado y empresa desde los controles de Recepción de Pagos', () => {
    expect(numerosVisibles()).toEqual(['CONV-1', 'CONV-2', 'CONV-3']);

    seleccionarEstado('Resuelto');
    conveniosSolicitados('?estado=RESUELTO').flush({ data: [convenios[1]] });
    fixture.detectChanges();
    expect(numerosVisibles()).toEqual(['CONV-2']);

    pantalla.querySelector<HTMLInputElement>('.filters-row .combobox-input')!.click();
    fixture.detectChanges();
    const opcion = Array.from(pantalla.querySelectorAll('.filters-row .combobox-option'))
      .find(elemento => elemento.querySelector('strong')?.textContent?.trim() === 'Empleador 3')!;
    opcion.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    conveniosSolicitados('?empresaId=3&estado=RESUELTO').flush({ data: [] });
    fixture.detectChanges();
    expect(pantalla.querySelector('.empty-state')?.textContent).toContain('No existen convenios');

    seleccionarEstado('Todos');
    conveniosSolicitados('?empresaId=3').flush({ data: [convenios[2]] });
    fixture.detectChanges();
    expect(numerosVisibles()).toEqual(['CONV-3']);
  });

  it('muestra el error, oculta los resultados anteriores y reintenta con el filtro vigente', () => {
    seleccionarEstado('Vigente');
    conveniosSolicitados('?estado=VIGENTE').flush({}, { status: 503, statusText: 'Servicio no disponible' });
    fixture.detectChanges();
    expect(pantalla.querySelector('[role="alert"]')?.textContent).toContain('No se pudieron cargar');
    expect(pantalla.querySelector('tbody')).toBeNull();
    expect(pantalla.textContent).not.toContain('No existen convenios');

    boton('Reintentar').click();
    conveniosSolicitados('?estado=VIGENTE').flush({ data: [convenios[0]] });
    fixture.detectChanges();
    expect(pantalla.querySelector('[role="alert"]')).toBeNull();
    expect(numerosVisibles()).toEqual(['CONV-1']);
  });

  it('conserva el resultado del filtro actual si una consulta anterior falla después', () => {
    seleccionarEstado('Vigente');
    const anterior = conveniosSolicitados('?estado=VIGENTE');
    seleccionarEstado('Resuelto');
    conveniosSolicitados('?estado=RESUELTO').flush({ data: [convenios[1]] });
    anterior.flush({}, { status: 503, statusText: 'Servicio no disponible' });

    fixture.detectChanges();
    expect(numerosVisibles()).toEqual(['CONV-2']);
    expect(pantalla.querySelector('[role="alert"]')).toBeNull();
  });
});
