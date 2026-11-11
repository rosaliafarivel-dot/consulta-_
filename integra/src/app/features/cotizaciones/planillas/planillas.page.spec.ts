import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { of } from 'rxjs';
import { CotizacionesService } from '../../../core/services/cotizaciones.service';
import { PadronService } from '../../../core/services/padron.service';
import { ToastService } from '../../../shared/services/toast.service';
import { PlanillasPage } from './planillas.page';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { SeguimientoPlanillasService } from './seguimiento-planillas.service';

describe('PlanillasPage: pestañas de Gestión de planillas', () => {
  let fixture: ComponentFixture<PlanillasPage>;
  let page: PlanillasPage;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PlanillasPage, SeguimientoPlanillasComponent],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ animated: false })],
      providers: [
        { provide: CotizacionesService, useValue: { listarPlanillas: () => of([]) } },
        { provide: PadronService, useValue: { listarEmpresas: () => of([]) } },
        { provide: SeguimientoPlanillasService, useValue: {
          consultar: () => of({
            registros: [],
            resumen: { empresas: 0, PENDIENTE: 0, POR_PAGAR: 0, AL_DIA: 0, FUERA_PLAZO: 0, SIN_CLASIFICAR: 0 },
            total: 0,
            pagina: 1,
            paginas: 1,
            fechaConsulta: '2026-11-11',
          }),
        } },
        { provide: ToastService, useValue: { exito: () => {}, error: () => {}, advertencia: () => {} } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlanillasPage);
    page = fixture.componentInstance;
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
  });

  it('muestra solo Seguimiento, Ventanilla CUT e Historial sin Declaración manual', () => {
    const tabs = Array.from(element.querySelectorAll<HTMLButtonElement>('.nav-segment-bar .nav-tab-btn'));
    const labels = tabs.map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim());
    expect(labels).toEqual(['Seguimiento de planillas', 'Ventanilla CUT', 'Historial por empresa']);
    expect(element.textContent).not.toContain('Declaración manual');
    expect(element.querySelector('.manual-container')).toBeNull();
    expect((page as unknown as Record<string, unknown>)['abrirNuevaPlanillaManual']).toBeUndefined();
    expect((page as unknown as Record<string, unknown>)['guardarPlanillaManual']).toBeUndefined();

    tabs[1].click();
    fixture.detectChanges();
    expect(page.vistaActiva).toBe('ventanilla');
    expect(element.querySelector('.ventanilla-container')).not.toBeNull();

    tabs[2].click();
    fixture.detectChanges();
    expect(page.vistaActiva).toBe('historial');
    expect(element.querySelector('.historial-container')).not.toBeNull();
  });
});
