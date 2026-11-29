import { TestBed, ComponentFixture } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { RouterTestingModule } from '@angular/router/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { KardexComponent } from './kardex.component';
import { ConsultaKardex, ColumnaKardex } from './kardex.model';

describe('Kardex empresarial: consulta y formato', () => {
  let fixture: ComponentFixture<KardexComponent>, http: HttpTestingController;
  const base = '/api/cotizaciones/kardex';
  const columnas: ColumnaKardex[] = ['mesConcepto', 'fechaPresentacion', 'fechaDeposito', 'numeroDeposito', 'reciboAportes', 'reciboCaja', 'trabajadores', 'salario', 'aporteCorriente', 'devengados', 'totalAportes', 'bajasMedicas', 'minSalud', 'aporteNeto', 'actualizacion', 'interes', 'multas', 'multaPlanillas', 'totalGeneral'].map((clave, i) => ({ clave, etiqueta: clave, letra: String.fromCharCode(65 + i), grupo: i < 6 ? 'Presentación' : 'Aportes', tipo: i > 6 ? 'dinero' : 'texto' }));
  const campos = () => columnas.reduce<Record<string, string | number | null>>((valores, c) => {
    valores[c.clave] = c.clave === 'mesConcepto' ? 'Septiembre 2026' : c.clave === 'reciboCaja' ? 'REC-1' : c.clave === 'fechaPresentacion' ? '2026-10-30' : c.clave === 'totalGeneral' ? '330.03' : null;
    return valores;
  }, {});
  const datos = (): ConsultaKardex => ({ empresa: { id: 1, nombre: 'Empresa QA', numeroPatronal: '730-01-0046', nit: 'QA-1', representanteLegal: null, direccion: 'La Paz', telefono: '123', gestion: 2026, zona: null, correo: null }, columnas, registros: [{ id: 'r1', declaracionId: 'd1', codigo: 'CUT-1', periodo: '2026-09', cobrado: '100.01', saldo: '230.02', estado: 'Pago con saldo pendiente', campos: campos() }], total: 31, pagina: 1, paginas: 2, tamano: 20, resumen: { recibos: 31, periodos: 2, cobrado: '3100.31', liquidado: '10230.93', saldo: '7130.62' }, filtros: { empresaId: 1, gestion: 2026, pagina: 1, tamano: 20 }, consultadoEn: '2026-11-19T12:00:00Z' });
  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [KardexComponent], imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterTestingModule, HttpClientTestingModule] }).compileComponents();
    http = TestBed.inject(HttpTestingController); fixture = TestBed.createComponent(KardexComponent); fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });
  function cargar() { fixture.componentInstance.elegir({ id: 1, razonSocial: 'Empresa QA', nit: 'QA-1' }); http.expectOne(r => r.url === base).flush({ data: datos() }); fixture.detectChanges(); }
  it('espera selección de empresa y consulta sugerencias sin descargar todo el padrón', () => {
    http.expectNone(base); expect(fixture.nativeElement.textContent).toContain('Elija una empresa');
    const c = fixture.componentInstance; c.textoEmpresa.setValue('Q'); c.buscar(); http.expectNone(base + '/empresas'); expect(c.errorBusqueda).toContain('dos caracteres');
    c.textoEmpresa.setValue('Empresa'); c.buscar(); const req = http.expectOne(r => r.url === base + '/empresas'); expect(req.request.params.get('q')).toBe('Empresa'); req.flush({ data: [{ id: 1, razonSocial: 'Empresa QA', nit: 'QA-1' }] });
    fixture.detectChanges(); expect(fixture.nativeElement.querySelector('.resultados-empresa button')).not.toBeNull();
  });
  it('muestra nueve datos, seis columnas iniciales y un desplegable con los 19 campos', () => {
    cargar(); const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.ficha dl > div').length).toBe(9); expect(el.querySelectorAll('thead th').length).toBe(7);
    el.querySelector<HTMLButtonElement>('.flecha')!.click(); fixture.detectChanges();
    expect(el.querySelectorAll('.detalle dl > div').length).toBe(19); expect(el.querySelector('.detalle')?.textContent).toContain('Sin dato');
    fixture.componentInstance.cambiarVista(); fixture.detectChanges(); expect(el.querySelectorAll('thead th').length).toBe(19); expect(el.querySelector('.flecha')).toBeNull(); expect(el.querySelector('.detalle')).toBeNull();
  });
  it('la página y el PDF conservan empresa y filtros confirmados aunque se edite el formulario', () => {
    cargar(); const c = fixture.componentInstance; c.form.patchValue({ gestion: 2025, mes: 5 }); c.pagina(2);
    const req = http.expectOne(r => r.url === base); expect(req.request.params.get('gestion')).toBe('2026'); req.flush({ data: { ...datos(), pagina: 2 } });
    c.imprimir(); const pdf = http.expectOne(r => r.url === base + '/imprimir'); expect(pdf.request.params.get('gestion')).toBe('2026'); expect(pdf.request.params.get('empresaId')).toBe('1');
    pdf.flush(new Blob(), { status: 503, statusText: 'Unavailable' });
  });
  it('valida gestión, expone errores y libera peticiones al abandonar la pestaña', () => {
    cargar(); const c = fixture.componentInstance; c.form.patchValue({ gestion: 2300 }); c.consultar(); http.expectNone(base); expect(c.error).toContain('gestión válida');
    c.form.patchValue({ gestion: 2026 }); c.consultar(); const req = http.expectOne(r => r.url === base); fixture.destroy(); expect(req.cancelled).toBeTrue();
  });
});
