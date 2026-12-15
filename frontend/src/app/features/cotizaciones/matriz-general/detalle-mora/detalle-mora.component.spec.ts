import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule, registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { DetalleMoraComponent } from './detalle-mora.component';
import { DetalleEmpresaMoraComponent } from './detalle-empresa-mora.component';
import { ConsultaDetalleMora, EmpresaMora, PeriodoMora } from './detalle-mora.model';
import { IonicModule } from '@ionic/angular';
import { provideRouter } from '@angular/router';

registerLocaleData(localeEs, 'es');

describe('Detalle Mora', () => {
  let fixture: ComponentFixture<DetalleMoraComponent>, http: HttpTestingController;
  const url = '/api/cotizaciones/reportes/detalle-mora';
  const periodo: PeriodoMora = {
    periodo: '2026-01', vencimiento: '2026-02-28', ingresoMora: '2026-03-01', fechaLiquidacion: '2026-11-25',
    diasAntiguedad: 260, etapa: 'NOTA_DE_CARGO', estado: 'Nota de Cobro', tipoCalculo: 'REFERENCIAL',
    planillaDeclarada: false, planillaId: 7, planillaReferencia: '2025-12', codigoPlanilla: null,
    capital: 1000, pagos: 0, total: 1234.5, congelado: false, cargoHabilitadoDesde: null,
    ufvVencimiento: 3, ufvLiquidacion: 3.2, fechaUfv: '2026-11-24', tasa: 0.0999,
    aviso: null, cargo: null, informe: null,
    actuacion: { tipo: 'informe', estado: 'EN_PLAZO', fecha: '2026-11-28', dias: 1 }
  };
  const empresa = (extra: Partial<EmpresaMora> = {}): EmpresaMora => ({
    empresaId: 1, numeroPatronal: '730-01-0001', nombreEmpresa: 'Caminos SRL', nit: '123', tipo: 'Privada', ultimoPeriodoCancelado: 'diciembre 2025',
    periodosEnMora: 'enero 2026 - octubre 2026 (10 meses)', cantidadMesesMora: 10, primerPeriodoMora: '2026-01',
    estadoPrincipal: 'NOTA_DE_CARGO', montoDeuda: 1234.5,
    montoActualizable: 1234.5, montoCongelado: 0, deudaCompleta: true, ultimaActualizacion: '2026-11-25T12:00:00Z',
    detallePeriodos: [periodo], pendientes: [], congelamientos: [], etapas: ['NOTA_DE_CARGO'], informes: [], informesCongelables: [],
    desgloseDeuda: { capital: 1000, actualizacionUfv: 100, intereses: 100, multas: 34.5, gastosJudiciales: 0, pagos: 0 },
    periodosSinDeclarar: 0, ufvDisponible: true,
    ultimaAccion: 'NOTA_DE_CARGO', ultimaAccionNombre: 'Nota de Cobro', documentoEmitido: false, fechaUltimaAccion: null,
    correo: 'caminos@example.com', celular: '+591 67349403', ultimaNotificacion: null, ...extra
  });
  const datos = (empresas: EmpresaMora[] = [empresa()]): ConsultaDetalleMora => ({
    pagina: 1, paginas: 1, total: empresas.length,
    fechaCorte: '2026-11-25', tipos: ['Privada', 'Pública'], empresas, puedeCongelar: true,
    totalDistribucion: 5, distribucion: { MORA_INICIAL: 1, NOTA_DE_AVISO: 1, NOTA_DE_CARGO: 1,
      PROCESO_COACTIVO: 1, PLAN_DE_PAGOS: 1, CONGELAMIENTO: 0 },
    resumen: { totalEmpresasEnMora: 5, empresasConNotaAviso: 1, empresasConNotaCargo: 2, empresasEnProcesoCoactivo: 1, empresasEnPlanPagos: 1,
      empresasCongeladas: 0 }
  });
  beforeEach(async () => {
    await TestBed.configureTestingModule({ declarations: [DetalleMoraComponent, DetalleEmpresaMoraComponent],
      imports: [CommonModule, FormsModule, ReactiveFormsModule, HttpClientTestingModule, IonicModule.forRoot()],
      providers: [provideRouter([])] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DetalleMoraComponent); fixture.detectChanges();
    http.expectOne(r => r.url === url).flush({ data: datos() }); fixture.detectChanges();
  });
  afterEach(() => { fixture.destroy(); http.verify(); });

  it('muestra las seis tarjetas y una sola empresa por categoría principal', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.resumen .kpi').length).toBe(6);
    expect(el.querySelectorAll('thead th').length).toBe(7);
    expect(el.querySelector('.dona text')?.textContent).toBe('5');
    expect(el.querySelectorAll('.dona .segmento').length).toBe(5);
    expect(el.querySelector('.leyenda .porcentaje')?.textContent).toContain('20 %');
    expect(el.querySelector('tbody')?.textContent).toContain('2026-01');
    expect(el.textContent).toContain('1.234,50');
    expect(el.textContent).not.toContain('Monto congelado');
    expect(el.textContent).not.toContain('Todas las empresas');
    expect(el.querySelector('[formControlName="accion"]')).toBeNull();
  });

  it('filtra por el estado principal de la dona y conserva sus porcentajes', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.leyenda button[data-estado-mora="NOTA_DE_CARGO"]')!.click();
    const consulta = http.expectOne(r => r.url === url);
    expect(consulta.request.params.get('principal')).toBe('NOTA_DE_CARGO');
    expect(consulta.request.params.has('accion')).toBeFalse();
    consulta.flush({ data: datos() }); fixture.detectChanges();
    expect(el.querySelector('[aria-pressed="true"][data-estado-mora="NOTA_DE_CARGO"]')).not.toBeNull();
    expect(el.querySelector('.dona text')?.textContent).toBe('5');
    Array.from(el.querySelectorAll<HTMLButtonElement>('button')).find(b => b.textContent === 'Ver todas')!.click();
    const general = http.expectOne(r => r.url === url);
    expect(general.request.params.has('principal')).toBeFalse();
    general.flush({ data: datos() });
  });

  it('una tarjeta filtra y la tarjeta general recupera el listado', () => {
    const c = fixture.componentInstance;
    c.filtrarPorAccion('NOTA_DE_CARGO');
    const req = http.expectOne(r => r.url === url);
    expect(req.request.params.get('accion')).toBe('NOTA_DE_CARGO');
    req.flush({ data: datos() });
    c.filtrarPorAccion('TODAS');
    const limpio = http.expectOne(r => r.url === url);
    expect(limpio.request.params.has('accion')).toBe(false);
    limpio.flush({ data: datos() });
  });

  it('muestra cada período, consulta el histórico y vuelve al listado', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('button[aria-label="Más acciones para Caminos SRL"]')!.click(); fixture.detectChanges();
    Array.from(el.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')).find(b => b.textContent?.trim() === 'Ver detalle')!.click();
    fixture.detectChanges();
    http.expectOne(url + '/1').flush({ data: empresa() }); fixture.detectChanges();
    const tab = (nombre: string) => Array.from(el.querySelectorAll<HTMLButtonElement>('nav.pestanas button')).find(b => b.textContent?.trim() === nombre)!;
    Array.from(el.querySelectorAll<HTMLButtonElement>('.indicador')).find(b => b.textContent?.includes('Nota de Cobro'))!.click();
    fixture.detectChanges();
    expect(tab('Seguimiento de notas').getAttribute('aria-pressed')).toBe('true');
    expect(el.textContent).toContain('Referencial');
    expect(el.textContent).toContain('1 d restantes');
    el.querySelector<HTMLButtonElement>('button[aria-label="Desglose de 2026-01"]')!.click(); fixture.detectChanges();
    expect(el.querySelector('.desglose-periodo')?.textContent).toContain('Planilla #7');
    tab('Histórico de liquidaciones').click(); fixture.detectChanges();
    http.expectOne(url + '/1/historico').flush({ data: [] }); fixture.detectChanges();
    expect(el.textContent).toContain('No hay cortes registrados');
    el.querySelector<HTMLButtonElement>('.volver')!.click();
    http.expectOne(r => r.url === url).flush({ data: datos([]) }); fixture.detectChanges();
    expect(el.querySelector('.vacio')?.textContent).toContain('Sin resultados');
  });

  it('abre directamente el histórico y consulta todo el rango solicitado', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('button[aria-label="Más acciones para Caminos SRL"]')!.click(); fixture.detectChanges();
    Array.from(el.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]')).find(b => b.textContent?.trim() === 'Histórico de liquidaciones')!.click();
    fixture.detectChanges();
    http.expectOne(url + '/1').flush({ data: empresa() });
    http.expectOne(url + '/1/historico').flush({ data: [] });
    fixture.detectChanges();
    Array.from(el.querySelectorAll<HTMLButtonElement>('[aria-label="Rango del histórico"] button'))
      .find(b => b.textContent === 'Todo el historial')!.click();
    const consulta = http.expectOne(r => r.url === url + '/1/historico');
    expect(consulta.request.params.get('rango')).toBe('todo');
    consulta.flush({ data: [] });
  });

  it('ejecuta el barrido automático de notificaciones y muestra el resumen', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('.acciones-cabecera .secundario')!.click();
    const reqAuto = http.expectOne(r => r.url === `${url}/notificar-automatico` && r.method === 'POST');
    reqAuto.flush({ data: { evaluadas: 3, enviadas: 1, simuladas: 2, omitidasPorDuplicado: 1, fallidas: 0, soloSimulacion: false } });
    http.expectOne(r => r.url === url).flush({ data: datos() });
    fixture.detectChanges();
    expect(el.querySelector('.aviso')?.textContent).toContain('3 enviadas/simuladas, 1 omitidas por ya notificadas');
  });

  it('abre el modal de notificación, previsualiza el mensaje y genera enlace de WhatsApp', () => {
    const el: HTMLElement = fixture.nativeElement;
    el.querySelector<HTMLButtonElement>('button[aria-label="Notificar a Caminos SRL"]')!.click();
    http.expectOne(`${url}/1/vista-previa`).flush({
      data: {
        empresaId: 1, etapaAccion: 'NOTA_DE_CARGO', notificable: true, etapas: ['NOTA_DE_CARGO'],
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

  it('muestra el congelamiento e impide notificar una empresa con informe coactivo únicamente', () => {
    fixture.componentInstance.resultado = datos([empresa({
      etapas: ['CONGELAMIENTO'], estadoPrincipal: 'CONGELAMIENTO', ultimaAccion: 'PROCESO_COACTIVO',
      detallePeriodos: [{ ...periodo, etapa: 'PROCESO_COACTIVO', congelado: true }],
      congelamientos: [{ id: 1, fecha: '2026-11-25', registrado: '2026-11-25T12:00:00Z', responsable: 'Ana Pérez',
        referencia: null, nombreArchivo: null, corteId: 1, total: 1234.5, periodos: ['2026-01'], motivo: 'Resolución' }]
    })]);
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('.estado[data-estado-mora="CONGELAMIENTO"]')?.textContent).toContain('Congelamiento jurídico');
    expect(el.querySelector('button[aria-label="Notificar a Caminos SRL"]')).toBeNull();
  });

  it('oculta el registro de congelamiento cuando solo existe una nota de cobro', () => {
    fixture.componentInstance.abrirEmpresa(empresa(), 'juridico'); fixture.detectChanges();
    http.expectOne(url + '/1').flush({ data: empresa() }); fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelector('header .principal')).toBeNull();
    expect(el.querySelector('.alerta')?.textContent).toContain('Informe Coactivo correspondiente');
  });
});
