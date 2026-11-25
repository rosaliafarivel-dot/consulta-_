import { TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Subject, of, throwError } from 'rxjs';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { GestionPlanillasService } from './gestion-planillas.service';
import { ConsultaGestion, DeclaracionGestion, ObligacionGestion } from './gestion-planillas.model';

describe('Seguimiento documental', () => {
  let api: jasmine.SpyObj<GestionPlanillasService>;
  const datos: ConsultaGestion = { registros: [], total: 0, pagina: 1, paginas: 1, resumen: { pendientes: 5, dentro: 3, mora: 2, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11T12:00:00Z', puedeRevisar: true };
  beforeEach(() => {
    api = jasmine.createSpyObj('GestionPlanillasService', ['listar', 'seleccion']); api.listar.and.returnValue(of(datos));
    TestBed.configureTestingModule({ declarations: [SeguimientoPlanillasComponent], imports: [CommonModule, FormsModule, IonicModule.forRoot()], providers: [{ provide: GestionPlanillasService, useValue: api }] });
  });
  it('muestra seis indicadores y cuatro filtros principales con los avanzados inicialmente contraídos', () => {
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent); fixture.detectChanges();
    const c = fixture.componentInstance; const e: HTMLElement = fixture.nativeElement;
    expect(e.querySelectorAll('.indicadores button').length).toBe(6); expect(c.filtros.categoria).toBe('todos');
    expect(e.querySelectorAll('.filtros-principales label').length).toBe(4);
    const mas = e.querySelector<HTMLButtonElement>('.mas-filtros')!;
    const avanzados = e.querySelector<HTMLElement>('.desplegable-filtros')!;
    expect(avanzados.inert).toBeTrue();
    mas.click(); fixture.detectChanges();
    expect(avanzados.inert).toBeFalse();
    mas.click(); fixture.detectChanges();
    c.filtros.q = 'Empresa'; c.filtros.fechas = 'rango'; c.filtros.desde = '2026-10-01'; c.categoria('mora');
    fixture.detectChanges();
    expect(mas.querySelector('.cantidad-filtros')?.textContent?.trim()).toBe('3');
    expect(api.listar.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ q: 'Empresa', categoria: 'mora', desde: '2026-10-01', pagina: 1, orden: 'institucion-asc' }));
    e.querySelector<HTMLButtonElement>('.limpiar-filtros')!.click(); fixture.detectChanges();
    expect(mas.querySelector('.cantidad-filtros')).toBeNull();
    fixture.destroy();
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
  it('habilita solo el siguiente periodo y pide confirmación antes de retirar una selección intermedia', () => {
    const primero: ObligacionGestion = { periodo: '2025-11', declaracionId: 'a', codigo: 'COT-A', elegible: true, importe: '100.01', estado: 'PENDIENTE' };
    const segundo = { ...primero, periodo: '2025-12', declaracionId: 'b', codigo: 'COT-B' };
    const tercero = { ...primero, periodo: '2026-01', declaracionId: 'c', codigo: 'COT-C' };
    const empresa = (id: number) => ({ razonSocial: 'Empresa ' + id, dependientes: 1, codigoPatronal: null, aporte: '100.01', recargos: '0.00', complementarios: '0.00' });
    const fila = (p: ObligacionGestion, empresaId: number, anteriores: number) => ({
      id: p.declaracionId || '', codigo: p.codigo || '', empresaId, periodo: p.periodo, total: p.importe || '', seleccionable: true,
      estado: 'PENDIENTE', datos: empresa(empresaId), situacion: { fueraPlazo: false, pago: 'Pendiente' },
      bloqueo: anteriores ? { periodoSolicitado: p.periodo, anterior: primero, cantidad: anteriores } : null,
    } as DeclaracionGestion);
    const registros = [fila(primero, 1, 0), fila(segundo, 1, 1), fila(tercero, 1, 2), fila({ ...primero, declaracionId: 'x' }, 2, 0)];
    api.listar.and.returnValue(of({ ...datos, registros }));
    const filas = [primero, segundo, tercero];
    api.seleccion.and.callFake((_id, ids) => of({ filas, periodos: filas.filter(f => ids.includes(f.declaracionId || '')),
      total: ({ 1: '100.01', 2: '200.02', 3: '300.03' } as Record<number, string>)[ids.length], operacion: null }));
    const fixture = TestBed.createComponent(SeguimientoPlanillasComponent);
    fixture.componentRef.setInput('seleccionDocumental', true);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const casillas = Array.from(root.querySelectorAll<HTMLInputElement>('.seleccion-fila input'));
    const bloqueadas = () => casillas.map(c => c.getAttribute('aria-disabled') === 'true');
    expect(bloqueadas()).toEqual([false, true, true, false]);
    casillas[2].click(); fixture.detectChanges();
    expect(casillas[2].checked).toBeFalse();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('2025-11');
    expect(api.seleccion).not.toHaveBeenCalled();
    casillas[0].click(); fixture.detectChanges();
    expect(bloqueadas()).toEqual([false, false, true, true]);
    casillas[3].click(); fixture.detectChanges();
    expect(root.querySelector('[role=alert]')?.textContent).toContain('Solo puede seleccionar planillas pertenecientes a una misma institución.');
    expect(casillas[3].checked).toBeFalse();
    casillas[1].click(); fixture.detectChanges();
    casillas[2].click(); fixture.detectChanges();
    expect(api.seleccion).toHaveBeenCalledWith(1, ['a', 'b', 'c']);
    expect(root.querySelector('.total-seleccion')?.textContent).toBe(fixture.componentInstance.bs('300.03'));
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    casillas[1].click(); fixture.detectChanges();
    expect(casillas.map(c => c.checked)).toEqual([true, true, true, false]);
    confirmar.and.returnValue(true);
    casillas[1].click(); fixture.detectChanges();
    expect(casillas.map(c => c.checked)).toEqual([true, false, false, false]);
    expect(api.seleccion.calls.mostRecent().args).toEqual([1, ['a']]);
    expect(root.querySelector('.seleccion-periodos')?.textContent).toContain('COT-A');
    api.listar.and.returnValue(of({ ...datos, registros: [registros[2]] }));
    fixture.componentInstance.cambiar(); fixture.detectChanges();
    expect(root.querySelector('.seleccion-periodos')?.textContent).toContain('1 planilla seleccionada fuera de la vista actual');
    expect(fixture.componentInstance.elegidos).toEqual([primero]);
    fixture.destroy();
  });
});
