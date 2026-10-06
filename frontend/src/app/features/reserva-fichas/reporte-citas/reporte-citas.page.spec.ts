import { CommonModule } from '@angular/common';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { IonicModule } from '@ionic/angular';
import { Observable, of, throwError } from 'rxjs';
import { Reserva } from '../../../core/models/reserva.model';
import { MedicoService } from '../../../core/services/medico.service';
import { ReservaService } from '../../../core/services/reserva.service';
import { ToastService } from '../../../shared/services/toast.service';
import { ReporteCitasPage } from './reporte-citas.page';

const reserva = (extra: Partial<Reserva> & Pick<Reserva, 'rsr_id'>): Reserva => ({
  rsr_persona_id: 1, rsr_medico_id: 1, rsr_consultorio_id: 1, rsr_especialidad_id: 1, rsr_establecimiento_id: 1,
  rsr_planificacion_id: 10, rsr_modalidad: 'presencial', rsr_fecha: '2026-10-15', rsr_hora: '08:00', rsr_turno: 'mañana',
  rsr_estado: 'confirmada', rsr_canal: 'ventanilla', rsr_observaciones: '', rsr_creado_en: '2026-10-01T00:00:00.000Z',
  rsr_persona_nombre: 'Ana Lopez', rsr_persona_documento: '123', ...extra,
} as Reserva);

