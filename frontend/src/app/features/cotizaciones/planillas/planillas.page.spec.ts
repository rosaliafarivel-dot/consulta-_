import { ActualizacionPlanillas, TiempoRealPlanillasService } from '../../../core/services/tiempo-real-planillas.service';
import { Subject } from 'rxjs';
import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { of, throwError } from 'rxjs';
import { PlanillasPage } from './planillas.page';
import { SeguimientoPlanillasComponent } from './seguimiento-planillas.component';
import { RevisionOperacionComponent } from './revision-operacion.component';
import { GestionPlanillasService } from './gestion-planillas.service';
import { DeclaracionGestion, HistorialExpediente, OperacionPlanillas, RequisitoGestion, VerificacionGestion } from './gestion-planillas.model';
import type { ExpedienteDocumentalPortal } from './documentos-portal';
import { ThemeService } from '../../../core/services/theme.service';
import { StorageService } from '../../../core/services/storage.service';
import { NgZone } from '@angular/core';
import { CotizacionesPage } from '../cotizaciones.page';
import { ModuloService } from '../../../core/services/modulo.service';
import { DocumentosEmitidosService } from '../../../core/services/documentos-emitidos.service';

describe('Gestión de Planillas: revisión', () => {
  let api: jasmine.SpyObj<GestionPlanillasService>;
  let cambios: Subject<ActualizacionPlanillas>;
  let ionicInicializado = false;
  beforeEach(async () => {
    cambios = new Subject();
    api = jasmine.createSpyObj('GestionPlanillasService', ['sesion', 'empresas', 'listar', 'detalle', 'buscar', 'verificar', 'decidir', 'recibo', 'reciboExcel', 'comprobar', 'casoExcepcional', 'archivo', 'documentosPortal', 'historial', 'rechazadas', 'listarRechazadas', 'operacion', 'seleccion', 'iniciarOperacion', 'decidirOperacion', 'vistaRecibos', 'vistaRecibosIndividual', 'reciboInstitucionalIndividual']);
    api.sesion.and.returnValue(of({ puedeRevisar: true, nombre: 'Revisor' })); api.empresas.and.returnValue(of([]));
    api.rechazadas.and.returnValue(of([]));
    api.listarRechazadas.and.returnValue(of({ registros: [], total: 0, pagina: 1, paginas: 1 }));
    api.listar.and.returnValue(of({ registros: [], total: 0, pagina: 1, paginas: 1, resumen: { pendientes: 0, dentro: 0, mora: 0, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11', puedeRevisar: true }));
    TestBed.configureTestingModule({ declarations: [CotizacionesPage, PlanillasPage, SeguimientoPlanillasComponent, RevisionOperacionComponent], imports: [CommonModule, FormsModule, HttpClientTestingModule, RouterTestingModule, IonicModule.forRoot({ mode: 'md', animated: false })], providers: [
      { provide: TiempoRealPlanillasService, useValue: { observar: () => cambios } }, { provide: GestionPlanillasService, useValue: api },
      { provide: ModuloService, useValue: { obtenerModulos: () => of([]), obtenerMenusDeModulo: () => of([]) } },
    ] });
    if (!ionicInicializado) {
      // Cargar los componentes antes de que las pruebas de fechas activen el reloj virtual.
      const inicio = TestBed.createComponent(PlanillasPage);
      inicio.detectChanges();
      await Promise.all(['ion-content', 'ion-modal'].map(tag => customElements.whenDefined(tag)));
      const elementos = Array.from(inicio.nativeElement.querySelectorAll('ion-content, ion-modal')) as (HTMLElement & { componentOnReady: () => Promise<unknown> })[];
      await Promise.all(elementos.map(elemento => elemento.componentOnReady()));
      inicio.destroy();
      ionicInicializado = true;
    }
  });
  const declaracion = (): DeclaracionGestion => ({ id: 'exacto', codigo: 'COT-01-QA', empresaId: 1, periodo: '2026-09', recibidoEn: '2026-10-31T14:00:00-04:00', diaPresentacion: '2026-10-31', fechaLimite: '2026-10-31', estado: 'PENDIENTE', revision: 0, total: '330.01', datos: { razonSocial: 'Empresa QA', codigoPatronal: null, dependientes: 1, aporte: '330.01', complementarios: '0.00', recargos: '0.00' }, pagoVerificado: null, situacion: { fueraPlazo: false, presentacionTardia: false, pagoTardio: false, pago: 'Pendiente' }, requisitos: [], impedimentos: ['Formulario COT-01'], permisos: { revisar: true }, funcionarioActual: 'Revisor', verificaciones: [], decision: null });
  it('agrupa tres periodos, previsualiza el documento de su expediente y exige motivo y conciliación', async () => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    const navegar = spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const requisito: RequisitoGestion = { tipo: 'COT01', nombre: 'Formulario COT-01', origen: 'DIGITAL', aplica: true, disponible: true,
      verificado: false, archivos: [], verificacion: null, estadoRevision: 'EN_REVISION', fuenteDisponible: true };
    const periodos = ['2025-11', '2025-12', '2026-01'].map((periodo, i) => ({ ...declaracion(), id: 'planilla-' + i,
      periodo, codigo: 'COT-' + i, requisitos: [requisito], datos: { ...declaracion().datos,
        portal: { liquidacion: { fechaObligacionFormal: '2026-01-31', resultado: {} } } } }));
    const op: OperacionPlanillas = { id: 'operacion', empresaId: 1, estado: 'ABIERTA', revision: 0, total: '990.03', periodos,
      comprobantes: [], evidencias: [], financiera: { registrados: 0, aceptados: 0, pendientes: 0, monto: '0.00', importePendiente: '0.00', diferencia: '990.03' },
      recibo: null, bloqueo: null, cierre: { pendientes: ['Falta revisar el COT-01.'], impedimentos: ['Falta el comprobante de pago.'] } };
    api.operacion.and.returnValue(of(op));
    api.iniciarOperacion.and.returnValue(of(op));
    const filas = periodos.map(d => ({ declaracionId: d.id, periodo: d.periodo, codigo: d.codigo, importe: d.total, estado: d.estado, elegible: true }));
    api.seleccion.and.callFake((_id, ids) => of({ filas, periodos: filas.filter(f => ids.includes(f.declaracionId)),
      total: ['0.00', '330.01', '660.02', '990.03'][ids.length], operacion: null }));
    api.listar.and.returnValue(of({ registros: periodos.map((d, i) => ({ ...d, seleccionable: true, bloqueo: i
      ? { anterior: filas[0], periodoSolicitado: d.periodo, cantidad: i } : null })), total: 3, pagina: 1, paginas: 1,
      resumen: { pendientes: 3, dentro: 3, mora: 0, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11', puedeRevisar: true }));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    for (const control of Array.from(root.querySelectorAll<HTMLInputElement>('.seleccion-fila input'))) {
      control.click();
      fixture.detectChanges();
    }
    const continuar = root.querySelector<HTMLButtonElement>('.seleccion-periodos .primario')!;
    expect(continuar.textContent).toContain('Revisar 3 planillas');
    continuar.click(); fixture.detectChanges();
    expect(api.iniciarOperacion).toHaveBeenCalledOnceWith(periodos.map(d => d.id));
    expect(api.operacion).toHaveBeenCalledWith(op.id);
    expect(api.buscar).not.toHaveBeenCalled();
    expect(navegar.calls.mostRecent().args[1]?.queryParams?.['operacion']).toBe(op.id);
    expect(c.vista).toBe('revision');
    expect(root.querySelector('[aria-labelledby="titulo-busqueda-declaratoria"] app-revision-operacion')).not.toBeNull();
    expect(root.querySelector('.pestanas [aria-current=page]')?.textContent).toContain('Búsqueda General');
    const grupo = root.querySelector<HTMLDetailsElement>('.grupo')!;
    expect(grupo.querySelector('summary')?.textContent).toContain('0 de 3 revisados');
    const documentos = Array.from(grupo.querySelectorAll<HTMLDetailsElement>('details.documento'));
    expect(documentos.length).toBe(3);
    grupo.open = true;
    documentos[0].open = true;
    documentos[0].dispatchEvent(new Event('toggle'));
    documentos[1].open = true;
    expect(documentos[1].textContent).toContain('COT-1');
    expect(documentos[1].textContent).toContain('Consultar datos declarados');
    expect(documentos[1].textContent).toContain('Observaciones (opcional)');
    const visor = spyOn(c, 'abrirDocumentoPortal').and.resolveTo();
    documentos[1].querySelector<HTMLButtonElement>('.archivos button')!.click();
    expect(visor).toHaveBeenCalledWith(requisito, periodos[1], op.id);
    documentos[1].querySelector<HTMLButtonElement>('.rechazar-documento')!.click(); fixture.detectChanges();
    c.edicion(requisito, undefined, periodos[1]).motivo = '    '; fixture.detectChanges();
    expect(documentos[1].querySelector<HTMLButtonElement>('.confirmar-rechazo-documento')!.disabled).toBeTrue();
    expect(api.verificar).not.toHaveBeenCalled();
    c.cancelarRechazoDocumento(requisito, undefined, periodos[1]);
    const aceptado = { ...periodos[1], revision: 1, requisitos: [{ ...requisito, verificacion: {
      tipo: 'COT01' as const, verificado: true, inconsistencia: false, observaciones: 'OK', funcionario: 'Revisora', fecha: '2026-11-24',
    } }] };
    api.verificar.and.returnValue(of(aceptado));
    api.operacion.and.returnValue(of({ ...op, periodos: [periodos[0], aceptado, periodos[2]] }));
    c.edicion(requisito, undefined, periodos[1]).observaciones = 'OK';
    c.aceptarDocumento(requisito, undefined, periodos[1]); fixture.detectChanges();
    expect(api.verificar.calls.mostRecent().args[0]).toBe(periodos[1]);
    expect(api.verificar.calls.mostRecent().args[7]).toEqual(jasmine.objectContaining({ operacionId: op.id }));
    expect(documentos[1].open).toBeFalse();
    expect(documentos[0].open).toBeTrue();
    expect(grupo.querySelector('summary')?.textContent).toContain('1 de 3 revisados');
    const contenedor = TestBed.createComponent(CotizacionesPage);
    contenedor.detectChanges();
    contenedor.nativeElement.append(root);
    await root.querySelector('ion-content')!.componentOnReady();
    await fixture.whenStable();
    const barra = root.querySelector<HTMLElement>('.barra-revision')!;
    const indicador = root.querySelector<HTMLButtonElement>('.indicadores button')!;
    const casilla = root.querySelector<HTMLInputElement>('.seleccion-fila input')!;
    expect(barra.isConnected).toBeTrue();
    const raiz = document.documentElement;
    const oscuroAnterior = raiz.classList.contains('ion-palette-dark');
    try {
      raiz.classList.remove('ion-palette-dark');
      const fondoClaro = getComputedStyle(barra).backgroundColor;
      const tarjetaClara = getComputedStyle(indicador).backgroundColor;
      expect(fondoClaro).not.toBe('');
      expect(getComputedStyle(indicador).borderRadius).toBe('20px');
      expect(getComputedStyle(casilla).borderRadius).toBe('50%');
      raiz.classList.add('ion-palette-dark');
      expect(getComputedStyle(barra).backgroundColor).not.toBe(fondoClaro);
      expect(getComputedStyle(indicador).backgroundColor).not.toBe(tarjetaClara);
    } finally {
      raiz.classList.toggle('ion-palette-dark', oscuroAnterior);
    }
    fixture.destroy();
    contenedor.destroy();
  });

  it('habilita el recibo al recibir la última revisión y consulta el resultado al cerrar o reabrir la operación', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    spyOn(TestBed.inject(Router), 'navigate').and.resolveTo(true);
    const d = declaracion();
    const base: OperacionPlanillas = {
      id: 'op-recibo', empresaId: 1, revision: 1, estado: 'ABIERTA', total: d.total, periodos: [d],
      comprobantes: [], evidencias: [], financiera: { registrados: 1, aceptados: 1, pendientes: 0, monto: d.total, importePendiente: '0.00', diferencia: '0.00' },
      recibo: null, bloqueo: null, cierre: { pendientes: ['2026-09 · Formulario COT-01: falta revisar.'], impedimentos: [] },
    };
    api.operacion.and.returnValue(of(base));
    c.abrirOperacion(base.id);
    fixture.detectChanges();
    const raiz = fixture.nativeElement as HTMLElement;
    const emitir = () => raiz.querySelector<HTMLButtonElement>('.decision-recibo .aceptar')!;
    expect(emitir().disabled).toBeTrue();
    expect(raiz.querySelector('.pendientes-recibo')?.textContent).toContain('Formulario COT-01');

    const lista = { ...base, cierre: { pendientes: [], impedimentos: [] } };
    api.operacion.and.returnValue(of(lista));
    cambios.next({ conectado: true, cambio: true } as ActualizacionPlanillas);
    fixture.detectChanges();
    expect(emitir().disabled).toBeFalse();
    emitir().click();
    fixture.detectChanges();
    raiz.querySelector<HTMLInputElement>('.decision-recibo input[type=checkbox]')!.click();
    fixture.detectChanges();

    const recibo = { id: 'recibo-op', numero: 'REC-001', total: d.total, fecha: '2026-11-25', datos: { saldo: '0.00', af06: {} } };
    const cerrada: OperacionPlanillas = { ...lista, estado: 'APROBADA', cierre: null, recibo };
    api.decidirOperacion.and.returnValue(of(cerrada));
    api.recibo.and.returnValue(of(new Blob(['%PDF-'], { type: 'application/pdf' })));
    raiz.querySelector<HTMLButtonElement>('.decision-recibo .acciones button:last-child')!.click();
    fixture.detectChanges();
    expect(api.decidirOperacion).toHaveBeenCalledTimes(1);
    expect(emitir().textContent).toContain('Ver recibo oficial');
    emitir().click();
    flushMicrotasks();
    expect(api.recibo).toHaveBeenCalledWith(d.id);
    expect(c.visor?.nombre).toBe('REC-001.pdf');

    api.operacion.and.returnValue(of(cerrada));
    const recarga = TestBed.createComponent(PlanillasPage);
    recarga.componentInstance.abrirOperacion(base.id);
    recarga.detectChanges();
    expect(recarga.nativeElement.querySelector('.recibo-emitido')?.textContent).toContain('REC-001');
    recarga.destroy();
    fixture.destroy();
  }));

  it('abre el expediente desde Seguimiento y conserva allí los filtros y la selección de periodos', () => {
    const d = { ...declaracion(), datos: { ...declaracion().datos, codigoPatronal: 'PATRONAL QA', dependientes: 7 } };
    const fixture = TestBed.createComponent(PlanillasPage);
    api.detalle.and.returnValue(of(d));
    api.listar.and.returnValue(of({ registros: [d], total: 1, pagina: 1, paginas: 1,
      resumen: { pendientes: 1, dentro: 1, mora: 0, aprobadas: 0, rechazadas: 0 }, consultadoEn: '2026-11-11', puedeRevisar: true }));
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const seguimiento = root.querySelector('app-seguimiento-planillas')!;
    const filtro = seguimiento.querySelector<HTMLInputElement>('input[type=search]')!;
    filtro.value = 'Empresa QA';
    filtro.dispatchEvent(new Event('input'));
    expect(seguimiento.querySelector('input[type=checkbox]')).not.toBeNull();
    seguimiento.querySelector<HTMLButtonElement>('.abrir')!.click();
    fixture.detectChanges();
    const busqueda = root.querySelector('[aria-labelledby="titulo-busqueda-declaratoria"]')!;
    expect(busqueda.textContent).toContain('PATRONAL QA');
    expect(busqueda.textContent).toContain('7');
    expect(busqueda.querySelector('.selector-declaraciones input[type=checkbox]')).toBeNull();
    expect(api.listar).toHaveBeenCalledWith(jasmine.objectContaining({ ambito: 'revision', empresaId: d.empresaId }));
    fixture.componentInstance.cambiarVista('seguimiento'); fixture.detectChanges();
    expect(filtro.value).toBe('Empresa QA');
    fixture.destroy();
  });

  it('abre el historial bajo demanda, distingue borradores y muestra decisiones guardadas y cambios externos', async () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const requisito: RequisitoGestion = { tipo: 'COT01', nombre: 'Formulario COT-01', origen: 'DIGITAL', aplica: true, disponible: true,
      verificado: false, archivos: [], verificacion: null };
    const inicial = { ...declaracion(), requisitos: [requisito] };
    const vacio: HistorialExpediente = { estado: 'PENDIENTE', excepcional: false, pagina: 1, paginas: 1, revision: inicial.revision, entradas: [] };
    api.detalle.and.returnValue(of(inicial));
    api.historial.and.returnValue(of(vacio));
    c.abrir(inicial.id, 'seguimiento');
    fixture.detectChanges();
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const boton = root.querySelector<HTMLButtonElement>('#titulo-historial-expediente')!;
    const panel = root.querySelector<HTMLElement>('#historial-expediente')!;
    expect(boton.textContent).toContain('Historial del expediente');
    expect(boton.getAttribute('aria-expanded')).toBe('false');
    expect(panel.hidden).toBeTrue();
    expect(api.historial).not.toHaveBeenCalled();
    boton.click(); fixture.detectChanges();
    expect(boton.getAttribute('aria-expanded')).toBe('true');
    expect(panel.textContent).toContain('Aún no hay acciones registradas');

    c.abrirRechazoDocumento(requisito);
    c.edicion(requisito).motivo = 'El formulario está incompleto';
    fixture.detectChanges();
    expect(panel.querySelector('.historial-borrador')?.textContent).toContain('cambios sin guardar');
    expect(panel.querySelectorAll('.historial-linea li').length).toBe(0);
    expect(api.historial).toHaveBeenCalledTimes(1);

    const rechazo: VerificacionGestion = { tipo: 'COT01', verificado: false, inconsistencia: true, fecha: '2026-11-24T16:18:00Z',
      funcionario: 'Revisora QA', observaciones: 'El formulario está incompleto' };
    const revisada = { ...inicial, revision: inicial.revision + 1, requisitos: [{ ...requisito, verificacion: rechazo }] };
    const evento = { fecha: rechazo.fecha, funcionario: rechazo.funcionario, tipo: 'rechazado' as const, titulo: 'Se rechazó el documento.',
      documento: 'Formulario COT-01', estadoAnterior: null, detalle: { etiqueta: 'Motivo', texto: rechazo.observaciones } };
    api.verificar.and.returnValue(of(revisada));
    api.historial.and.returnValue(of({ ...vacio, revision: revisada.revision, entradas: [evento] }));
    c.confirmarRechazoDocumento(requisito);
    fixture.detectChanges();
    expect(panel.querySelector('.historial-borrador')).toBeNull();
    expect(panel.textContent).toContain('El formulario está incompleto');
    expect(panel.textContent).toContain('Revisora QA');
    expect(panel.querySelector('time')?.textContent).toContain('24/11/2026 12:18');
    expect(panel.querySelectorAll('.historial-linea li').length).toBe(1);
    const iconoRechazo = panel.querySelector<HTMLElement>('.historial-icono')!;
    const contenedor = TestBed.createComponent(CotizacionesPage);
    contenedor.detectChanges();
    contenedor.nativeElement.append(root);
    const html = document.documentElement;
    const temaAnterior = html.classList.contains('ion-palette-dark');
    try {
      html.classList.remove('ion-palette-dark');
      const fondoClaro = getComputedStyle(iconoRechazo).backgroundColor;
      const textoClaro = getComputedStyle(iconoRechazo).color;
      html.classList.add('ion-palette-dark');
      expect(getComputedStyle(iconoRechazo).backgroundColor).not.toBe(fondoClaro);
      expect(getComputedStyle(iconoRechazo).color).not.toBe(textoClaro);
      expect(iconoRechazo.querySelector('ion-icon')?.getAttribute('aria-hidden')).toBe('true');
    } finally {
      html.classList.toggle('ion-palette-dark', temaAnterior);
    }

    c.abrirRechazoDocumento(revisada.requisitos[0]);
    c.edicion(revisada.requisitos[0]).motivo = 'Borrador local';
    const finalizada = { ...revisada, estado: 'RECHAZADA' as const, revision: revisada.revision + 1 };
    api.detalle.and.returnValue(of(finalizada));
    api.historial.and.returnValue(of({ ...vacio, estado: finalizada.estado, revision: finalizada.revision, entradas: [
      { ...evento, titulo: 'Se rechazó la declaración.', documento: null }, evento,
    ] }));
    cambios.next({ conectado: true, cambio: true }); fixture.detectChanges();
    expect(c.actualizacionPendiente).toBeTrue();
    expect(c.edicion(revisada.requisitos[0]).motivo).toBe('Borrador local');
    expect(panel.querySelector('.historial-estado')?.textContent).toContain('Rechazada');
    expect(panel.textContent).toContain('Se rechazó la declaración.');
    expect(panel.textContent).not.toContain('Borrador local');
    boton.click(); fixture.detectChanges();
    expect(panel.hidden).toBeTrue();
    fixture.destroy();
    contenedor.destroy();
  });

  it('permite recuperar una consulta fallida y cancela el historial al abrir otro expediente', () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const inicial = declaracion();
    api.detalle.and.returnValue(of(inicial));
    api.historial.and.returnValue(throwError(() => ({ status: 503 })));
    c.abrir(inicial.id, 'seguimiento');
    c.alternarHistorial();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.historial-error')?.textContent).toContain('No se pudo cargar');
    const pendiente = new Subject<HistorialExpediente>();
    api.historial.and.returnValue(pendiente);
    root.querySelector<HTMLButtonElement>('.historial-error button')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.historial-aviso')?.textContent).toContain('Cargando');
    const nuevo = { ...inicial, id: 'otro' };
    api.detalle.and.returnValue(of(nuevo));
    c.abrir(nuevo.id, 'seguimiento');
    expect(pendiente.observed).toBeFalse();
    expect(c.historialAbierto).toBeFalse();
    expect(c.historialExpediente).toBeNull();
    fixture.destroy();
  });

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

  it('muestra el motivo de la API cuando el contenido de un comprobante está dañado', async () => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    const message = 'El archivo del comprobante está dañado. Adjunte una copia legible.';
    api.archivo.and.returnValue(throwError(() => ({ status: 422,
      error: new Blob([JSON.stringify({ error: { message } })], { type: 'application/json' }) })));
    await c.abrirArchivo({ id: 'archivo', tipo: 'PAGO', nombre: 'comprobante.pdf', mime: 'application/pdf', origen: 'PRESENCIAL' }, declaracion());
    expect(c.error).toBe(message);
    fixture.destroy();
  });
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
    expect(fixture.nativeElement.querySelector('.verificacion select')).toBeNull();
    const aceptar = fixture.nativeElement.querySelector('.aceptar-documento') as HTMLButtonElement;
    expect(aceptar.disabled).toBeFalse();
    api.verificar.and.returnValue(throwError(() => ({ status: 503 })));
    aceptar.click(); fixture.detectChanges();
    expect(api.verificar).toHaveBeenCalled(); expect(c.progresoDocumental.revisados).toBe(0);
    expect(c.estadoVisible(r)).toBe('EN_REVISION'); expect(c.error).toBeTruthy(); fixture.destroy();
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
    const r: RequisitoGestion = { tipo: 'COT01', nombre: 'COT-01', origen: 'DIGITAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null };
    c.declaracion = { ...declaracion(), requisitos: [r] }; c.confirmacion = 'RECHAZADA'; c.motivo = 'Incidencia de otro expediente'; c.edicion(r).observaciones = 'Anterior';
    api.detalle.and.returnValue(of({ ...declaracion(), id: 'otro', requisitos: [] })); c.cargar('otro');
    expect(c.confirmacion).toBeNull(); expect(c.motivo).toBe(''); expect(c.edicion(r).observaciones).toBe(''); expect(c.pendientesDocumentales).toBeFalse(); fixture.destroy();
  });
  it('renderiza las cuatro pestañas institucionales y transfiere el identificador sin otra búsqueda', () => {
    const fixture = TestBed.createComponent(PlanillasPage); fixture.detectChanges();
    expect(fixture.nativeElement.querySelectorAll('.pestanas button').length).toBe(4);
    api.detalle.and.returnValue(of(declaracion())); fixture.componentInstance.abrir('exacto', 'seguimiento'); fixture.detectChanges();
    expect(api.detalle).toHaveBeenCalledWith('exacto'); expect(api.buscar).not.toHaveBeenCalled(); expect(fixture.componentInstance.vista).toBe('revision');
    expect(fixture.nativeElement.textContent).toContain('Empresa QA'); fixture.destroy();
  });
  it('conserva la navegación local y el retiro remoto de declaración manual y tesorería', () => {
    const fixture = TestBed.createComponent(PlanillasPage); fixture.detectChanges();
    const elemento = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(elemento.querySelectorAll<HTMLButtonElement>('.pestanas button'));
    expect(tabs.map(tab => tab.textContent?.trim())).toEqual([
      'Seguimiento de Planillas', 'Búsqueda General de Declaratoria', 'Historial de Empresa', 'Historial de declaraciones rechazadas',
    ]);
    const pagina = fixture.componentInstance as unknown as Record<string, unknown>;
    for (const metodo of ['abrirNuevaPlanillaManual', 'guardarPlanillaManual', 'cargarRecibosTesoreria', 'confirmarEmisionReciboOficial']) expect(pagina[metodo]).toBeUndefined();
    expect(elemento.querySelector('.manual-container, .tesoreria-container')).toBeNull();
    tabs[1].click(); fixture.detectChanges(); expect(fixture.componentInstance.vista).toBe('revision');
    expect(elemento.querySelector('.buscar-codigo')).not.toBeNull();
    tabs[2].click(); fixture.detectChanges(); expect(fixture.componentInstance.vista).toBe('historial');
    fixture.destroy();
  });
  it('impide ambas decisiones con documentos pendientes y exige motivo para confirmar el rechazo global', () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const r: RequisitoGestion = { tipo: 'COT01', nombre: 'COT-01', origen: 'DIGITAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null };
    c.declaracion = { ...declaracion(), requisitos: [r] };
    const root = fixture.nativeElement as HTMLElement;
    c.vista = 'revision'; fixture.detectChanges();
    for (const tipo of ['APROBADA', 'RECHAZADA'] as const) {
      c.prepararDecision(tipo);
      expect(c.confirmacion).toBeNull();
    }
    fixture.detectChanges();
    expect(root.querySelector('.documento-pendiente')).not.toBeNull();
    expect(root.textContent).toContain('Existen documentos pendientes de revisión');
    expect(c.desplegados.has('COT01-principal')).toBeTrue();
    r.verificacion = { tipo: r.tipo, inconsistencia: true, verificado: false, observaciones: 'No se presentó', funcionario: 'QA', fecha: '2026-11-20' };
    c.prepararDecision('RECHAZADA'); c.confirmarRevision = true;
    for (const motivo of ['', ' \t\n ']) {
      c.motivo = motivo; c.confirmar(); expect(api.decidir).not.toHaveBeenCalled();
    }
    c.motivo = '  Falta COT-01  '; api.decidir.and.returnValue(of({ ...declaracion(), estado: 'RECHAZADA' }));
    c.confirmar(); expect(api.decidir).toHaveBeenCalledWith(jasmine.any(Object), 'RECHAZADA', 'Falta COT-01', jasmine.any(String));
    expect(c.confirmacion).toBeNull(); fixture.destroy();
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

  it('elimina el registro intermedio vacío, conserva el borrador vecino y confirma antes de eliminar datos', async () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const v: VerificacionGestion = { tipo: 'PLANILLAS', instancia: 'a', verificado: false, inconsistencia: false, observaciones: '', funcionario: 'QA', fecha: '2026-11-20' };
    const medio = { ...v, instancia: 'b' }, ultimo = { ...v, instancia: 'c' };
    const r: RequisitoGestion = { tipo: 'PLANILLAS', nombre: 'Planilla', origen: 'DIGITAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null, adicionales: [v, medio, ultimo] };
    const d = { ...declaracion(), excepcional: true, justificacionExcepcional: 'Una excepción', requisitos: [r] };
    api.detalle.and.returnValue(of(d)); c.abrir(d.id, 'seguimiento'); fixture.detectChanges(); await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const adicional = root.querySelector('#resumen-PLANILLAS-c')!.parentElement as HTMLDetailsElement;
    adicional.open = true; adicional.dispatchEvent(new Event('toggle')); fixture.detectChanges();
    c.edicion(r, ultimo).observaciones = 'Se conserva';
    adicional.open = false; adicional.dispatchEvent(new Event('toggle')); fixture.detectChanges();
    expect(c.cierreHabilitado).toBeFalse();
    const confirmar = spyOn(window, 'confirm').and.returnValue(false);
    c.verificar(r, undefined, 'RETIRAR');
    expect(api.verificar).not.toHaveBeenCalled();
    expect(root.querySelectorAll('.retirar-documento').length).toBe(3);
    const dosAdicionales = { ...d, revision: 1, requisitos: [{ ...r, adicionales: [v, ultimo] }] };
    api.verificar.and.returnValue(of(dosAdicionales));
    root.querySelector<HTMLButtonElement>('button[aria-label="Eliminar Planilla N.º 3"]')!.click();
    fixture.detectChanges();
    expect(confirmar).not.toHaveBeenCalled();
    expect(api.verificar.calls.mostRecent().args[7]).toEqual(jasmine.objectContaining({ instancia: 'b', confirmarRetiro: false }));
    expect(c.progresoDocumental.adicionales).toBe(2);
    expect(root.querySelector('#resumen-PLANILLAS-c')?.textContent).toContain('N.º 3');
    expect(c.edicion(r, ultimo).observaciones).toBe('Se conserva');

    c.cambiarExcepcional(false); expect(api.casoExcepcional).not.toHaveBeenCalled();
    expect(c.errorDesactivacion).toContain('Retire individualmente');
    c.verificar(r, ultimo, 'RETIRAR');
    expect(confirmar).toHaveBeenCalledTimes(1);
    expect(api.verificar).toHaveBeenCalledTimes(1);
    confirmar.and.returnValue(true);
    const unoAdicional = { ...d, revision: 2, requisitos: [{ ...r, adicionales: [v] }] };
    api.verificar.and.returnValue(of(unoAdicional));
    c.verificar(r, ultimo, 'RETIRAR');
    expect(api.verificar.calls.mostRecent().args[7]).toEqual(jasmine.objectContaining({ instancia: 'c', confirmarRetiro: true }));
    expect(c.progresoDocumental.adicionales).toBe(1);
    api.casoExcepcional.and.returnValue(of({ ...d, excepcional: false, justificacionExcepcional: null, requisitos: [{ ...r, adicionales: [] }] }));
    c.cambiarExcepcional(false); fixture.detectChanges();
    expect(api.casoExcepcional).toHaveBeenCalledWith(unoAdicional, false, '', true);
    expect(fixture.nativeElement.querySelector('details.adicional')).toBeNull(); fixture.destroy();
  });

  it('enfoca la explicación pendiente desde aprobar y rechazar y habilita el cierre sólo después de guardarla', async () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const r: RequisitoGestion = { tipo: 'PLANILLAS', nombre: 'Planilla', origen: 'DIGITAL', aplica: true, disponible: true, verificado: true, archivos: [],
      verificacion: { tipo: 'PLANILLAS', verificado: true, inconsistencia: false, observaciones: '', funcionario: 'QA', fecha: '2026-11-20' } };
    const inicial = { ...declaracion(), impedimentos: [], requisitos: [r], pagoVerificado: { ...c.pago, monto: '330.01' } };
    const root = fixture.nativeElement as HTMLElement;
    root.style.height = '900px';
    api.detalle.and.returnValue(of(inicial)); c.abrir(inicial.id, 'seguimiento'); fixture.detectChanges(); await fixture.whenStable();
    const activado = { ...inicial, excepcional: true };
    api.casoExcepcional.and.returnValue(of(activado));
    root.querySelector<HTMLElement>('.activar-excepcional')!.click(); fixture.detectChanges();
    expect(api.casoExcepcional).toHaveBeenCalledWith(inicial, true, '', false);
    const campo = root.querySelector<HTMLTextAreaElement>('#explicacion-excepcional')!;
    const aprobar = root.querySelector<HTMLButtonElement>('.resultado .primario')!;
    const rechazar = root.querySelector<HTMLButtonElement>('.resultado .rechazar')!;
    expect(campo.required).toBeTrue();
    expect(campo.getAttribute('aria-invalid')).toBe('true');
    expect(root.querySelector('#error-explicacion')?.textContent).toContain('Debe registrar una explicación');
    expect(aprobar.getAttribute('aria-disabled')).toBe('true');
    expect(rechazar.getAttribute('aria-disabled')).toBe('true');
    const foco = spyOn(campo, 'focus').and.callThrough();
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    for (const boton of [aprobar, rechazar]) {
      boton.focus(); boton.click();
      expect(foco).toHaveBeenCalledWith({ preventScroll: true });
      expect(document.activeElement).withContext(`visible: ${getComputedStyle(campo).visibility}, oculto: ${!!campo.closest('[hidden], [inert]')}`).toBe(campo);
      expect(c.confirmacion).toBeNull();
    }
    c.justificacion = ' \t\n '; c.cambiarExcepcional(true); fixture.detectChanges();
    expect(api.casoExcepcional).toHaveBeenCalledTimes(1);
    c.justificacion = '  Cotejo fuera del ciclo habitual.  '; fixture.detectChanges();
    expect(c.cierreHabilitado).toBeFalse();
    api.casoExcepcional.and.returnValue(of({ ...activado, revision: 2, justificacionExcepcional: 'Cotejo fuera del ciclo habitual.' }));
    c.cambiarExcepcional(true); fixture.detectChanges();
    expect(root.querySelector('#error-explicacion')).toBeNull();
    expect(aprobar.getAttribute('aria-disabled')).toBeNull();
    expect(rechazar.getAttribute('aria-disabled')).toBeNull();
    aprobar.click(); expect(c.confirmacion).toBe('APROBADA');
    expect(api.decidir).not.toHaveBeenCalled();
    fixture.destroy();
  });

  it('confirma decisiones independientes y sólo contabiliza como revisado un rechazo con texto', async () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const principal: VerificacionGestion = { tipo: 'COT01', verificado: false, inconsistencia: false, presentado: true, observaciones: '', funcionario: 'QA', fecha: '2026-11-20' };
    const adicional = { ...principal, instancia: 'extra', presentado: false };
    const r: RequisitoGestion = { tipo: 'COT01', nombre: 'COT-01', origen: 'DIGITAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: principal, adicionales: [adicional] };
    const inicial = { ...declaracion(), excepcional: true, justificacionExcepcional: 'Dos formularios', requisitos: [r] };
    api.detalle.and.returnValue(of(inicial)); c.abrir(inicial.id, 'seguimiento'); fixture.detectChanges(); await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    const primero = root.querySelector<HTMLDetailsElement>('#resumen-COT01-principal')!.closest('details')!;
    const extra = root.querySelector<HTMLDetailsElement>('details.adicional')!;
    primero.open = true; primero.dispatchEvent(new Event('toggle'));
    expect(c.progresoDocumental).toEqual(jasmine.objectContaining({ revisados: 0, pendientes: 2, porcentaje: 0 }));
    const aceptado = { ...r, verificado: true, verificacion: { ...principal, verificado: true } };
    const parcial = { ...inicial, revision: 1, requisitos: [aceptado] };
    api.verificar.and.returnValue(of(parcial));
    primero.querySelector<HTMLButtonElement>('.aceptar-documento')!.click(); fixture.detectChanges();
    expect(primero.open).toBeFalse();
    expect(c.progresoDocumental).toEqual(jasmine.objectContaining({ revisados: 1, aceptados: 1, pendientes: 1, porcentaje: 50 }));
    expect(c.cierreHabilitado).toBeFalse();
    extra.open = true; extra.dispatchEvent(new Event('toggle'));
    extra.querySelector<HTMLButtonElement>('.rechazar-documento')!.click(); fixture.detectChanges();
    const confirmar = extra.querySelector<HTMLButtonElement>('.confirmar-rechazo-documento')!;
    for (const motivo of ['', ' \t\n ']) {
      c.edicion(aceptado, adicional).motivo = motivo; fixture.detectChanges();
      expect(confirmar.disabled).toBeTrue(); confirmar.click(); c.confirmarRechazoDocumento(aceptado, adicional);
      expect(api.verificar).toHaveBeenCalledTimes(1);
    }
    const noPresentado = { ...adicional, inconsistencia: true, observaciones: 'Formulario incompleto' };
    api.verificar.and.returnValue(of({ ...parcial, revision: 2, requisitos: [{ ...aceptado, adicionales: [noPresentado] }] }));
    c.edicion(aceptado, adicional).motivo = '  Formulario incompleto  '; fixture.detectChanges();
    expect(confirmar.disabled).toBeFalse(); confirmar.click(); fixture.detectChanges();
    expect(api.verificar.calls.mostRecent().args).toEqual([parcial, 'COT01', false, 'Formulario incompleto', true, undefined, false, jasmine.objectContaining({ instancia: 'extra' })]);
    expect(extra.open).toBeFalse();
    expect(c.progresoDocumental).toEqual(jasmine.objectContaining({ revisados: 2, aceptados: 1, rechazados: 1, pendientes: 0, porcentaje: 100 }));
    expect(c.cierreHabilitado).toBeTrue();
    expect(c.aprobarHabilitado).toBeFalse();
    fixture.destroy();
  });

  it('al intentar aceptar un comprobante incompleto señala los campos y conserva la revisión abierta', () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const r: RequisitoGestion = { tipo: 'PAGO', nombre: 'Comprobante bancario', origen: 'PRESENCIAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null };
    c.declaracion = { ...declaracion(), requisitos: [r] };
    c.desplegados.add('PAGO-principal'); fixture.detectChanges();
    c.aceptarDocumento(r); fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelectorAll('fieldset input[aria-invalid=true]').length).toBe(3);
    expect(c.estadoVisible(r)).toBe('EN_REVISION'); expect(c.desplegados.has('PAGO-principal')).toBeTrue();
    expect(api.verificar).not.toHaveBeenCalled(); fixture.destroy();
  });

  it('marca la duplicidad local inmediatamente y muestra el conflicto histórico junto al campo', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const v: VerificacionGestion = { tipo: 'PAGO', instancia: 'a', verificado: false, inconsistencia: false, observaciones: '', funcionario: 'QA', fecha: '2026-11-20' };
    const r: RequisitoGestion = { tipo: 'PAGO', nombre: 'Comprobante', origen: 'PRESENCIAL', aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null, adicionales: [v] };
    api.comprobar.and.returnValue(of({ disponible: false, mensaje: 'Ya registrado históricamente.' }));
    c.declaracion = { ...declaracion(), excepcional: true, requisitos: [r] };
    c.editarNumero(r, undefined, ' 00banco'); c.editarNumero(r, v, '00BANCO ');
    expect(c.errorComprobante(r, v)).toContain('esta revisión documental');
    expect(c.cierreHabilitado).toBeFalse();
    c.editarNumero(r, v, '00otro'); tick(351);
    expect(c.errorComprobante(r, v)).toBe('Ya registrado históricamente.');
    expect(api.comprobar).toHaveBeenCalledWith('exacto', 'PAGO', 'a', '00otro');
    spyOn(window, 'confirm').and.returnValue(true);
    api.verificar.and.returnValue(of({ ...c.declaracion, requisitos: [{ ...r, adicionales: [] }] }));
    c.verificar(r, v, 'RETIRAR');
    expect(c.duplicidadLocal).toBeFalse();
    expect(c.progresoDocumental.adicionales).toBe(0);
    expect(c.edicion(r).pago.comprobante.trim()).toBe('00banco');
    fixture.destroy();
  }));

  it('previsualiza los tres PDF oficiales y conserva la edición aunque falle una consulta', async () => {
    const fixture = TestBed.createComponent(PlanillasPage), c = fixture.componentInstance;
    const crearUrl = spyOn(URL, 'createObjectURL').and.callThrough();
    const tipos = ['COT01', 'PLANILLAS', 'LIQUIDACION'] as const;
    const requisitos: RequisitoGestion[] = tipos.map(tipo => ({ tipo, nombre: tipo, origen: 'DIGITAL', fuenteDisponible: true,
      aplica: true, disponible: true, verificado: false, archivos: [], verificacion: null }));
    c.declaracion = { ...declaracion(), requisitos };
    c.edicion(requisitos[0]).observaciones = 'Revisión presencial aún en edición';
    fixture.detectChanges();
    const modal = fixture.nativeElement.querySelector('ion-modal.visor-modal') as HTMLElement;
    const expediente: ExpedienteDocumentalPortal = { codigo: 'COT-01-QA', gestion: 2026, mes: 9, presentadaEn: '2026-10-31T18:00:00Z', portal: {
      empresa: { razonSocial: 'Empresa QA', nit: 'QA', numeroPatronal: '001' }, formulario: { regionalMora: 'LA PAZ' },
      trabajadores: [{ ci: '0001', apellidosNombres: 'Persona QA', cargo: 'QA', diasPagados: 30, haberBasico: 3300, bonoAntiguedad: 0, otrosBonos: 0,
        totalGanado: 3300, afp: 400, liquidoPagable: 2900, esMenorSmn: false, diferenciaSmn: 0, aporteDiferencia10: 0, aporteTotalTrabajador: 330, smnVigente: 3300 }],
      totales: { totalHaberBasico: 3300, totalBonoAntiguedad: 0, totalOtrosBonos: 0, totalGanadoGlobal: 3300, subtotalPlanillaDiferencia: 0,
        totalAfp1271: 400, totalLiquidoPagable: 2900, totalConsolidadoAporte: 330 },
      liquidacion: { fechaObligacionFormal: '2026-10-31', fechaPago: '2026-11-01', fechaAnteriorPago: '2026-10-31', ufvObligacion: { valor: 3 }, ufvPago: { valor: 3 },
        parametrosInstitucionales: { tasaInteresAnualMora: 0.1, salarioCotizableUltimaPlanilla: 3300, gastosJudicialesMora: 0 },
        resultado: { esPeriodoEnMora: true, diasRetrasoMora: 1, factorUfvMora: 1, aporteBaseMora: 330, aporteActualizadoMora: 330,
          actualizacionMora: 0, interesMora: 0.01, multa10InteresMora: 0, cotizacionUltimaPlanilla: 330, cotizacionUltimaActualizada: 330,
          multa1PorcientoPlazoMora: 0, totalRecargosMora: 0.01, totalLiquidacionMora: 330.01 } },
    } };
    api.documentosPortal.and.returnValue(of(expediente));
    const emision = spyOn(TestBed.inject(DocumentosEmitidosService), 'ventanilla').and.returnValue(of(new HttpResponse({
      body: new Blob(['%PDF- original registrado'], { type: 'application/pdf' }),
      headers: new HttpHeaders({ 'X-Documento-UUID': 'registro-qa' }),
    })));
    for (const r of requisitos) {
      await c.abrirDocumentoPortal(r);
      expect(c.visor?.mime).withContext(r.tipo).toBe('application/pdf');
      const documento = crearUrl.calls.mostRecent().args[0] as Blob;
      expect((await documento.text()).slice(0, 5)).toBe('%PDF-');
      if (r.tipo === 'COT01') {
        const abierto = new Promise<void>(resolver => modal.addEventListener('ionModalDidPresent', () => resolver(), { once: true }));
        fixture.detectChanges();
        await abierto;
        const iframe = modal.querySelector<HTMLIFrameElement>('iframe[title="Documento PDF"]');
        expect(iframe?.getAttribute('src')).toBe(c.visor?.url);
        const cerrado = new Promise<void>(resolver => modal.addEventListener('ionModalDidDismiss', () => resolver(), { once: true }));
        c.cerrarVisor();
        fixture.detectChanges();
        await cerrado;
      }
      c.cerrarVisor();
    }
    expect(emision.calls.allArgs().map(argumentos => argumentos[1])).toEqual(['COT_01', 'PLANILLA_SUELDOS', 'LIQUIDACION_MORA']);
    emision.and.returnValue(throwError(() => ({ status: 503 })));
    await c.abrirDocumentoPortal(requisitos[0]);
    expect(c.error).toContain('conexión');
    expect(c.edicion(requisitos[0]).observaciones).toBe('Revisión presencial aún en edición');
    fixture.destroy();
  });

  it('aplica el tema y recupera la preferencia después de cerrar la sesión', () => {
    const storage = TestBed.inject(StorageService), zone = TestBed.inject(NgZone);
    const fixture = TestBed.createComponent(CotizacionesPage);
    fixture.detectChanges();
    const colorSuperficie = () => getComputedStyle(fixture.nativeElement).getPropertyValue('--ref-white').trim();
    const previo = localStorage.getItem('integra_tema');
    const clase = document.documentElement.classList.contains('ion-palette-dark');
    const meta = document.querySelector('meta[name="theme-color"]');
    const color = meta?.getAttribute('content');
    try {
      const tema = new ThemeService(storage, zone);
      tema.establecer('oscuro');
      expect(document.documentElement.classList.contains('ion-palette-dark')).toBeTrue();
      expect(colorSuperficie()).toBe(getComputedStyle(fixture.nativeElement).getPropertyValue('--surface-raised').trim());
      const superficieOscura = colorSuperficie();
      storage.cerrarSesion();
      const reinicio = new ThemeService(storage, zone);
      reinicio.inicializar();
      expect(reinicio.oscuroActivo()).toBeTrue();
      reinicio.alternar();
      expect(document.documentElement.classList.contains('ion-palette-dark')).toBeFalse();
      expect(colorSuperficie()).toBe(getComputedStyle(fixture.nativeElement).getPropertyValue('--surface-raised').trim());
      expect(colorSuperficie()).not.toBe(superficieOscura);
    } finally {
      if (previo === null) localStorage.removeItem('integra_tema'); else localStorage.setItem('integra_tema', previo);
      document.documentElement.classList.toggle('ion-palette-dark', clase);
      if (color) meta?.setAttribute('content', color);
      fixture.destroy();
    }
  });

  it('usa círculos azules en controles nativos e Ionic en ambos temas y conserva la selección por etiqueta', async () => {
    const root = document.documentElement;
    const oscuroAnterior = root.classList.contains('ion-palette-dark');
    const muestra = document.createElement('div');
    muestra.className = 'gestion-tema';
    muestra.style.setProperty('--seleccion-transicion', 'none');
    muestra.innerHTML = `<label><input type="checkbox">Confirmar</label>
      <label><input type="radio" name="qa-seleccion">Primero</label>
      <label><input type="radio" name="qa-seleccion">Segundo</label>
      <ion-checkbox>Control Ionic</ion-checkbox><ion-radio-group><ion-radio value="qa">Opción Ionic</ion-radio></ion-radio-group>`;
    document.body.append(muestra);
    try {
      const [casilla, primera, segunda] = Array.from(muestra.querySelectorAll('input'));
      const casillaIonic = muestra.querySelector('ion-checkbox')!;
      const radioIonic = muestra.querySelector('ion-radio')!;
      await Promise.all([casillaIonic.componentOnReady(), radioIonic.componentOnReady()]);
      const iconoCasilla = casillaIonic.shadowRoot!.querySelector('[part=container]')!;
      const iconoRadio = radioIonic.shadowRoot!.querySelector('[part=container]')!;
      const etiqueta = casilla.closest('label')!;
      for (const oscuro of [false, true]) {
        root.classList.toggle('ion-palette-dark', oscuro);
        for (const elemento of [casilla, primera, segunda, iconoCasilla, iconoRadio]) expect(getComputedStyle(elemento).borderRadius).toBe('50%');
        const bordeInicial = getComputedStyle(casilla).borderTopColor;
        etiqueta.click(); expect(casilla.checked).toBeTrue();
        expect(getComputedStyle(casilla).borderTopColor).not.toBe(bordeInicial);
        expect(getComputedStyle(casilla, '::before').backgroundColor).toBe('rgb(255, 255, 255)');
        etiqueta.click(); expect(casilla.checked).toBeFalse();
        primera.closest('label')!.click(); segunda.closest('label')!.click();
        expect(primera.checked).toBeFalse(); expect(segunda.checked).toBeTrue();
        casillaIonic.shadowRoot!.querySelector<HTMLElement>('[part=label]')!.click();
        expect(casillaIonic.checked).toBeTrue();
        casillaIonic.checked = false;
      }
      casilla.disabled = true;
      etiqueta.click(); expect(casilla.checked).toBeFalse();
    } finally {
      muestra.remove();
      root.classList.toggle('ion-palette-dark', oscuroAnterior);
    }
  });

  it('permite consultar el Historial de declaraciones rechazadas desde la pestaña interna y desde el detalle', () => {
    const versionRechazada = {
      id: 'dec-v1',
      codigo: 'NTC-LP-26-000101',
      periodo: '2026-01',
      version: 1,
      totalVersiones: 2,
      empresa: { id: 77, razonSocial: 'Ministerio Ficticio QA', nit: '10203040', numeroPatronal: '900-01-0077', tipoEmpleador: 'PUBLICO' },
      presentadoEn: '2026-02-10T10:00:00Z',
      rechazadoEn: '2026-02-11T15:30:00Z',
      funcionario: 'Revisor Institucional QA',
      motivo: 'Inconsistencia en comprobante bancario',
      observacionesInstitucionales: {
        justificacionExcepcional: 'Revisión con nota interna de auditoría',
        documentos: [{ tipo: 'PAGO', nombre: 'Comprobante de pago', estadoRevision: 'RECHAZADO', observaciones: 'Falta sello legible' }],
      },
      datosSalariales: { dependientes: 1, totalHaberBasico: 3500, totalGanadoGlobal: 3500, subtotalPlanillaGeneral: 350, subtotalPlanillaDiferencia: 0, trabajadoresBajoSmn: 0, convalidacion: { id: 'conv-1', version: 2, nombreArchivo: 'planilla.xlsx' } },
      nomina: [{ ciTrabajador: '990001', nombreTrabajador: 'Persona Ficticia', cargo: 'Técnico', haberBasico: '3500.00', totalGanado: '3500.00', montoAporte: '350.00' }],
      importes: { aporte: '350.00', complementarios: '0.00', recargos: '0.00', actualizacion: 0, intereses: 0, multas: 0, total: '350.00' },
      documentos: [],
      documentosEmitidos: [{ uuid: '00000000-0000-4000-8000-000000000099', codigo: 'DOC-2026-QA', tipo: 'COT_01', titulo: 'Formulario COT-01', version: 1, estado: 'SUSTITUIDO', emitidoEn: '2026-02-10T10:05:00Z' }],
      representantes: [{ version: 1, tipo: 'OTRO', nombre: 'Pagador Histórico QA', documento: '887766' }],
      sustituidaPor: 'dec-v2',
      versionSustituta: { id: 'dec-v2', codigo: 'NTC-LP-26-000102', version: 2, estado: 'PENDIENTE', recibidoEn: '2026-02-12T09:00:00Z' },
      estadoVigente: 'PENDIENTE',
      codigoVigente: 'NTC-LP-26-000102',
      idVigente: 'dec-v2',
    };
    api.listarRechazadas.and.returnValue(of({ registros: [versionRechazada], total: 1, pagina: 1, paginas: 1 }));
    api.rechazadas.and.returnValue(of([versionRechazada]));
    const fixture = TestBed.createComponent(PlanillasPage);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;

    const tabBtn = Array.from(root.querySelectorAll<HTMLButtonElement>('.pestanas button'))
      .find(b => b.textContent?.includes('Historial de declaraciones rechazadas'))!;
    expect(tabBtn).toBeTruthy();
    tabBtn.click();
    fixture.detectChanges();

    expect(api.listarRechazadas).toHaveBeenCalled();
    const card = root.querySelector('.version-rechazada-card')!;
    expect(card).not.toBeNull();
    expect(card.textContent).toContain('Ministerio Ficticio QA');
    expect(card.textContent).toContain('900-01-0077');
    expect(card.textContent).toContain('Pública');
    expect(card.textContent).toContain('NTC-LP-26-000101');
    expect(card.textContent).toContain('Revisor Institucional QA');
    expect(card.textContent).toContain('Inconsistencia en comprobante bancario');
    expect(card.textContent).toContain('Pagador Histórico QA');
    expect(card.textContent).toContain('NTC-LP-26-000102');
  });

  it('previsualiza automáticamente los dos recibos institucionales en revisión individual del Portal y envía la confirmación al aprobar', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    const base64Pdf = btoa('%PDF-1.4 mock');
    const reqs: RequisitoGestion[] = [
      { tipo: 'COT01', nombre: 'Formulario COT-01', origen: 'DIGITAL', aplica: true, disponible: true, verificado: true, estadoRevision: 'ACEPTADO', archivos: [], verificacion: { tipo: 'COT01', verificado: true, inconsistencia: false, observaciones: '', funcionario: 'Revisor', fecha: '2026-12-09T12:00:00Z' } },
      { tipo: 'PAGO', nombre: 'Comprobante de pago', origen: 'PRESENCIAL', aplica: true, disponible: true, verificado: true, estadoRevision: 'ACEPTADO', archivos: [], verificacion: { tipo: 'PAGO', verificado: true, inconsistencia: false, observaciones: '', funcionario: 'Revisor', fecha: '2026-12-09T12:00:00Z', pago: { banco: 'Banco Unión S.A.', comprobante: '85858585', fechaPago: '2026-12-01', fechaPresencial: '2026-12-09', monto: '330.01' } } },
    ];
    const d: DeclaracionGestion = {
      ...declaracion(),
      requiereRecibosInstitucionales: true,
      revisionRecibos: 'huella-recibos-qa',
      impedimentos: [],
      requisitos: reqs,
      pagoVerificado: { banco: 'Banco Unión S.A.', comprobante: '85858585', fechaPago: '2026-12-01', fechaPresencial: '2026-12-09', monto: '330.01' },
      montoAcreditado: '330.01',
    };
    api.detalle.and.returnValue(of(d));
    api.vistaRecibosIndividual.and.returnValue(of({
      revision: 'huella-recibos-qa',
      confirmacion: 'confirmacion-qa-64',
      archivos: [
        { tipo: 'RECIBO_INGRESO_OFICIAL', titulo: 'Recibo de Ingreso Oficial', pdf: base64Pdf },
        { tipo: 'RECIBO_PAGO_APORTES', titulo: 'Recibo de Pago de Aportes', pdf: base64Pdf },
      ],
    }));
    c.cargar(d.id);
    tick();
    fixture.detectChanges();

    expect(api.vistaRecibosIndividual).toHaveBeenCalledWith(d);
    expect(c.vistasRecibos.length).toBe(2);
    expect(c.aprobarHabilitado).toBeTrue();

    c.prepararDecision('APROBADA');
    c.confirmarRevision = true;
    api.decidir.and.returnValue(of({ ...d, estado: 'APROBADA' }));
    c.confirmar();
    tick();

    expect(api.decidir).toHaveBeenCalledWith(d, 'APROBADA', '', jasmine.any(String), 'confirmacion-qa-64');
    fixture.destroy();
  }));

  it('permite aprobar declaración del Portal aunque no se hayan previsualizado los borradores de recibo', fakeAsync(() => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    const d: DeclaracionGestion = {
      ...declaracion(),
      requiereRecibosInstitucionales: true,
      revisionRecibos: 'huella-recibos-qa',
      impedimentos: [],
      requisitos: [],
      pagoVerificado: { banco: 'Banco Unión S.A.', comprobante: '85858585', fechaPago: '2026-12-01', fechaPresencial: '2026-12-09', monto: '330.01' },
      montoAcreditado: '330.01',
    };
    api.detalle.and.returnValue(of(d));
    api.vistaRecibosIndividual.and.returnValue(throwError(() => ({ status: 503 })));
    c.cargar(d.id);
    tick();
    expect(c.vistasRecibos.length).toBe(0);
    expect(c.aprobarHabilitado).toBeTrue();

    c.prepararDecision('APROBADA');
    c.confirmarRevision = true;
    api.decidir.and.returnValue(of({ ...d, estado: 'APROBADA' }));
    c.confirmar();
    tick();

    expect(api.decidir).toHaveBeenCalledWith(d, 'APROBADA', '', jasmine.any(String));
    fixture.destroy();
  }));

  it('renderiza PDF en visor sin atributo sandbox, normaliza MIME de adjuntos y omite botones de zoom en recibos', async () => {
    const fixture = TestBed.createComponent(PlanillasPage);
    const c = fixture.componentInstance;
    const modal = fixture.nativeElement.querySelector('ion-modal.visor-modal') as HTMLElement;

    const recibido = new Blob(['%PDF-1.4\n%recibo'], { type: 'application/pdf' });
    api.reciboInstitucionalIndividual.and.returnValue(of(recibido));
    await c.abrirReciboInstitucional('uuid-recibo-1', 'Recibo de Ingreso Oficial', 'dec-1');
    const abierto = new Promise<void>(resolver => modal.addEventListener('ionModalDidPresent', () => resolver(), { once: true }));
    fixture.detectChanges();
    await abierto;

    const iframe = modal.querySelector<HTMLIFrameElement>('iframe[title="Documento PDF"]');
    expect(iframe).not.toBeNull();
    expect(iframe?.hasAttribute('sandbox')).toBeFalse();
    expect(modal.textContent).not.toContain('Reducir');
    expect(modal.textContent).not.toContain('Ajustar a ventana');

    const cerrado = new Promise<void>(resolver => modal.addEventListener('ionModalDidDismiss', () => resolver(), { once: true }));
    c.cerrarVisor();
    fixture.detectChanges();
    await cerrado;

    api.archivo.and.returnValue(of(new Blob([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], { type: 'application/octet-stream' })));
    await c.abrirArchivo({ id: 'adj-img', tipo: 'PAGO', nombre: 'comprobante.jpg', mime: 'image/jpg', origen: 'PRESENCIAL' }, declaracion());
    expect(c.visor?.mime).toBe('image/jpeg');
    expect(fixture.nativeElement.textContent).not.toContain('Ajustar al ancho');
    c.cerrarVisor();
    fixture.destroy();
  });
});
