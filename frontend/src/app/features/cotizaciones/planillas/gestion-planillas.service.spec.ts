import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { GestionPlanillasService } from './gestion-planillas.service';
import { DeclaracionGestion } from './gestion-planillas.model';
import { environment } from '../../../../environments/environment';

describe('Gestión de Planillas: datos de pago controlados por el sistema', () => {
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('envía los datos de la boleta sin permitir elegir banco ni fecha presencial', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const servicio = TestBed.inject(GestionPlanillasService);
    servicio.verificar({ id: 'expediente', revision: 3 } as DeclaracionGestion, 'PAGO', true, '', false,
      { banco: 'Otro banco', fechaPresencial: '1900-01-01', fechaPago: '2026-11-16', comprobante: 'DEP-1', monto: '330.00' }).subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne(`${environment.apiUrl}/cotizaciones/gestion-planillas/expediente/verificaciones`);
    expect(req.request.body.pago).toEqual({ fechaPago: '2026-11-16', comprobante: 'DEP-1', monto: '330.00' });
    req.flush({ data: {} });
  });
});
