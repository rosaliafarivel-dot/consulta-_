import { Subject, of, throwError } from 'rxjs';
import { HistorialActividad, IncapacidadesService, UsuariosHistorial } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { HistorialActividadPage } from './historial-actividad.page';

describe('HistorialActividadPage', () => {
  const resumen: UsuariosHistorial = { acciones: [{ codigo: 'emitir', nombre: 'Emitió el certificado' }],
    usuarios: [{ usuario: 'Ana Núñez <b>', rol: null, total: 60, ultima: '2026-12-24T01:05:00Z' }, { usuario: 'Luis', rol: null, total: 1, ultima: '2026-12-20T01:05:00Z' }] };
  const detalle: HistorialActividad = { total: 60, porPagina: 50,
    filas: [{ id: 'c1', fechaHora: '2026-12-24T01:05:00Z', usuario: 'Ana Núñez <b>', rol: null, accion: 'Emitió el certificado', certificado: 'CIT-1', asegurado: 'Luz <i>', detalle: null }] };
  let api: jasmine.SpyObj<IncapacidadesService>;
  let pagina: HistorialActividadPage;

  beforeEach(() => {
    api = jasmine.createSpyObj<IncapacidadesService>('api', ['historial', 'historialUsuarios', 'historialExcel']);
    api.historialUsuarios.and.returnValue(of(resumen));
    api.historial.and.returnValue(of(detalle));
    pagina = new HistorialActividadPage(api, {} as ToastService);
  });

  it('no consulta con las fechas al revés', () => {
    pagina.desde = '2026-12-10'; pagina.hasta = '2026-12-01';
    pagina.buscar();
    expect(api.historialUsuarios).not.toHaveBeenCalled();
    expect(pagina.error).toContain('Hasta');
  });

  it('muestra la actividad solo al abrir un usuario y la oculta al volver a hacer clic', () => {
    pagina.buscar();
    expect(api.historial).not.toHaveBeenCalled();
    pagina.alternar('Luis');
    expect(pagina.abierto).toBe('Luis');
    expect(api.historial.calls.mostRecent().args[0].usuario).toBe('Luis');
    pagina.alternar('Luis');
    expect(pagina.abierto).toBe('');
    expect(pagina.detalle).toBeUndefined();
  });

  it('no muestra la respuesta de un usuario que ya se cerró', () => {
    const lenta = new Subject<HistorialActividad>();
    api.historial.and.returnValue(lenta);
    pagina.buscar();
    pagina.alternar('Luis');
    api.historial.and.returnValue(new Subject<HistorialActividad>());
    pagina.alternar('Ana Núñez <b>');
    lenta.next(detalle);
    expect(pagina.detalle).toBeUndefined();
  });

  it('al cambiar de página conserva los filtros ya buscados', () => {
    pagina.accion = 'emitir';
    pagina.buscar();
    pagina.alternar('Luis');
    pagina.accion = '';
    pagina.cargarDetalle(2);
    expect(api.historial.calls.mostRecent().args).toEqual([jasmine.objectContaining({ usuario: 'Luis', accion: 'emitir' }), 2]);
  });

  it('busca usuarios sin importar tildes ni mayúsculas', () => {
    pagina.buscar();
    pagina.textoUsuario = 'nunez ANA';
    expect(pagina.visibles.map(u => u.total)).toEqual([60]);
  });

  it('explica cuando el usuario no es administrador', () => {
    api.historialUsuarios.and.returnValue(throwError(() => ({ status: 403 })));
    pagina.buscar();
    expect(pagina.error).toContain('Solo un administrador');
  });

  it('imprime con la hora de Bolivia y sin interpretar los textos como código', () => {
    let html = '';
    spyOn(window, 'open').and.returnValue({ document: { open: () => undefined, close: () => undefined, write: (t: string) => { html += t; } },
      focus: () => undefined, print: () => undefined } as unknown as Window);
    pagina.buscar();
    pagina.alternar('Ana Núñez <b>');
    pagina.imprimir();
    expect(html).toContain('23/12/2026');
    expect(html).toContain('21:05');
    expect(html).toContain('Usuario: Ana Núñez &lt;b&gt;');
    expect(html).toContain('Luz &lt;i&gt;');
  });
});
