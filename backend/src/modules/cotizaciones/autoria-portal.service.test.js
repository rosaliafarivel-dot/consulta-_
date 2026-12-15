jest.mock('../../config/env', () => ({
  jwtSecret: 'clave-hmac-pruebas-portal-seguridad-2026',
}));

jest.mock('../../config/prisma-client', () => ({
  metadatoSistemaPortal: {
    findUnique: jest.fn(),
    upsert: jest.fn(),
    update: jest.fn(),
  },
  eventoGestion: {
    create: jest.fn(),
  },
}));

const prisma = require('../../config/prisma-client');
const autoria = require('./autoria-portal.service');

describe('AutoriaPortalService (Integridad y Trazabilidad)', () => {
  let warnSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    prisma.metadatoSistemaPortal.findUnique.mockResolvedValue(null);
    prisma.metadatoSistemaPortal.upsert.mockResolvedValue({});
    prisma.eventoGestion.create.mockResolvedValue({});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  it('reconstruye el texto exacto desde los fragmentos XOR y valida su SHA-256 canónico', async () => {
    const reconstruido = autoria.decodificarSegmentos();
    expect(reconstruido).toBe(['desarrollado por:', 'LuisC, FarivelH, LeoQ'].join(' '));
    expect(autoria.sha256De(reconstruido)).toBe(autoria.SELLO_CANONICO_SHA256);

    const estado = await autoria.verificarEnInicio();
    expect(estado.estado).toBe('INTEGRA');
    expect(estado.sha256).toBe(autoria.SELLO_CANONICO_SHA256);
    expect(prisma.metadatoSistemaPortal.upsert).toHaveBeenCalledTimes(1);
    expect(prisma.eventoGestion.create).toHaveBeenCalledTimes(1);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('detecta alteraciones en el texto o en el metadato de BD y registra auditoría sin lanzar error', async () => {
    const alterado = await autoria.verificarIntegridad({
      origen: 'PRUEBA_ALTERACION',
      textoEvaluado: 'texto manipulado',
      persistir: true,
    });
    expect(alterado.estado).toBe('ALTERADA');
    expect(warnSpy).toHaveBeenCalled();
    expect(prisma.eventoGestion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ operacion: 'AUTORIA_PRUEBA_ALTERACION' }),
    }));

    prisma.metadatoSistemaPortal.findUnique.mockResolvedValueOnce({
      clave: 'REFERENCIA_TECNICA_PORTAL',
      valor: 'otro autor',
      hashSha256: autoria.SELLO_CANONICO_SHA256,
    });
    const alteradoDb = await autoria.verificarIntegridad({ origen: 'VERIFICACION_INICIO', persistir: true });
    expect(alteradoDb.estado).toBe('ALTERADA');
    expect(alteradoDb.motivo).toBe('METADATO_BD_ALTERADO');
  });

  it('registra alertas de manipulación reportadas por el DOM cliente sin interrumpir flujo', async () => {
    const resp = await autoria.registrarAlertaCliente({
      motivo: 'OCULTAMIENTO_CSS',
      detalle: 'display:none detectado en elemento de referencia',
    });
    expect(resp).toEqual({
      registrada: true,
      estadoIntegridad: 'ALTERADA',
      motivo: 'OCULTAMIENTO_CSS',
    });
    expect(prisma.eventoGestion.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        operacion: 'AUTORIA_CLIENTE_DOM',
        resultado: 'ALTERADA:OCULTAMIENTO_CSS',
      }),
    }));
  });

  it('expone metadatos fragmentados sin texto plano en la respuesta pública', () => {
    const ref = autoria.obtenerReferenciaPublica();
    expect(Array.isArray(ref.fragmentos)).toBe(true);
    expect(ref.fragmentos.length).toBe(5);
    expect(JSON.stringify(ref)).not.toContain('LuisC');
    expect(ref.sha256).toBe(autoria.SELLO_CANONICO_SHA256);
    expect(typeof ref.firma).toBe('string');
  });
});
