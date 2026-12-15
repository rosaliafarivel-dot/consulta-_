import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';
import { MatrizPage } from './matriz.page';

describe('MatrizPage: matriz de aportes y mora sin registro manual de pago', () => {
  let fixture: ComponentFixture<MatrizPage>;
  let page: MatrizPage;
  let element: HTMLElement;

  beforeEach(async () => {
    const anio = new Date().getFullYear();
    await TestBed.configureTestingModule({
      declarations: [MatrizPage],
      imports: [CommonModule, FormsModule, RouterTestingModule, IonicModule.forRoot({ animated: false })],
      providers: [
        {
          provide: PadronService,
          useValue: {
            listarEmpresas: () => of([{
              mpr_id: 1,
              mpr_razon_social: 'Empresa Prueba S.A.',
              mpr_nit: '1023456789',
            }]),
          },
        },
        {
          provide: CotizacionesService,
          useValue: {
            obtenerMatriz: () => of([
              {
                id: 1,
                empresaId: 1,
                periodoGestion: anio,
                periodoMes: 1,
                estadoAporte: 'VIGENTE',
                fechaVencimiento: `${anio}-02-28`,
                fechaPago: `${anio}-02-25`,
                montoAdeudado: 0,
              },
              {
                id: 2,
                empresaId: 1,
                periodoGestion: anio,
                periodoMes: 2,
                estadoAporte: 'EN_MORA',
                fechaVencimiento: `${anio}-03-31`,
                fechaPago: null,
                montoAdeudado: 1500,
              },
              {
                id: 3,
                empresaId: 1,
                periodoGestion: anio,
                periodoMes: 3,
                estadoAporte: 'PENDIENTE',
                fechaVencimiento: `${anio}-04-30`,
                fechaPago: null,
                montoAdeudado: 1500,
              },
            ]),
            consultarBloqueo: () => of(null),
            liquidarMora: () => of({}),
            levantarBloqueo: () => of({}),
          },
        },
        { provide: ToastService, useValue: { exito: () => {}, error: () => {}, advertencia: () => {} } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MatrizPage);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('omite el botón Pagar y el modal de registro manual manteniendo lectura y Liquidar Mora', () => {
    expect(page.mesesMatriz.length).toBe(12);
    expect((page as unknown as Record<string, unknown>)['abrirRegistrarPago']).toBeUndefined();
    expect((page as unknown as Record<string, unknown>)['confirmarPago']).toBeUndefined();
    expect(element.textContent).not.toContain('Asentar Pago de Aporte');

    const botonesTexto = Array.from(element.querySelectorAll('.mes-acciones ion-button'))
      .map((btn) => btn.textContent?.replace(/\s+/g, ' ').trim());
    expect(botonesTexto.some((texto) => texto === 'Pagar')).toBeFalse();
    expect(botonesTexto).toContain('Liquidar Mora');

    const badges = Array.from(element.querySelectorAll('.mes-estado-badge'))
      .map((badge) => badge.textContent?.trim());
    expect(badges[0]).toBe('PAGADO');
    expect(badges[1]).toBe('EN_MORA');
  });
});
