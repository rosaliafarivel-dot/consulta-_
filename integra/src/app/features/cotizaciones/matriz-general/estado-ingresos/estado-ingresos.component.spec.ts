import { TestBed, ComponentFixture } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { EstadoIngresosComponent } from './estado-ingresos.component';
import { ConsultaIngresos, ColumnaIngreso, RegistroIngreso } from './estado-ingresos.model';

describe('Estado de Ingresos: consulta operativa', () => {
  let fixture: ComponentFixture<EstadoIngresosComponent>;
  let http: HttpTestingController;
  const url = '/api/cotizaciones/estado-ingresos';
  const columnas: ColumnaIngreso[] = ['fechaRecibo', 'recibo', 'patronal', 'empresa', 'concepto', 'trabajadores', 'cobrado', 'minSalud'].map((clave, i) => ({ clave, etiqueta: clave, grupo: i < 6 ? 'Comprobantes' : 'Aportes', tipo: i >= 6 ? 'dinero' : 'texto', azul: i < 6, inicial: i < 7 }));
  const fila: RegistroIngreso = { id: 'r1', declaracionId: 'd1', empresaId: 1, codigo: 'CUT-1', cobrado: '100.01', saldo: '230.02', estado: 'Pago con saldo pendiente', complementaria: 'COMP-1', banco: 'Banco QA', funcionario: 'Revisor', campos: { fechaRecibo: '2026-11-19', recibo: 'REC-1', patronal: '730-01-0046', empresa: 'Empresa QA', concepto: '2026-09', trabajadores: 2, minSalud: null } };
  const datos = (): ConsultaIngresos => ({ registros: [fila], columnas, pagina: 1, paginas: 2, tamano: 20, total: 31, resumen: { cobrado: '3100.31', liquidado: '10230.93', saldo: '7130.62' }, rubros: ['SALUD'], filtros: { q: 'Empresa QA', tamano: 20, pagina: 1 }, consultadoEn: '2026-11-19T15:00:00Z' });
  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [EstadoIngresosComponent], imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterTestingModule, HttpClientTestingModule] }).compileComponents();
    http = TestBed.inject(HttpTestingController); fixture = TestBed.createComponent(EstadoIngresosComponent);
    fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });
  function responder() { http.expectOne(r => r.url === url).flush({ data: datos() }); fixture.detectChanges(); }
  it('muestra siete columnas y totales globales; despliega y cierra todos los campos sin convertir nulos en cero', () => {
    responder();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('thead th').length).toBe(8);
    expect(el.querySelector('.resumen')?.textContent).toContain('31');
    expect(el.querySelector('.resumen')?.textContent).toContain(fixture.componentInstance.mostrar('3100.31', 'dinero'));
    const boton = el.querySelector<HTMLButtonElement>('.flecha')!;
    expect(el.querySelector('.detalle')).toBeNull(); boton.click(); fixture.detectChanges();
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(el.querySelector('.detalle')?.textContent).toContain('Sin dato');
    expect(el.querySelector('.detalle a')?.getAttribute('href')).toContain('declaracion=d1');
    boton.click(); fixture.detectChanges(); expect(el.querySelector('.detalle')).toBeNull();
    expect(fixture.componentInstance.mostrar('0.00', 'dinero')).not.toBe('Sin dato');
  });
  it('pagina con los filtros aplicados aunque se cambie el borrador; reenvía tamaño de 30 al aplicar', () => {
    responder(); const c = fixture.componentInstance;
    c.form.patchValue({ q: 'Otro borrador', tamano: 30 }); c.pagina(2);
    const req = http.expectOne(r => r.url === url); expect(req.request.params.get('q')).toBe('Empresa QA'); expect(req.request.params.get('pagina')).toBe('2');
    req.flush({ data: { ...datos(), pagina: 2 } });
    c.aplicar(); const aplicado = http.expectOne(r => r.url === url);
    expect(aplicado.request.params.get('tamano')).toBe('30'); expect(aplicado.request.params.get('q')).toBe('Otro borrador'); aplicado.flush({ data: datos() });
  });
  it('marca y desmarca todas; elimina flechas y detalles en la vista completa y los recupera al reducir columnas', () => {
    responder(); const c = fixture.componentInstance, el: HTMLElement = fixture.nativeElement;
    c.desplegar('r1'); fixture.detectChanges(); expect(el.querySelector('.detalle')).not.toBeNull();
    c.marcarTodas(); fixture.detectChanges();
    expect(c.todasColumnas).toBeTrue(); expect(el.querySelectorAll('thead th').length).toBe(columnas.length);
    expect(el.querySelector('.flecha')).toBeNull(); expect(el.querySelector('.detalle')).toBeNull();
    c.seleccionar(columnas[columnas.length - 1]); fixture.detectChanges(); expect(el.querySelector('.flecha')).not.toBeNull();
    c.desmarcarTodas(); fixture.detectChanges();
    expect(c.visibles.size).toBe(0); expect(el.querySelector('table')).toBeNull(); expect(el.textContent).toContain('No hay columnas seleccionadas');
    c.columnasRelevantes(); fixture.detectChanges(); expect(c.columnas.length).toBe(6); expect(el.querySelector('table')).not.toBeNull();
    expect(el.textContent).toContain('Datos más relevantes'); expect(el.textContent).not.toContain('16 columnas azules del Excel');
  });
  it('presenta cuatro filtros principales y conserva los adicionales al plegarlos', () => {
    responder(); const c = fixture.componentInstance, el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.filtros-principales input').length).toBe(4);
    const adicionales = el.querySelector<HTMLElement>('#filtros-adicionales')!;
    expect(adicionales.hidden).toBeTrue();
    el.querySelector<HTMLButtonElement>('.mas-filtros')!.click(); fixture.detectChanges(); expect(adicionales.hidden).toBeFalse();
    c.form.patchValue({ rubro: 'SALUD', fecha: 'deposito' });
    el.querySelector<HTMLButtonElement>('.mas-filtros')!.click(); fixture.detectChanges();
    expect(adicionales.hidden).toBeTrue(); expect(c.filtrosAdicionalesActivos).toBe(2);
    c.aplicar(); const req = http.expectOne(r => r.url === url);
    expect(req.request.params.get('rubro')).toBe('SALUD'); expect(req.request.params.get('fecha')).toBe('deposito'); req.flush({ data: datos() });
  });
  it('rechaza rango invertido, informa errores de servidor y permite reintentar sin mostrar datos antiguos', () => {
    responder(); const c = fixture.componentInstance;
    c.form.patchValue({ desde: '2026-11-20', hasta: '2026-11-19' }); c.aplicar(); http.expectNone(url); expect(c.error).toContain('fecha inicial');
    c.form.patchValue({ desde: '', hasta: '' }); c.aplicar();
    http.expectOne(r => r.url === url).flush({ error: { message: 'Sesión vencida' } }, { status: 401, statusText: 'Unauthorized' });
    fixture.detectChanges(); expect(c.resultado).toBeNull(); expect(fixture.nativeElement.textContent).toContain('Sesión vencida');
    c.actualizar(); responder(); expect(c.error).toBe('');
  });
  it('el PDF usa todos los filtros confirmados y el formato elegido', () => {
    responder(); const c = fixture.componentInstance;
    c.form.patchValue({ q: 'No aplicado' }); c.formatoImpresion = 'detalle';
    c.imprimir(); const req = http.expectOne(r => r.url === url + '/imprimir');
    expect(req.request.responseType).toBe('blob'); expect(req.request.params.get('q')).toBe('Empresa QA'); expect(req.request.params.get('formato')).toBe('detalle');
    req.flush(new Blob(), { status: 500, statusText: 'Error' });
  });
  it('cancela solicitudes al abandonar la pestaña', () => {
    const req = http.expectOne(r => r.url === url); fixture.destroy(); expect(req.cancelled).toBeTrue();
  });
});
