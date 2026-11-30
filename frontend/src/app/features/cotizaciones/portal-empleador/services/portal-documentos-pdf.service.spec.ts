import { TestBed } from '@angular/core/testing';
import {
  DatosDocumentosPortalPdf,
  PortalDocumentosPdfService,
} from './portal-documentos-pdf.service';

describe('PortalDocumentosPdfService', () => {
  let service: PortalDocumentosPdfService;

  const baseDatos = (enMora: boolean, conBajoSmn = true): DatosDocumentosPortalPdf => ({
    codigoTramiteCut: 'NTC-LP-26-000001',
    gestion: 2026,
    mes: 8,
    nombreMes: 'Agosto',
    fechaDeclaracionTexto: 'LA PAZ, 12 DE NOVIEMBRE DE 2026',
    empresa: {
      razonSocial: 'Constructora Prueba S.R.L.',
      numeroPatronal: '730-01-0046',
      nit: '1020304050',
      email: 'rrhh@prueba.bo',
      telefono: '2-2415890',
      zona: 'Sopocachi',
      calle: 'Av. 20 de Octubre',
      nro: '2450',
    },
    representanteLegal: { nombre: 'JUAN PEREZ', ci: '1234567 LP' },
    tipoTramiteCot01: 'REGULAR',
    smnVigente: 3300,
    trabajadores: [
      {
        ci: '4567890 LP',
        apellidosNombres: 'CONDORI ROJAS LUCIA',
        cargo: 'AUXILIAR',
        diasPagados: 30,
        haberBasico: 2500,
        bonoAntiguedad: 0,
        otrosBonos: 0,
        totalGanado: 2500,
        afp: 317.75,
        liquidoPagable: 2182.25,
        esMenorSmn: conBajoSmn,
        diferenciaSmn: conBajoSmn ? 800 : 0,
        aporteDiferencia10: conBajoSmn ? 80 : 0,
        aporteTotalTrabajador: conBajoSmn ? 330 : 250,
      },
    ],
    trabajadoresBajoSmn: conBajoSmn
      ? [
          {
            ci: '4567890 LP',
            apellidosNombres: 'CONDORI ROJAS LUCIA',
            cargo: 'AUXILIAR',
            diasPagados: 30,
            haberBasico: 2500,
            bonoAntiguedad: 0,
            otrosBonos: 0,
            totalGanado: 2500,
            afp: 317.75,
            liquidoPagable: 2182.25,
            esMenorSmn: true,
            diferenciaSmn: 800,
            aporteDiferencia10: 80,
            aporteTotalTrabajador: 330,
          },
        ]
      : [],
    totales: {
      totalHaberBasico: 2500,
      totalBonoAntiguedad: 0,
      totalOtrosBonos: 0,
      totalGanadoGlobal: 2500,
      totalDiferenciaSmn: conBajoSmn ? 800 : 0,
      subtotalPlanillaDiferencia: conBajoSmn ? 80 : 0,
      totalAfp1271: 317.75,
      totalLiquidoPagable: 2182.25,
    },
    seccionC: {
      permanentes: { nro: 1, totalPlanilla: 2500, importe: 250 },
      eventuales: { nro: 0, totalPlanilla: 0, importe: 0 },
      rentistas: { nro: 0, totalPlanilla: 0, importe: 0 },
      voluntarios: { nro: 0, totalPlanilla: 0, importe: 0 },
      diferenciaSmn: { nro: conBajoSmn ? 1 : 0, totalPlanilla: conBajoSmn ? 800 : 0, importe: conBajoSmn ? 80 : 0 },
      otros: { nro: 0, totalPlanilla: 0, importe: 0 },
      totalCotizaciones: { nro: 1, totalPlanilla: conBajoSmn ? 3300 : 2500, importe: conBajoSmn ? 330 : 250 },
    },
    mora: {
      esPeriodoEnMora: enMora,
      regionalMora: 'REGIONAL LA PAZ',
      fechaObligacionFormal: '2026-09-30',
      fechaPago: enMora ? '2026-10-29' : '2026-09-25',
      fechaAnteriorPago: enMora ? '2026-10-28' : '2026-09-24',
      diasRetraso: enMora ? 29 : 0,
      tasaInteresAnual: 0.0999,
      ufvFechaObligacion: 3.35141,
      ufvFechaAnteriorPago: 3.36481,
      factorUfv: enMora ? 1.00399832 : 1,
      aporteBase: 330,
      aporteActualizado: enMora ? 331.32 : 330,
      actualizacionUfv: enMora ? 1.32 : 0,
      intereses: enMora ? 2.66 : 0,
      multa10Interes: enMora ? 0.27 : 0,
      cotizacionUltimaActualizada: enMora ? 331.32 : 330,
      multa1PorcientoPlazo: enMora ? 3.31 : 0,
      totalRecargos: enMora ? 7.56 : 0,
      totalLiquidacion: enMora ? 337.56 : 330,
    },
    importeTotalACancelar: enMora ? 337.56 : 330,
    importeTotalEnLetras: enMora ? 'TRESCIENTOS TREINTA Y SIETE 56/100 BS.' : 'TRESCIENTOS TREINTA 00/100 BS.',
  });

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(PortalDocumentosPdfService);
    spyOn(window, 'fetch').and.resolveTo(new Response(null, { status: 404 }));
  });

  it('muestra 3 documentos cuando existe mora y solo 2 cuando está en término legal', () => {
    const conMora = service.obtenerDocumentosDisponibles(baseDatos(true));
    expect(conMora.map((d) => `${d.numero}:${d.tipo}`)).toEqual([
      '1:PLANILLA_SUELDOS',
      '2:LIQUIDACION_MORA',
      '3:COT_01',
    ]);

    const sinMora = service.obtenerDocumentosDisponibles(baseDatos(false));
    expect(sinMora.map((d) => `${d.numero}:${d.tipo}`)).toEqual([
      '1:PLANILLA_SUELDOS',
      '2:COT_01',
    ]);
  });

  it('construye los 3 PDFs con nombres oficiales y paginación automática', async () => {
    const datos = baseDatos(true, true);
    const muchos = Array.from({ length: 28 }, (_, i) => ({
      ...datos.trabajadores[0],
      ci: `${1000 + i} LP`,
      apellidosNombres: `TRABAJADOR NUMERO ${i + 1}`,
    }));
    datos.trabajadores = muchos;

    const planilla = await service.construirPlanillaSueldosDoc(datos);
    expect(planilla.nombreArchivo).toBe('Planilla_Sueldos_NTC-LP-26-000001_2026-08.pdf');
    expect(planilla.doc.getNumberOfPages()).toBeGreaterThan(1);

    const liquidacion = await service.construirLiquidacionMoraDoc(datos);
    expect(liquidacion.nombreArchivo).toBe('Liquidacion_Fuera_Plazo_NTC-LP-26-000001_2026-08.pdf');
    expect(liquidacion.doc.getNumberOfPages()).toBe(1);

    const cot01 = await service.construirCot01Doc(datos);
    expect(cot01.nombreArchivo).toBe('FORM_COT01_NTC-LP-26-000001_2026-08.pdf');
    expect(cot01.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });

  for (const cantidad of [0, 1, 120]) {
    it(`imprime casillas blancas y textos y bordes negros con ${cantidad} trabajadores`, async () => {
      const datos = baseDatos(true);
      datos.trabajadores = Array.from({ length: cantidad }, (_, i) => ({ ...datos.trabajadores[0], ci: `QA-${String(i + 1).padStart(4, '0')}` }));
      datos.trabajadoresBajoSmn = datos.trabajadores;
      const documentos = await Promise.all([
        service.construirPlanillaSueldosDoc(datos),
        service.construirLiquidacionMoraDoc(datos),
        service.construirCot01Doc(datos),
      ]);
      for (const { doc, nombreArchivo } of documentos) {
        const paginas = (doc.internal as unknown as { pages: string[][] }).pages;
        let casillas = 0;
        for (const pagina of paginas.filter(Boolean)) {
          let relleno = [0], borde = [0];
          const pila: Array<{ relleno: number[]; borde: number[] }> = [];
          for (const linea of pagina.join('\n').split('\n')) {
            const color = linea.match(/^([\d.]+(?: [\d.]+){0,2}) (g|rg|G|RG)$/);
            if (color) {
              const valores = color[1].split(' ').map(Number);
              if (color[2] === color[2].toLowerCase()) relleno = valores;
              else borde = valores;
            }
            if (linea === 'q') pila.push({ relleno, borde });
            if (linea === 'Q') { const previo = pila.pop(); if (previo) ({ relleno, borde } = previo); }
            if (['B', 'B*', 'f', 'f*'].includes(linea)) {
              casillas++;
              expect(relleno.every(c => c === 1)).withContext(`${nombreArchivo}: casilla con fondo oscuro`).toBeTrue();
            }
            if (linea.endsWith(' Tj') || linea.endsWith(' TJ')) {
              expect(relleno.every(c => c === 0)).withContext(`${nombreArchivo}: texto de bajo contraste`).toBeTrue();
            }
            if (['B', 'B*', 'S'].includes(linea)) {
              expect(borde.every(c => c === 0)).withContext(`${nombreArchivo}: borde no negro`).toBeTrue();
            }
          }
        }
        expect(casillas).withContext(nombreArchivo).toBeGreaterThan(0);
      }
    });
  }

  it('conserva completa una razón social extensa en el COT.01', async () => {
    const datos = baseDatos(true);
    datos.empresa.razonSocial = 'EMPRESA CONSTRUCTORA Y CONSULTORA DE CAMINOS DEL ALTIPLANO SOCIEDAD DE RESPONSABILIDAD LIMITADA';
    const { doc } = await service.construirCot01Doc(datos);
    expect(doc.output()).toContain('LIMITADA');
    expect(doc.output()).toContain('RESPONSABILIDAD');
  });
  it('imprime únicamente la cuenta habilitada de Banco Unión en el COT.01', async () => {
    const { doc } = await service.construirCot01Doc(baseDatos(false));
    const contenido = doc.output();
    expect(contenido).toContain('1-0000004928124');
    expect(contenido).not.toContain('4010294812');
    expect(contenido).not.toContain('Mercantil');
  });

  it('utiliza códigos correlativos 02 al 14, TIPO DE EMPRESA en Sección (A) y fórmula D9+D10+D11+D12 en el COT.01', async () => {
    const datos = baseDatos(true);
    datos.empresa.tipoEmpresa = 'PRIVADA';
    const { doc } = await service.construirCot01Doc(datos);
    const contenido = doc.output();
    expect(contenido).toContain('TIPO DE EMPRESA');
    expect(contenido).toContain('PRIVADA');
    expect(contenido).toContain('TOTAL RECARGOS GENERADOS \\(D9+D10+D11+D12\\)');
    expect(contenido).not.toContain('E14+E15+E16+E17');
    expect(contenido).toContain('REPRESENTANTE LEGAL / EMPLEADOR');
  });

  it('conserva todos los documentos de identidad en una nómina de 120 trabajadores', async () => {
    const datos = baseDatos(false, false);
    datos.trabajadores = Array.from({ length: 120 }, (_, i) => ({ ...datos.trabajadores[0], ci: `QA-${String(i + 1).padStart(4, '0')}` }));
    const { doc } = await service.construirPlanillaSueldosDoc(datos);
    expect(doc.getNumberOfPages()).toBeGreaterThan(1);
    const contenido = doc.output();
    for (const trabajador of datos.trabajadores) expect(contenido).toContain(trabajador.ci);
  });

  it('incluye las 26 columnas de la tabla del Paso 2 en la Planilla de Sueldos y omite firma de representante al pie', async () => {
    const datos = baseDatos(true, true);
    datos.trabajadores[0] = {
      ...datos.trabajadores[0],
      paisNacionalidad: 'BOLIVIANA',
      fechaNacimiento: '01/01/2000',
      sexo: 'V',
      fechaIngreso: '01/08/2026',
      horasDia: 8,
      bonoProduccion: 150,
      subsidioFrontera: 50,
      trabajoExtraordinario: 80,
      pagoDominical: 40,
      rcIva: 25,
      otrosDescuentos: 10,
      totalDescuentos: 352.75,
      tipoPersonal: 'PERMANENTE',
    };
    const { doc } = await service.construirDocumento('PLANILLA_SUELDOS', datos);
    const contenido = doc.output();
    expect(contenido).toContain('DATOS DEL TRABAJADOR');
    expect(contenido).toContain('INGRESOS \\(EN BOLIVIANOS\\)');
    expect(contenido).toContain('DESCUENTOS DE LEY, L');
    expect(contenido).toContain('COTIZACI');
    expect(contenido).toContain('BOLIVIANA');
    expect(contenido).toContain('01/08/2026');
    expect(contenido).toContain('Permanente');
    expect(contenido).toContain('\\(10%\\)');
    expect(contenido).not.toContain('Firma Empleador / Representante Legal');
  });

  it('construye la Liquidación con la tabla de 16 columnas y Resumen General del Excel sin campos de firma', async () => {
    const datos = baseDatos(true, true);
    const { doc } = await service.construirDocumento('LIQUIDACION_MORA', datos);
    const contenido = doc.output();
    expect(contenido).toContain('OBLIGACI');
    expect(contenido).toContain('MULTA POR PAGO DE APORTE FUERA DE PLAZO');
    expect(contenido).toContain('RESUMEN GENERAL');
    expect(contenido).toContain('3% GASTOS JUDICIALES');
    expect(contenido).toContain('TOTAL A CANCELAR');
    expect(contenido).not.toContain('Elaborado por: Sello, nombre y firma');
    expect(contenido).not.toContain('Firma Empleador / Representante');
    expect(contenido).not.toContain('Sello y Firma de Recepci');
  });

  it('muestra Haber Básico, Total Ganado y suma real (Bs 430,00) en la Subtabla SMN cuando hay bonos sobre HB < 3.300', async () => {
    const datos = baseDatos(false, true);
    datos.trabajadores[0] = {
      ...datos.trabajadores[0],
      haberBasico: 2500,
      bonoProduccion: 1000,
      totalGanado: 3500,
      esMenorSmn: true,
      diferenciaSmn: 800,
      aporteDiferencia10: 80,
      aporteTotalTrabajador: 430,
    };
    datos.trabajadoresBajoSmn = [datos.trabajadores[0]];
    datos.totales.totalHaberBasico = 2500;
    datos.totales.totalGanadoGlobal = 3500;
    datos.totales.totalDiferenciaSmn = 800;
    datos.totales.subtotalPlanillaDiferencia = 80;
    datos.totales.totalConsolidadoAporte = 430;

    const { doc } = await service.construirPlanillaSueldosDoc(datos);
    const contenido = doc.output();
    expect(contenido).toContain('Haber B');
    expect(contenido).toContain('Total Bonos');
    expect(contenido).toContain('Aporte 10% Bonos');
    expect(contenido).toContain('Diferencia');
    expect(contenido).toContain('\\(3.300-HB\\)');
    expect(contenido).toContain('Bs 2,500.00');
    expect(contenido).toContain('Bs 1,000.00');
    expect(contenido).toContain('Bs 3,500.00');
    expect(contenido).toContain('Bs 800.00');
    expect(contenido).toContain('Bs 100.00');
    expect(contenido).toContain('Bs 80.00');
    expect(contenido).toContain('Bs 430.00');
  });
});
