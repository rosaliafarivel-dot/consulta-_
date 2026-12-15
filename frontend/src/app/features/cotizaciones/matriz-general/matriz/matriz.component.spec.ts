import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { MatrizComponent } from './matriz.component';
import { ConsultaMatriz, DetalleMatriz } from './matriz.model';

describe('Matriz general: consulta anual y detalle progresivo', () => {
  let fixture: ComponentFixture<MatrizComponent>, http: HttpTestingController;
  const base = '/api/cotizaciones/matriz-general';
  const datos = (): ConsultaMatriz => ({ registros: [{ id: 1, nombre: 'Empresa QA', nit: 'QA-1', patronal: '730-01-0046', sector: 'SALUD', tipo: 'PRIVADO', cobrado: '100.01', liquidado: '330.03', saldo: '230.02', recibos: 1, mesesAlDia: 0, mesesSinImporte: 11, mesesSinPago: 11, diferencias: 0, estado: 'POR_PAGAR', notificaciones: 1 }], total: 31, pagina: 1, paginas: 2, tamano: 20, resumen: { cobrado: '3100.31', liquidado: '10230.93', saldo: '7130.62', mesesSinImporte: 341, diferencias: 0 }, sectores: ['SALUD'], estados: { POR_PAGAR: 'Por pagar', SIN_DATO: 'Sin información de pago' }, filtros: { gestion: 2026, vista: 'anual', pagina: 1, tamano: 20 }, consultadoEn: '2026-11-20T12:00:00Z' });
  const detalle = (): DetalleMatriz => ({ empresaId: 1, gestion: 2026, ficha: { nombre: 'Empresa QA', patronal: '730-01-0046' }, meses: [{ mes: 9, periodo: '2026-09', nombre: 'Septiembre', estado: 'POR_PAGAR', estadoOficial: null, cobrado: '100.01', liquidado: '330.03', saldo: '230.02', deudaMatriz: null, saldoRecibos: '230.02', vencimiento: '2026-10-31', fechaPago: null, turnoPresentacion: null, observaciones: null, campos: { aporte: '330.03', minSalud: null, actualizacion: '0.00' }, recibos: [] }], camposMes: [{ clave: 'aporte', etiqueta: 'Aporte aprobado', tipo: 'dinero' }, { clave: 'minSalud', etiqueta: 'Ministerio de Salud', tipo: 'dinero' }, { clave: 'actualizacion', etiqueta: 'Actualizaciones', tipo: 'dinero' }], devengados: {}, retroactivo: {}, totalGeneral: null, cobrado: null, saldo: null, notificaciones: [], camposReferencia: [{ letra: 'B', grupo: 'identificacion', etiqueta: 'RAZON SOCIAL', valor: 'Empresa QA' }, { letra: 'I', grupo: 'devengados', etiqueta: 'DEVENGADOS', valor: null }] });
  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [MatrizComponent], imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterTestingModule, HttpClientTestingModule] }).compileComponents();
    http = TestBed.inject(HttpTestingController); fixture = TestBed.createComponent(MatrizComponent); fixture.detectChanges();
    http.expectOne(r => r.url === base).flush({ data: datos() }); fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });
  it('presenta resumen global y seis columnas sin descargar los detalles', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('3.100,31'); expect(el.querySelectorAll('.tabla-principal > thead th').length).toBe(7);
    expect(el.querySelector('.detalle')).toBeNull(); http.expectNone(r => r.url.includes('/empresas/'));
  });
  it('carga detalle al abrir empresa y muestra el desglose solo al abrir un mes', () => {
    const c = fixture.componentInstance; c.abrir(datos().registros[0]);
    const req = http.expectOne(r => r.url === base + '/empresas/1'); expect(req.request.params.get('gestion')).toBe('2026'); req.flush({ data: detalle() }); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.desglose-mes')).toBeNull();
    fixture.nativeElement.querySelector('.mes').click(); fixture.detectChanges();
    const texto = fixture.nativeElement.querySelector('.desglose-mes').textContent;
    expect(texto).toContain('Sin dato'); expect(texto).toContain('0,00'); expect(texto).toContain('330,03');
    c.seccion = 'notificaciones'; fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('No hay notas de aviso');
  });
  it('página, detalle, actualización y PDF usan filtros confirmados aunque se editen otros', () => {
    const c = fixture.componentInstance; c.form.patchValue({ gestion: 2025, q: 'Otro filtro' });
    c.pagina(2); const req = http.expectOne(r => r.url === base); expect(req.request.params.get('gestion')).toBe('2026'); expect(req.request.params.has('q')).toBeFalse(); req.flush({ data: { ...datos(), pagina: 2 } });
    c.imprimir(); const pdf = http.expectOne(r => r.url === base + '/imprimir'); expect(pdf.request.params.get('gestion')).toBe('2026'); pdf.flush(new Blob(), { status: 503, statusText: 'Unavailable' });
    c.abrir(datos().registros[0]); const d = http.expectOne(r => r.url.endsWith('/empresas/1')); expect(d.request.params.get('gestion')).toBe('2026'); d.flush({ data: detalle() });
    c.actualizar(); const refresh = http.expectOne(r => r.url === base); expect(refresh.request.params.get('gestion')).toBe('2026'); refresh.flush({ data: datos() });
  });
  it('conserva filtros adicionales al plegarlos y permite seleccionar columnas', () => {
    const c = fixture.componentInstance; c.form.patchValue({ sector: 'SALUD', estado: 'POR_PAGAR' }); c.masFiltros = false; fixture.detectChanges();
    expect(c.filtrosAdicionales).toBe(2); expect(fixture.nativeElement.textContent).toContain('(2 activos)');
    c.visibles.clear(); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Seleccione alguna columna');
    c.todasColumnas(); fixture.detectChanges(); expect(fixture.nativeElement.querySelectorAll('.tabla-principal > thead th').length).toBe(14);
    c.aplicar(); const req = http.expectOne(r => r.url === base); expect(req.request.params.get('sector')).toBe('SALUD'); req.flush({ data: datos() });
  });
  it('valida gestión, informa errores y cancela las peticiones al salir', () => {
    const c = fixture.componentInstance; c.form.patchValue({ gestion: 2026.5 }); c.aplicar(); http.expectNone(base); expect(c.error).toContain('gestión válida');
    c.form.patchValue({ gestion: 2026 }); c.aplicar(); const req = http.expectOne(r => r.url === base); req.flush({ error: { message: 'Sesión vencida' } }, { status: 401, statusText: 'Unauthorized' }); fixture.detectChanges(); expect(fixture.nativeElement.textContent).toContain('Sesión vencida');
    c.abrir(datos().registros[0]); const d = http.expectOne(r => r.url.endsWith('/empresas/1')); fixture.destroy(); expect(d.cancelled).toBeTrue();
  });
});
