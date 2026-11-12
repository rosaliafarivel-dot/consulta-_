import { TestBed } from '@angular/core/testing';
import {
  DatosDocumentosPortalPdf,
  PortalDocumentosPdfService,
} from './portal-documentos-pdf.service';

describe('PortalDocumentosPdfService', () => {
  let service: PortalDocumentosPdfService;

  const baseDatos = (enMora: boolean, conBajoSmn = true): DatosDocumentosPortalPdf => ({
    codigoTramiteCut: 'CUT-2026-08-1234',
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
    expect(planilla.nombreArchivo).toBe('Planilla_Sueldos_CUT-2026-08-1234_2026-08.pdf');
    expect(planilla.doc.getNumberOfPages()).toBeGreaterThan(1);

    const liquidacion = await service.construirLiquidacionMoraDoc(datos);
    expect(liquidacion.nombreArchivo).toBe('Liquidacion_Fuera_Plazo_CUT-2026-08-1234_2026-08.pdf');
    expect(liquidacion.doc.getNumberOfPages()).toBe(1);

    const cot01 = await service.construirCot01Doc(datos);
    expect(cot01.nombreArchivo).toBe('FORM_COT01_CUT-2026-08-1234_2026-08.pdf');
    expect(cot01.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