describe('ReporteCitasPage', () => {
  let fixture: ComponentFixture<ReporteCitasPage>;
  let page: ReporteCitasPage;
  let el: HTMLElement;
  let rangos: { desde: string; hasta: string }[];
  let respuesta: () => Observable<Reserva[]>;
  let descargas: { nombre: string; tipo: string; contenido: string }[];
  let toasts: string[];

  beforeEach(async () => {
    rangos = []; descargas = []; toasts = [];
    respuesta = () => of([]);

    await TestBed.configureTestingModule({
      declarations: [ReporteCitasPage],
      imports: [CommonModule, FormsModule, IonicModule.forRoot({ _testing: true })],
      providers: [
        { provide: ReservaService, useValue: { reservasEnRango: (desde: string, hasta: string) => { rangos.push({ desde, hasta }); return respuesta(); } } },
        {
          provide: MedicoService,
          useValue: {
            listarMedicos: () => of([{ mdc_id: 1, mdc_nombre: 'Luis', mdc_apellido_paterno: 'Gomez' }, { mdc_id: 2, mdc_nombre: 'Marta', mdc_apellido_paterno: 'Perez' }]),
            listarEspecialidades: () => of([{ spc_id: 1, spc_nombre: 'Medicina General' }, { spc_id: 4, spc_nombre: 'Pediatría' }]),
          },
        },
        { provide: ToastService, useValue: { error: (m: string) => { toasts.push(m); return Promise.resolve(); }, exito: () => Promise.resolve() } },
      ],
    }).compileComponents();

    // Las descargas se capturan: no hay navegador que las guarde.
    (URL as unknown as { createObjectURL: (b: Blob) => string }).createObjectURL = (b: Blob) => { (globalThis as unknown as { __ultimoBlob: Blob }).__ultimoBlob = b; return 'blob:x'; };
    (URL as unknown as { revokeObjectURL: () => void }).revokeObjectURL = () => undefined;
    const crear = document.createElement.bind(document);
    (document as unknown as { createElement: (t: string) => HTMLElement }).createElement = (t: string) => {
      const e = crear(t);
      if (t === 'a') {
        (e as HTMLAnchorElement).click = () => {
          const blob = (globalThis as unknown as { __ultimoBlob: Blob }).__ultimoBlob;
          descargas.push({ nombre: (e as HTMLAnchorElement).download, tipo: blob.type, contenido: '' });
          // jsdom no trae `Blob.text()`. Se leen los bytes y se decodifican conservando el BOM
          // (`readAsText` lo descarta, y justamente el BOM es lo que Excel necesita ver en el CSV).
          const lector = new FileReader();
          lector.onload = () => {
            descargas[descargas.length - 1].contenido = new TextDecoder('utf-8', { ignoreBOM: true }).decode(lector.result as ArrayBuffer);
          };
          lector.readAsArrayBuffer(blob);
        };
      }
      return e;
    };
  });

  afterEach(() => {
    // Se restaura createElement para no contaminar a otros specs del mismo proceso.
    delete (document as unknown as { createElement?: unknown }).createElement;
  });

  function crear(citas: Reserva[] = []): void {
    respuesta = () => of(citas);
    fixture = TestBed.createComponent(ReporteCitasPage);
    page = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  const asentar = async (): Promise<void> => { for (let i = 0; i < 3; i += 1) await new Promise<void>(r => setTimeout(r, 0)); };

  it('arranca con el mes en curso y pide ese rango al backend', () => {
    crear();
    expect(page.atajoActivo).toBe('mes');
    expect(rangos.length).toBe(1);
    const hoy = new Date();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    expect(rangos[0].desde).toBe(`${hoy.getFullYear()}-${mes}-01`);
  });

  it('un atajo cambia el rango y vuelve a pedir datos', () => {
    crear();
    page.aplicarAtajo('hoy');
    expect(page.atajoActivo).toBe('hoy');
    expect(rangos[rangos.length - 1].desde).toBe(rangos[rangos.length - 1].hasta);
  });

  it('cambiar una fecha a mano suelta el atajo y recarga solo si el rango es válido', () => {
    crear();
    const antes = rangos.length;
    page.desde = '2026-10-10'; page.hasta = '2026-10-01';
    page.cambioFechas();
    expect(page.atajoActivo).toBeNull();
    expect(page.rangoValido).toBe(false);
    expect(rangos.length).toBe(antes);
    page.hasta = '2026-10-31';
    page.cambioFechas();
    expect(rangos.length).toBe(antes + 1);
  });

  it('dibuja una fila por cita, ordenada, con nombres de médico y especialidad', () => {
    crear([
      reserva({ rsr_id: 2, rsr_hora: '09:00', rsr_medico_id: 2, rsr_especialidad_id: 4, rsr_persona_nombre: 'Juan Rojas' }),
      reserva({ rsr_id: 1, rsr_hora: '08:00' }),
    ]);
    fixture.detectChanges();
    const filas = Array.from(el.querySelectorAll('tbody tr'));
    expect(filas.length).toBe(2);
    expect(filas[0].textContent).toContain('Ana Lopez');
    expect(filas[1].textContent).toContain('Dr. Perez, Marta');
    expect(filas[1].textContent).toContain('Pediatría');
  });

  it('los totales cuentan por estado y respetan los filtros', () => {
    crear([
      reserva({ rsr_id: 1, rsr_estado: 'atendida' }), reserva({ rsr_id: 2, rsr_estado: 'atendida', rsr_medico_id: 2 }),
      reserva({ rsr_id: 3, rsr_estado: 'cancelada' }),
    ]);
    expect(page.totales.find(t => t.estado === 'atendida')!.cantidad).toBe(2);
    page.filtros.medicoId = 2;
    page.armar();
    expect(page.filas.length).toBe(1);
    expect(page.totales.find(t => t.estado === 'atendida')!.cantidad).toBe(1);
    expect(page.totales.find(t => t.estado === 'cancelada')!.cantidad).toBe(0);
  });

  it('pagina de a 50 y vuelve a la primera página al filtrar', () => {
    const muchas = Array.from({ length: 120 }, (_, i) => reserva({ rsr_id: i + 1, rsr_hora: `${String(7 + (i % 10)).padStart(2, '0')}:00` }));
    crear(muchas);
    expect(page.totalPaginas).toBe(3);
    expect(page.filasPagina.length).toBe(50);
    page.irAPagina(3);
    expect(page.filasPagina.length).toBe(20);
    page.irAPagina(4);
    expect(page.pagina).toBe(3);
    page.filtros.texto = 'ana';
    page.armar();
    expect(page.pagina).toBe(1);
  });

  it('sin citas muestra el mensaje y deshabilita la exportación', () => {
    crear([]);
    fixture.detectChanges();
    expect(el.querySelector('.rep-vacio')?.textContent).toContain('No hay citas');
    expect(el.querySelector('table')).toBeNull();
  });

  it('si el backend falla muestra el error y permite reintentar', () => {
    respuesta = () => throwError(() => new Error('red'));
    fixture = TestBed.createComponent(ReporteCitasPage);
    page = fixture.componentInstance;
    el = fixture.nativeElement;
    fixture.detectChanges();
    expect(page.error).toBe(true);
    expect(el.querySelector('.rep-vacio')?.textContent).toContain('No se pudieron cargar');
    respuesta = () => of([]);
    page.cargar();
    expect(page.error).toBe(false);
  });

  it('el informe describe los filtros aplicados', () => {
    crear([reserva({ rsr_id: 1 })]);
    page.desde = '2026-10-01'; page.hasta = '2026-10-31';
    page.filtros = { medicoId: 2, especialidadId: 4, estado: 'atendida', texto: ' ana ' };
    expect(page.descripcionFiltros()).toEqual([
      'Período: del 01/10/2026 al 31/10/2026', 'Médico: Dr. Perez, Marta', 'Especialidad: Pediatría', 'Estado: Atendida', 'Búsqueda: ana',
    ]);
  });

  it('exportar a Word descarga un .doc con el contenido filtrado', async () => {
    crear([reserva({ rsr_id: 1, rsr_persona_nombre: '<b>X</b>' })]);
    page.desde = '2026-10-01'; page.hasta = '2026-10-31';
    page.exportarWord();
    await asentar();
    expect(descargas.length).toBe(1);
    expect(descargas[0].nombre).toBe('citas-del-01-10-2026-al-31-10-2026.doc');
    expect(descargas[0].tipo).toBe('application/msword');
    expect(descargas[0].contenido).toContain('Reporte de citas');
    expect(descargas[0].contenido).toContain('&lt;b&gt;X&lt;/b&gt;');
    expect(descargas[0].contenido).not.toContain('<b>X</b>');
  });

  it('exportar a CSV descarga con BOM y encabezados', async () => {
    crear([reserva({ rsr_id: 1 })]);
    page.exportarCsv();
    await asentar();
    expect(descargas[0].nombre.endsWith('.csv')).toBe(true);
    expect(descargas[0].contenido.charCodeAt(0)).toBe(0xFEFF);
    expect(descargas[0].contenido).toContain('Fecha;Hora;Paciente');
  });

  it('no exporta nada si no hay citas y avisa', async () => {
    crear([]);
    page.exportarWord();
    await asentar();
    expect(descargas.length).toBe(0);
    expect(toasts).toEqual(['No hay citas para exportar']);
  });
});
