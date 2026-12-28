import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Type } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { RouterTestingModule } from '@angular/router/testing';
import { of } from 'rxjs';
import { SECCIONES } from './almacenes-prueba.page';
import { AlmacenesPruebaModule } from './almacenes-prueba.module';
import { AlmacenesPruebaService, ContextoAlp } from './almacenes-prueba.service';
import { FuncionesPage } from './pages/funciones.page';
import { InicioPage } from './pages/inicio.page';
import { KardexPage } from './pages/kardex.page';
import { LotesPage } from './pages/lotes.page';
import { MovimientosPage } from './pages/movimientos.page';
import { ProductosPage } from './pages/productos.page';
import { ReportesPage } from './pages/reportes.page';
import { SolicitudDetallePage } from './pages/solicitud-detalle.page';
import { VencidosPage } from './pages/vencidos.page';

const permisos = { admin: true, solicitar: true, funcion: null, funcion_texto: null, verInventario: true, operar: true, verSolicitudes: true, verVencidos: true, disponer: true, cumplir: true, importar: true };
const contexto: ContextoAlp = { usuario: 'Persona de Prueba', permisos, gestiones: [2026], gestion: 2026, editable: true, avisos: [], total_avisos: 0, pendientes: { solicitudes: 0, vencidos: 0 }, hoy: '2026-12-24' };
const producto = { id: 4, codigo: 'P004', nombre: 'Harina', unidad: 'Unidad', partida: 'Alimentos', familia: 'Alimentos', precio: 6.5, stock_minimo: 100, saldo_inicial: 0, existencia: 80, valor: 520 };
const movimiento = { id: 1, fecha: '2026-12-04', tipo: 'salida', cantidad: 20, saldo_anterior: 110, saldo_nuevo: 90, referencia: 'SOL-2026-000003', observacion: '', destino: 'Sistemas', proveedor: '', usuario: '', lotes: 'L1 (20)', codigo: 'P004', nombre: 'Harina', unidad: 'Unidad' };
const solicitud = {
  id: 3, referencia: 'SOL-2026-000003', area: 'Sistemas', solicitante: 'Persona', gestion: 2026, fecha: '2026-12-04', estado: 'pendiente_jefe', estado_texto: 'Pendiente del jefe aprobador', creada_en: '2026-12-04T12:00:00Z',
  actualizada_en: '2026-12-04T12:00:00Z', atender: true, propia: false, puede_corregir: false, puede_cancelar: false, archivo: null,
  items: [{ producto_id: 4, codigo: 'P004', nombre: 'Harina', unidad: 'Unidad', partida: 'Alimentos', cantidad: 20, verificada: 110, entregada: null, observacion: '' }],
  eventos: [{ id: 1, usuario: 'Persona', etapa: 'solicitante', accion: 'enviada', observacion: 'Enviada', fecha: '2026-12-04T12:00:00Z' }],
};
const respuestas: Record<string, unknown> = {
  inicio: { resumen: { productos: 1, unidades: 80, valor: 520, bajos: 1 }, bajos: [producto], por_vencer: [{ lote: 'L1', fecha_vencimiento: '2026-12-12', cantidad: 45, vencido: true, codigo: 'P006', nombre: 'Leche', unidad: 'Unidad' }], recientes: [movimiento], familias: [{ familia: 'Alimentos', cantidad: 1 }] },
  productos: { productos: [producto], partidas: ['Alimentos'] },
  lotes: [{ id: 2, lote: 'L1', fecha_vencimiento: '2026-12-12', cantidad: 45, dias_restantes: -12, estado: 'vencido', codigo: 'P006', nombre: 'Leche', unidad: 'Unidad' }],
  movimientos: [movimiento],
  'kardex/general': { filas: [{ partida: 'Alimentos', descripcion: 'Alimentos', inicial: 0, inicial_bs: 0, final: 80, final_bs: 520 }], totales: { inicial: 0, inicial_bs: 0, final: 80, final_bs: 520 } },
  reportes: { tipo: 'inventario', titulo: 'Inventario', columnas: [{ titulo: 'Código', tipo: 'texto' }, { titulo: 'Valor', tipo: 'dinero' }], filas: [['P004', 520]], total: ['TOTAL', 520] },
  vencidos: [{ lote_id: 2, lote: 'L1', codigo: 'P006', nombre: 'Leche', unidad: 'Unidad', cantidad: 45, fecha_vencimiento: '2026-12-12', dias_vencido: 12, disposicion: null }],
  funciones: { funciones: [{ codigo: 'almacen', nombre: 'Almacenes' }], personas: [{ id: 7, nombre: 'Persona', usuario: 'persona', cargo: null, rol: 'Médico', admin: false, funcion: 'almacen', puede_importar: false }, { id: 8, nombre: 'Sin asignar', usuario: 'otra', cargo: null, rol: 'Médico', admin: false, funcion: null, puede_importar: false }] },
  'solicitudes/3': solicitud,
};

