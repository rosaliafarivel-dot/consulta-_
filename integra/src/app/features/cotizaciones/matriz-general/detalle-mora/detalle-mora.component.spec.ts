import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DetalleMoraComponent } from './detalle-mora.component';
import { ConsultaDetalleMora, EmpresaMora } from './detalle-mora.model';

registerLocaleData(localeEs, 'es');

describe('Detalle Mora', () => {
  let fixture: ComponentFixture<DetalleMoraComponent>, http: HttpTestingController;
  const url = '/api/cotizaciones/reportes/detalle-mora';
  const empresa = (extra: Partial<EmpresaMora> = {}): EmpresaMora => ({
    empresaId: 1, numeroPatronal: '730-01-0001', nombreEmpresa: 'Caminos SRL', nit: '123', tipo: 'Privada', ultimoPeriodoCancelado: 'diciembre 2025',
    periodosEnMora: 'enero 2026 - octubre 2026 (10 meses)', cantidadMesesMora: 10, montoDeuda: 1234.5,
    desgloseDeuda: { capital: 1000, actualizacionUfv: 100, intereses: 100, multas: 34.5 }, periodosSinDeclarar: 0, ufvDisponible: true,
    ultimaAccion: 'NOTA_DE_CARGO', ultimaAccionNombre: 'Nota de Cargo', diasHabilesMora: 12, documentoEmitido: false, fechaUltimaAccion: null,
    correo: 'caminos@example.com', celular: '+591 67349403', ultimaNotificacion: null, ...extra
  });
  const datos = (empresas: EmpresaMora[] = [empresa()]): ConsultaDetalleMora => ({
    fechaCorte: '2026-11-25', tipos: ['Privada', 'Pública'], empresas,
    resumen: { totalEmpresasEnMora: 5, empresasConNotaAviso: 1, empresasConNotaCargo: 2, empresasEnProcesoCoactivo: 1, empresasEnPlanPagos: 1 }
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [DetalleMoraComponent], imports: [CommonModule, FormsModule, ReactiveFormsModule, HttpClientTestingModule] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetalleMoraComponent); fixture.detectChanges();
    http.expectOne(r => r.url === url).flush({ data: datos() }); fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });

  it('muestra cuatro tarjetas y las ocho columnas incluyendo notificación', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.resumen .kpi').length).toBe(4);
    expect(el.querySelectorAll('thead th').length).toBe(8);
    expect(el.textContent).toContain('enero 2026 - octubre 2026 (10 meses)');
    expect(el.textContent).toContain('1.234,50');
    expect(el.textContent).toContain('Pendiente de notificar');
  });

  it('una tarjeta filtra por acción y un segundo clic limpia el filtro', () => {
    const c = fixture.componentInstance;
    c.filtrarPorAccion('NOTA_DE_CARGO');
    const req = http.expectOne(r => r.url === url);
    expect(req.request.params.get('accion')).toBe('NOTA_DE_CARGO');
    req.flush({ data: datos() });
    c.filtrarPorAccion('NOTA_DE_CARGO');
    const limpio = http.expectOne(r => r.url === url);
    expect(limpio.request.params.has('accion')).toBe(false);
    limpio.flush({ data: datos() });
  });

  it('despliega el desglose de la deuda y muestra estado vacío', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.deuda')!.click(); fixture.detectChanges();
    expect(el.querySelector('.desglose')?.textContent).toContain('Intereses BCB');
    fixture.componentInstance.cargar();
    http.expectOne(r => r.url === url).flush({ data: datos([]) }); fixture.detectChanges();
    expect(el.querySelector('.vacio')?.textContent).toContain('Sin empresas en mora');
  });

  it('ejecuta el barrido automático de notificaciones y muestra el resumen', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.acciones-cabecera .primario')!.click();
    const reqAuto = http.expectOne(r => r.url === `${url}/notificar-automatico` && r.method === 'POST');
    reqAuto.flush({ data: { evaluadas: 3, enviadas: 1, simuladas: 2, omitidasPorDuplicado: 1, fallidas: 0, soloSimulacion: false } });
    http.expectOne(r => r.url === url).flush({ data: datos() });
    fixture.detectChanges();
    expect(el.querySelector('.aviso')?.textContent).toContain('3 enviadas/simuladas, 1 omitidas por ya notificadas');
  });

  it('abre el modal de notificación, previsualiza el mensaje y genera enlace de WhatsApp', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.btn-notificar')!.click();
    http.expectOne(`${url}/1/vista-previa`).flush({
      data: {
        empresaId: 1, etapaAccion: 'NOTA_DE_CARGO', notificable: true,
        asunto: 'CSCyRA - Nota de Cargo', mensaje: 'Mensaje oficial de mora',
        canales: [
          { canal: 'EMAIL', destinatario: 'caminos@example.com', habilitado: true, proximamente: false },
          { canal: 'WHATSAPP', destinatario: '59167349403', habilitado: true, proximamente: false },
          { canal: 'CIUDADANIA_DIGITAL', destinatario: null, habilitado: false, proximamente: true }
        ]
      }
    });
    http.expectOne(`${url}/1/notificaciones`).flush({ data: [] });
    fixture.detectChanges();

    expect(el.querySelector('.modal-notificacion')?.textContent).toContain('Mensaje oficial de mora');
    expect(el.querySelector('.badge-proximamente')?.textContent).toContain('Próximamente');

    el.querySelector<HTMLButtonElement>('.modal-acciones .primario')!.click();
    const reqEnvio = http.expectOne(r => r.url === `${url}/1/notificar` && r.method === 'POST');
    expect(reqEnvio.request.body.canales).toEqual(['EMAIL', 'WHATSAPP']);
    reqEnvio.flush({
      data: {
        empresaId: 1, etapaAccion: 'NOTA_DE_CARGO',
        resultados: [{ canal: 'WHATSAPP', resultado: 'SIMULADO', whatsappUrl: 'https://wa.me/59167349403?text=hola' }],
        whatsappUrl: 'https://wa.me/59167349403?text=hola'
      }
    });
    http.expectOne(`${url}/1/notificaciones`).flush({ data: [] });
    http.expectOne(r => r.url === url).flush({ data: datos() });
    fixture.detectChanges();

    const waBtn = el.querySelector<HTMLAnchorElement>('.btn-whatsapp');
    expect(waBtn?.getAttribute('href')).toBe('https://wa.me/59167349403?text=hola');
  });
});
