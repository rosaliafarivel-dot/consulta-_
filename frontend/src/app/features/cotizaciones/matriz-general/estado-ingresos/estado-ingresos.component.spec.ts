import { TestBed, ComponentFixture } from '@angular/core/testing';
import { CUSTOM_ELEMENTS_SCHEMA } from '@angular/core';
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
    await TestBed.configureTestingModule({
      declarations: [EstadoIngresosComponent],
      imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterTestingModule, HttpClientTestingModule],
      schemas: [CUSTOM_ELEMENTS_SCHEMA]
    }).compileComponents();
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

  it('despliega sub-tabla anidada para cobros consolidados con tarjetas de información por declaración', () => {
    responder(); const c = fixture.componentInstance, el: HTMLElement = fixture.nativeElement;
    const filaConsolidada: RegistroIngreso = {
      id: 'r-cons', declaracionId: 'dec-1', empresaId: 1, codigo: 'COT-01-LEG-27', cobrado: '2500.00', saldo: '0.00',
      estado: 'Pago total', complementaria: null, banco: 'Banco Union', funcionario: 'Revisor',
      esConsolidado: true, cantidadDeclaraciones: 2, periodos: ['2026-09', '2026-10'],
      campos: { fechaRecibo: '2026-11-25', recibo: 'REC-CONSOLIDADO', patronal: '730-01-0046', empresa: 'Empresa Consolidada QA', concepto: 'Aportes / 2026-09, 2026-10', trabajadores: 9, minSalud: null },
      declaraciones: [
        { id: 'r-cons:dec-1', declaracionId: 'dec-1', codigo: 'COT-01-LEG-27', periodo: '2026-09', importe: '1000.00', cobrado: '1000.00', saldo: '0.00', estado: 'Pago total', campos: { fechaRecibo: '2026-11-25', recibo: 'REC-CONSOLIDADO', patronal: '730-01-0046', empresa: 'Empresa Consolidada QA', concepto: 'Aportes / 2026-09', trabajadores: 4, minSalud: null } },
        { id: 'r-cons:dec-2', declaracionId: 'dec-2', codigo: 'COT-01-LEG-11', periodo: '2026-10', importe: '1500.00', cobrado: '1500.00', saldo: '0.00', estado: 'Pago total', campos: { fechaRecibo: '2026-11-25', recibo: 'REC-CONSOLIDADO', patronal: '730-01-0046', empresa: 'Empresa Consolidada QA', concepto: 'Aportes / 2026-10', trabajadores: 5, minSalud: null } }
      ]
    };

    c.resultado = { ...datos(), registros: [filaConsolidada] };
    fixture.detectChanges();

    // Muestra badge de períodos en la fila principal
    expect(el.querySelector('.badge-conjunto')?.textContent).toContain('2 períodos');

    // Despliega fila consolidada
    const boton = el.querySelector<HTMLButtonElement>('.flecha')!;
    boton.click(); fixture.detectChanges();
    expect(el.querySelector('.badge-operacion-conjunta')?.textContent).toContain('Operación Conjunta');
    expect(el.querySelector('.contenedor-subtabla-anidada')).not.toBeNull();

    // La sub-tabla anidada tiene 2 filas hijas
    const subfilas = el.querySelectorAll('.subfila');
    expect(subfilas.length).toBe(2);

    // Despliega la tarjeta individual de la primera sub-declaración
    const flechaSub = el.querySelector<HTMLButtonElement>('.flecha-sub')!;
    flechaSub.click(); fixture.detectChanges();
    expect(el.querySelector('.tarjeta-declaracion-individual')).not.toBeNull();
    expect(el.querySelector('.tarjeta-declaracion-individual')?.textContent).toContain('Período 2026-09 · CUT: COT-01-LEG-27');
    expect(el.querySelector('.tarjeta-declaracion-individual')?.textContent).toContain('1.000,00');

    // Filtro de periodo destaca la subfila coincidente
    c.form.patchValue({ periodo: '2026-09' });
    fixture.detectChanges();
    expect(el.querySelectorAll('.periodo-destacado').length).toBe(1);
    expect(el.querySelector('.badge-periodo-destacado')?.textContent).toContain('Período consultado');
  });

  it('genera y abre la vista previa del Estado de Ingresos en PDF por rango y para el día de hoy bloqueando fechas futuras', () => {
    responder(); const c = fixture.componentInstance, el: HTMLElement = fixture.nativeElement;
    c.desdeReporte = '2026-11-20';
    c.hastaReporte = '2026-11-25';
    c.abrirVistaPreviaRango();
    const req = http.expectOne(r => r.url === url + '/vista-previa');
    expect(req.request.params.get('fecha')).toBe('recibo');
    expect(req.request.params.get('desde')).toBe('2026-11-20');
    expect(req.request.params.get('hasta')).toBe('2026-11-25');
    expect(req.request.params.get('formato')).toBe('detalle');
    req.flush(new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' }));
    fixture.detectChanges();

    expect(c.modalPdfAbierto).toBeTrue();
    expect(el.querySelector('.pdf-preview-modal-window')).not.toBeNull();
    expect(el.querySelector('#iframePdfIngresos')).not.toBeNull();
    expect(el.querySelector('.pph-title-group small')?.textContent).toContain('del 20/11/2026 al 25/11/2026');

    c.cerrarModalPdf();
    fixture.detectChanges();
    expect(c.modalPdfAbierto).toBeFalse();
    expect(el.querySelector('.pdf-preview-modal-window')).toBeNull();

    // Bloquea fechas futuras y rangos invertidos
    c.desdeReporte = '2099-01-01';
    c.hastaReporte = '2099-01-02';
    expect(c.puedeGenerarRango).toBeFalse();
    expect(c.errorRangoReporte).toContain('futura');
    c.abrirVistaPreviaRango();
    http.expectNone(url + '/vista-previa');

    // Botón PDF de Hoy usa la fecha actual de Bolivia
    const hoy = c.diaHoyBolivia();
    c.abrirVistaPreviaHoy();
    const reqHoy = http.expectOne(r => r.url === url + '/vista-previa');
    expect(reqHoy.request.params.get('desde')).toBe(hoy);
    expect(reqHoy.request.params.get('hasta')).toBe(hoy);
    reqHoy.flush(new Blob(['%PDF-1.4 mock'], { type: 'application/pdf' }));
  });
});
