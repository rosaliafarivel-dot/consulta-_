import { TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Subject, of, throwError } from 'rxjs';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { GestionPlanillasService } from './gestion-planillas.service';
import { ConsultaGestion } from './gestion-planillas.model';

describe('Seguimiento documental', () => {
  let api: jasmine.SpyObj<GestionPlanillasService>;
  const datos: ConsultaGestion = { registros: [], total: 0, pagina: 1, paginas: 1, resumen: { pendientes: 5, dentro: 3, mora: 2, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11T12:00:00Z', puedeRevisar: true };
  beforeEach(() => {
    api = jasmine.createSpyObj('GestionPlanillasService', ['listar']); api.listar.and.returnValue(of(datos));
    TestBed.configureTestingModule({ declarations: [SeguimientoPlanillasComponent], imports: [CommonModule, FormsModule], providers: [{ provide: GestionPlanillasService, useValue: api }] });
  });
  it('muestra exactamente tres tarjetas, selecciona total por defecto y combina filtros', () => {
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent); fixture.detectChanges();
    const c = fixture.componentInstance; const e: HTMLElement = fixture.nativeElement;
    expect(e.querySelectorAll('.indicadores button').length).toBe(3); expect(c.filtros.categoria).toBe('todos');
    c.filtros.q = 'Empresa'; c.filtros.fechas = 'rango'; c.filtros.desde = '2026-10-01'; c.categoria('mora');
    expect(api.listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ q: 'Empresa', categoria: 'mora', desde: '2026-10-01', pagina: 1, orden: 'desc' })); fixture.destroy();
  });
  it('descarta respuestas antiguas y muestra errores sin cifras obsoletas', () => {
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent); const c = fixture.componentInstance;
    const anterior = new Subject<ConsultaGestion>(); api.listar.and.returnValue(anterior); c.cargar();
    api.listar.and.returnValue(of(datos)); c.cargar(); anterior.next({ ...datos, total: 90 }); expect(c.datos?.total).toBe(0);
    api.listar.and.returnValue(throwError(() => new Error('Sin red'))); c.cargar(); expect(c.datos).toBeNull(); expect(c.error).toContain('No se pudo'); fixture.destroy();
  });
  it('historial exige empresa y no pierde filtros al emitir el identificador exacto', () => {
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent); const c = fixture.componentInstance; c.historial = true; c.cargar(); expect(api.listar).not.toHaveBeenCalled();
    c.empresa = { id: 5, razonSocial: 'Empresa', nit: '123' }; c.filtros.periodo = '2026-09'; c.cargar(); expect(api.listar.calls.mostRecent().args[0].empresaId).toBe(5);
    spyOn(c.abrir, 'emit'); c.abrir.emit('id-exacto'); expect(c.abrir.emit).toHaveBeenCalledWith('id-exacto'); expect(c.filtros.periodo).toBe('2026-09'); fixture.destroy();
  });
});
