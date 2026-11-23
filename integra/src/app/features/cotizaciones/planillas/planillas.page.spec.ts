import { TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { EMPTY } from 'rxjs';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { RouterTestingModule } from '@angular/router/testing';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { PlanillasPage } from './planillas.page';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { GestionPlanillasService } from './gestion-planillas.service';
import { DeclaracionGestion } from './gestion-planillas.model';

describe('Gestión de Planillas: revisión', () => {
  let api: jasmine.SpyObj<GestionPlanillasService>;
  beforeEach(() => {
    api = jasmine.createSpyObj('GestionPlanillasService', ['sesion', 'empresas', 'listar', 'detalle', 'buscar', 'verificar', 'decidir', 'reciboExcel']);
    api.sesion.and.returnValue(of({ puedeRevisar: true, nombre: 'Revisor' })); api.empresas.and.returnValue(of([]));
    api.listar.and.returnValue(of({ registros: [], total: 0, pagina: 1, paginas: 1, resumen: { pendientes: 0, dentro: 0, mora: 0, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11', puedeRevisar: true }));
    TestBed.configureTestingModule({ declarations: [PlanillasPage, SeguimientoPlanillasComponent], imports: [CommonModule, FormsModule, RouterTestingModule, IonicModule.forRoot({ mode: 'md' })], providers: [{ provide: TiempoRealPlanillasService, useValue: { observar: () => EMPTY } },{ provide: GestionPlanillasService, useValue: api }] });
  });
  const declaracion = (): DeclaracionGestion => ({ id: 'exacto', codigo: 'COT-01-QA', empresaId: 1, periodo: '2026-09', recibidoEn: '2026-10-31T14:00:00-04:00', diaPresentacion: '2026-10-31', fechaLimite: '2026-10-31', estado: 'PENDIENTE', revision: 0, total: '330.01', datos: { razonSocial: 'Empresa QA', codigoPatronal: null, dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00' }, pagoVerificado: null, situacion: { fueraPlazo: false, presentacionTardia: false, pagoTardio: false, pago: 'Pendiente' }, requisitos: [], impedimentos: ['Formulario COT-01'], permisos: { revisar: true }, funcionarioActual: 'Revisor', verificaciones: [], decision: null });
  it('descarga el Excel del recibo emitido y libera la URL temporal', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    c.declaracion = { ...declaracion(), estado: 'APROBADA', decision: { tipo: 'APROBADA', funcionario: 'Revisor', fecha: '2026-11-17', motivo: '', recibo: { id: 'r1', numero: 'REC-001', fecha: '2026-11-17', total: '330.01', datos: { saldo: '0.00', af06: {} } } } };
    const blob = new Blob(['recibo'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    api.reciboExcel.and.returnValue(of(blob));
    spyOn(URL, 'createObjectURL').and.returnValue('blob:recibo-af06');
    spyOn(URL, 'revokeObjectURL');
    const click = spyOn(HTMLAnchorElement.prototype, 'click');
    void c.descargarReciboExcel(); flushMicrotasks();
    expect(api.reciboExcel).toHaveBeenCalledWith('exacto'); expect(click).toHaveBeenCalled();
    tick(1000); expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:recibo-af06'); fixture.destroy();
  }));
  it('bloquea la aprobación si el comprobante no cubre el total', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance;
    c.declaracion = { ...declaracion(), total: '330.00', impedimentos: [], pagoVerificado: { banco: 'QA', comprobante: 'QA', fechaPago: '2026-10-30', fechaPresencial: '2026-10-30', monto: '300.00' } };
    c.pago = { ...c.declaracion.pagoVerificado! };
    expect(c.aprobarHabilitado).toBeFalse();
    c.prepararDecision('APROBADA'); expect(c.confirmacion).toBeNull(); fixture.destroy();
  });
  it('muestra banco y fecha presencial bloqueados usando el día del servidor en Bolivia', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const r = { tipo: 'PAGO' as const, nombre: 'Boleta bancaria', origen: 'PRESENCIAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null };
    api.detalle.and.returnValue(of({ ...declaracion(), requisitos: [r], parametrosPago: { banco: 'Banco Unión S.A.', fechaServidor: '2026-11-18T03:59:59Z' } }));
    c.cargar('exacto'); fixture.detectChanges();
    const campos = fixture.nativeElement.querySelectorAll('fieldset input') as NodeListOf<HTMLInputElement>;
    expect(campos[0].value).toBe('Banco Unión S.A.'); expect(campos[0].readOnly).toBeTrue();
    expect(campos[3].value).toBe('2026-11-17'); expect(campos[3].readOnly).toBeTrue();
    expect(campos[2].readOnly).toBeFalse(); expect(c.cambiosSinGuardar).toBeFalse();
    tick(2000); fixture.detectChanges();
    expect(campos[3].value).toBe('2026-11-18'); expect(c.cambiosSinGuardar).toBeFalse();
    fixture.destroy();
  }));
  it('conserva el banco y la fecha de un comprobante ya recibido al consultarlo otro día', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const registrado = { banco: 'Banco histórico', fechaPago: '2026-10-29', fechaPresencial: '2026-10-30', comprobante: 'ORIGINAL', monto: '330.01' };
    api.detalle.and.returnValue(of({ ...declaracion(), pagoVerificado: registrado, parametrosPago: { banco: 'Banco Unión S.A.', fechaServidor: '2026-11-18T03:59:59Z' } }));
    c.cargar('exacto'); fixture.detectChanges(); tick(2000);
    expect(c.pago).toEqual(registrado); expect(c.cambiosSinGuardar).toBeFalse(); fixture.destroy();
  }));
  it('permite verificación presencial sin selector de archivos y no confirma un fallo de red', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance;
    const r = { tipo: 'COT01' as const, nombre: 'Formulario COT-01', origen: 'DIGITAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null };
    c.declaracion = { ...declaracion(), requisitos: [r] }; fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('input[type=file]')).toBeNull();
    const checkbox = fixture.nativeElement.querySelector('.verificacion input[type=checkbox]') as HTMLInputElement;
    expect(checkbox.disabled).toBeFalse();
    api.verificar.and.returnValue(throwError(() => ({ status: 503 })));
    checkbox.click(); fixture.detectChanges();
    expect(api.verificar).toHaveBeenCalled(); expect(c.verificados).toBe(0); expect(checkbox.checked).toBeFalse(); expect(c.error).toBeTruthy(); fixture.destroy();
  });
  it('selecciona empresas con teclado y permite limpiar sin conservar el historial anterior', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance;
    c.empresas = [{ id: 4, razonSocial: 'Empresa real QA', nit: 'QA' }]; c.sugerenciasAbiertas = true;
    c.teclaEmpresa(new KeyboardEvent('keydown', { key: 'ArrowDown' })); c.teclaEmpresa(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(c.empresa?.id).toBe(4); expect(c.sugerenciasAbiertas).toBeFalse();
    c.limpiarEmpresa(); expect(c.empresa).toBeNull(); expect(c.textoEmpresa).toBe(''); fixture.destroy();
  });
  it('al abrir otro expediente limpia confirmación, motivos y observaciones anteriores', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance;
    c.declaracion = declaracion(); c.confirmacion = 'RECHAZADA'; c.motivo = 'Incidencia de otro expediente'; c.observaciones.COT01 = 'Anterior';
    api.detalle.and.returnValue(of({ ...declaracion(), id: 'otro', requisitos: [] })); c.cargar('otro');
    expect(c.confirmacion).toBeNull(); expect(c.motivo).toBe(''); expect(c.observaciones).toEqual({}); expect(c.problemasDocumentales).toEqual([]); fixture.destroy();
  });
  it('renderiza sólo las tres pestañas solicitadas y transfiere el identificador sin otra búsqueda', () => {
    const fixture = TestBed.createComponent(PlanillasPage); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.pestanas button').length).toBe(3);
    api.detalle.and.returnValue(of(declaracion())); fixture.componentInstance.abrir('exacto', 'seguimiento'); fixture.detectChanges();
    expect(api.detalle).toHaveBeenCalledWith('exacto'); expect(api.buscar).not.toHaveBeenCalled(); expect(fixture.componentInstance.vista).toBe('revision');
    expect(fixture.nativeElement.textContent).toContain('Empresa QA'); fixture.destroy();
  });
  it('conserva la navegación local y el retiro remoto de declaración manual y tesorería', () => {
    const fixture = TestBed.createComponent(PlanillasPage); fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(elemento.querySelectorAll<HTMLButtonElement>('.pestanas button'));
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual(['Seguimiento de Planillas', 'Búsqueda General de Declaratoria', 'Historial de Empresa']);
    const pagina = fixture.componentInstance as unknown as Record<string, unknown>;
    for (const metodo of ['abrirNuevaPlanillaManual', 'guardarPlanillaManual', 'cargarRecibosTesoreria', 'confirmarEmisionReciboOficial']) expect(pagina[metodo]).toBeUndefined();
    expect(elemento.querySelector('.manual-container, .tesoreria-container')).toBeNull();
    tabs[1].click(); fixture.detectChanges(); expect(fixture.componentInstance.vista).toBe('revision');
    expect(elemento.querySelector('.buscar-codigo')).not.toBeNull();
    tabs[2].click(); fixture.detectChanges(); expect(fixture.componentInstance.vista).toBe('historial');
    fixture.destroy();
  });
  it('bloquea aprobar incompletas pero permite confirmar un rechazo con motivo', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance; c.declaracion = declaracion();
    expect(c.aprobarHabilitado).toBeFalse(); c.prepararDecision('RECHAZADA'); c.confirmarRevision = true; c.confirmar(); expect(api.decidir).not.toHaveBeenCalled();
    c.motivo = 'Falta COT-01'; api.decidir.and.returnValue(of({ ...declaracion(), estado: 'RECHAZADA' })); c.confirmar(); expect(api.decidir).toHaveBeenCalled(); expect(c.confirmacion).toBeNull(); fixture.destroy();
  });
  it('no permite revisar una decisión final ni aprobar con cambios de pago sin guardar', () => {
    const fixture = TestBed.createComponent(PlanillasPage); const c = fixture.componentInstance; c.declaracion = { ...declaracion(), impedimentos: [], pagoVerificado: { ...c.pago, monto: '330.01' } };
    c.pago = { ...c.declaracion.pagoVerificado! };
    expect(c.aprobarHabilitado).toBeTrue(); c.pago.comprobante = 'Cambio no guardado'; expect(c.aprobarHabilitado).toBeFalse();
    c.declaracion.estado = 'APROBADA'; expect(c.editable).toBeFalse(); c.prepararDecision('RECHAZADA'); expect(c.confirmacion).toBeNull(); fixture.destroy();
  });
  it('mantiene accesibles las tres pestañas y contiene el ancho de las pantallas', async () => {
    const fixture = TestBed.createComponent(PlanillasPage); fixture.detectChanges(); await fixture.whenStable();
    const elemento = fixture.nativeElement as HTMLElement;
    elemento.style.display = 'block'; elemento.style.width = `${window.innerWidth}px`; elemento.style.height = '900px';
    if (!customElements.get('ion-content')) {
      await Promise.race([customElements.whenDefined('ion-content'), new Promise<void>(r => setTimeout(r, 100))]);
    }
    const contenido = elemento.querySelector('ion-content') as (HTMLElement & { componentOnReady?: () => Promise<unknown> }) | null;
    if (contenido?.componentOnReady) {
      await Promise.race([contenido.componentOnReady(), new Promise<void>(r => setTimeout(r, 100))]);
    }
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    for (const vista of ['seguimiento', 'revision', 'historial'] as const) {
      fixture.componentInstance.vista = vista;
      if (vista === 'revision') fixture.componentInstance.declaracion = declaracion();
      fixture.detectChanges(); await fixture.whenStable();
      const gestion = elemento.querySelector('.gestion') as HTMLElement;
      expect(gestion.scrollWidth).withContext(`${vista} en ${window.innerWidth}px`).toBeLessThanOrEqual(gestion.clientWidth + 1);
      elemento.querySelectorAll('.pestanas button').forEach(b => {
        const r = b.getBoundingClientRect(); expect(r.width).toBeGreaterThan(75); expect(r.height).toBeGreaterThanOrEqual(42);
      });
    }
    fixture.destroy();
  });
});