describe('Almacenes Prueba', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AlmacenesPruebaModule, HttpClientTestingModule, RouterTestingModule],
      providers: [{ provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ id: '3' })), snapshot: { paramMap: convertToParamMap({ id: '3' }), queryParamMap: convertToParamMap({}) } } }],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(AlmacenesPruebaService).contexto$.next(contexto);
  });

  const responder = async () => {
    await Promise.resolve();
    http.match(() => true).filter(p => !p.cancelled).forEach(p => p.flush({ data: respuestas[p.request.url.split('/almacenes-prueba/')[1]] }));
    await new Promise(r => setTimeout(r));
  };
  async function abrir<T>(pagina: Type<T>) {
    const f = TestBed.createComponent(pagina);
    f.detectChanges();
    await responder();
    f.detectChanges();
    return { f, texto: () => (f.nativeElement as HTMLElement).textContent ?? '' };
  }

  const casos: [Type<unknown>, string[]][] = [
    [InicioPage, ['Harina', 'Leche', 'Vencido', 'Alimentos']], [ProductosPage, ['P004', 'Editar', 'Mínimo', 'Eliminar']], [LotesPage, ['Vencido hace 12 días']],
    [MovimientosPage, ['Registrar entrada', 'No registrado']], [KardexPage, ['Ver productos', 'Total']], [ReportesPage, ['TOTAL', 'P004']], [VencidosPage, ['Indicar qué hacer']],
    [FuncionesPage, ['Persona', 'Almacenes']], [SolicitudDetallePage, ['SOL-2026-000003', 'Aprobar', 'Rechazar', 'Harina']],
  ];
  casos.forEach(([pagina, textos]) => it(`${pagina.name} muestra sus datos`, async () => {
    const { texto } = await abrir(pagina);
    textos.forEach(t => expect(texto()).toContain(t));
  }));

  it('en Usuarios salen solo las personas del almacén', async () => {
    const { f } = await abrir(FuncionesPage);
    const tabla = (f.nativeElement as HTMLElement).querySelector('table')?.textContent;
    expect(tabla).toContain('Persona');
    expect(tabla).not.toContain('Sin asignar');
  });

  it('en una gestión cerrada no ofrece cambios', async () => {
    TestBed.inject(AlmacenesPruebaService).contexto$.next({ ...contexto, editable: false });
    const { texto } = await abrir(ProductosPage);
    expect(texto()).toContain('P004');
    expect(texto()).not.toContain('Editar');
    expect(texto()).not.toContain('Nuevo producto');
  });

  it('muestra el mensaje del servidor cuando falla la carga', async () => {
    const f = TestBed.createComponent(LotesPage);
    f.detectChanges();
    http.expectOne(p => p.url.endsWith('/lotes')).flush({ error: { message: 'Revisa las fechas.' } }, { status: 400, statusText: 'Bad Request' });
    await new Promise(r => setTimeout(r));
    f.detectChanges();
    expect((f.nativeElement as HTMLElement).textContent).toContain('Revisa las fechas.');
  });

  it('las secciones de quien solicita son solo Solicitudes', () => {
    const suyos = { ...permisos, admin: false, verInventario: false, operar: false, verVencidos: false, disponer: false, cumplir: false, importar: false };
    expect(SECCIONES.filter(p => suyos[p.permiso]).map(p => p.ruta)).toEqual(['solicitudes']);
  });
});
