import { EMPTY } from 'rxjs';
import { AlertController } from '@ionic/angular';
import { AuthService } from '../../../core/services/auth.service';
import { Incapacidad, IncapacidadesService } from '../../../core/services/incapacidades.service';
import { ToastService } from '../../../shared/services/toast.service';
import { IncapacidadesPage } from './incapacidades.page';

const sesion = {
  obtenerRolActual: () => null,
  obtenerSesion: () => ({ usuario: { srs_nombre: 'Ana', srs_apellido: 'Núñez' } }),
  obtenerEstablecimientoOperacion: () => ({ stb_nombre: 'Regional Oruro - Caja de Salud de Caminos y R.A.' }),
} as unknown as AuthService;

describe('IncapacidadesPage: contingencia en el certificado', () => {
  const casos: Array<[string, string]> = [
    ['RIESGO_PROFESIONAL', 'Riesgo profesional'],
    ['ENFERMEDAD_COMUN', 'Enfermedad'],
    ['MATERNIDAD', 'Maternidad'],
    ['RIESGO_EXTRAORDINARIO', 'Riesgo extraordinario (REO) 0 %'],
  ];

  casos.forEach(([codigo, nombre]) => it(`marca solo ${nombre}`, () => {
    let html = '';
    const ventana = { document: { open: () => undefined, close: () => undefined, write: (t: string) => { html += t; } },
      focus: () => undefined, print: () => undefined, addEventListener: () => undefined, close: () => undefined };
    spyOn(window, 'open').and.returnValue(ventana as unknown as Window);
    const registrarImpresion = jasmine.createSpy().and.returnValue(EMPTY);
    const pagina = new IncapacidadesPage({ registrarImpresion } as unknown as IncapacidadesService, {} as ToastService, {} as AlertController,
      sesion);
    pagina.imprimirCit({ id: 1, numeroCertificado: 'CIT-1', fechaInicio: '2026-12-23', fechaFin: '2026-12-23',
      cantidadDias: 1, contingencia: { id: 1, codigo, nombre } } as unknown as Incapacidad);
    expect(registrarImpresion).toHaveBeenCalledOnceWith(1);
    const hoja = new DOMParser().parseFromString(html, 'text/html');
    expect(hoja.querySelector('.cit-foot .cit-qr path[d]')).not.toBeNull();
    expect(hoja.querySelector('.cit-regional')?.textContent).toBe('Regional Oruro');
    const celdas = Array.from(new DOMParser().parseFromString(html, 'text/html').querySelectorAll('.contingencies td'));
    expect(celdas.length).toBe(4);
    const marcadas = celdas.filter(c => c.querySelector('.selected'));
    expect(marcadas.length).toBe(1);
    expect(marcadas[0].textContent).toContain(nombre);
    expect(html.includes('El costo lo paga la persona asegurada')).toBe(codigo === 'RIESGO_EXTRAORDINARIO');
  }));

  it('avisa solo cuando se elige riesgo extraordinario', () => {
    const pagina = new IncapacidadesPage({} as IncapacidadesService, {} as ToastService, {} as AlertController,
      sesion);
    pagina.catalogo = { contingencias: casos.map(([codigo, nombre], i) => ({ id: i + 1, codigo, nombre })) };
    pagina.catalogoCorreccion = { ...pagina.catalogo, medicos: [], empresas: [] };
    const avisos = casos.map((_, i) => {
      pagina.form.tipoContingenciaId = pagina.formularioCorreccion.tipoContingenciaId = i + 1;
      return [pagina.extraordinario, pagina.extraordinarioCorreccion];
    });
    expect(avisos).toEqual([[false, false], [false, false], [false, false], [true, true]]);
  });

  it('pone en el QR al asegurado, quien lo genera y la fecha y hora de Bolivia, sin el diagnóstico', () => {
    const pagina = new IncapacidadesPage({} as IncapacidadesService, {} as ToastService, {} as AlertController, sesion);
    const texto = pagina.textoQrCit({ numeroCertificado: 'CIT-1', diagnosticoTexto: 'Reservado',
      asegurado: { nombreCompleto: 'Peña Ruiz, Luz', matricula: '00-TEST', documento: '999' } } as unknown as Incapacidad,
    new Date('2026-12-24T01:05:00Z'));
    expect(texto.split('\n').slice(1)).toEqual(['Certificado: CIT-1', 'Asegurado: Peña Ruiz, Luz', 'Matrícula: 00-TEST',
      'Generado por: Ana Núñez', 'Fecha: 23/12/2026', 'Hora: 21:05']);
    expect(pagina.textoQrCit({} as Incapacidad, new Date('2026-12-24T04:05:00Z'))).toContain('Hora: 00:05');
  });
});
