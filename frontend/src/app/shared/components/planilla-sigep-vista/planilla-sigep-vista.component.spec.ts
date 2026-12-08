import { ComponentFixture, TestBed } from '@angular/core/testing';
import { PlanillaSigepVistaComponent } from './planilla-sigep-vista.component';

describe('PlanillaSigepVistaComponent', () => {
  let fixture: ComponentFixture<PlanillaSigepVistaComponent>;
  let component: PlanillaSigepVistaComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PlanillaSigepVistaComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(PlanillaSigepVistaComponent);
    component = fixture.componentInstance;
  });

  it('renderiza totales SIGEP exactos y enmascaramiento bancario sin deducir AFP del aporte CSC', () => {
    component.razonSocial = 'Entidad Pública QA';
    component.numeroPatronal = '420-01-0001';
    component.periodo = '2026-09';
    component.metadatos = {
      tipoPlanilla: 'Extraordinaria',
      estadoOrigen: 'FIRMADO',
      estructuraProgramatica: { resumen: 'UE: 9 | Prog: 760 | Act: 2' },
    };
    component.trabajadores = [
      {
        apellidosNombres: 'MENDOZA QUISPE ELENA',
        ci: '9100001',
        paisNacionalidad: 'BO',
        fechaNacimiento: '14/03/1985',
        itemBaja: '10101',
        diasPagados: 30,
        cuentaBancariaEnmascarada: '**********1122',
        cargo: 'ANALISTA',
        haberBasico: 7709,
        bonoAntiguedad: 2244,
        otrosBonos: 0,
        rcIva: 0,
        afp: 1265.04,
        otrosDescuentos: 0,
      },
      {
        apellidosNombres: 'ROJAS VEGA MARCO',
        ci: '9100002',
        paisNacionalidad: 'BO',
        fechaNacimiento: '22/07/1988',
        itemBaja: '10102',
        diasPagados: 30,
        cuentaBancariaEnmascarada: '**********3344',
        cargo: 'ESPECIALISTA',
        haberBasico: 8820,
        bonoAntiguedad: 1188,
        otrosBonos: 1764,
        rcIva: 0,
        afp: 1496.22,
        otrosDescuentos: 0,
      },
      {
        apellidosNombres: 'PAREDES CHOQUE LUCIA',
        ci: '9100003',
        paisNacionalidad: 'BO',
        fechaNacimiento: '05/11/1994',
        itemBaja: '10103',
        diasPagados: 30,
        cuentaBancariaEnmascarada: '**********5566',
        cargo: 'TECNICA',
        haberBasico: 6383,
        bonoAntiguedad: 0,
        otrosBonos: 0,
        rcIva: 0,
        afp: 811.29,
        otrosDescuentos: 0,
      },
    ];
    component.totalesAporte = {
      totalGanado: 28108,
      aporteBase: 2810.8,
      diferenciaSmn: 0,
      aporteDiferencia: 0,
      aporteTotal: 2810.8,
    };

    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent || '';
    expect(texto).toContain('PLANILLA MENSUAL DE SUELDOS');
    expect(texto).toContain('Total Funcionarios: 3');
    expect(texto).toContain('28,108.00');
    expect(texto).toContain('3,572.55');
    expect(texto).toContain('24,535.45');
    expect(texto).toContain('**********1122');
    expect(texto).toContain('AFP, RC-IVA y Otros Descuentos nunca se deducen');
  });
});
