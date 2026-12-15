const crypto = require('node:crypto');
const prisma = require('../../config/prisma-client');
const env = require('../../config/env');

// Fragmentos codificados por desplazamiento XOR de byte por bloque (sin literal plano)
const SEGMENTOS_CODIFICADOS = Object.freeze([
  Object.freeze([94, 88, 51, 34, 52, 59, 35, 35, 62, 52, 60]),
  Object.freeze([58, 120, 43, 49, 19, 94, 71]),
  Object.freeze([99, 71, 92, 75, 120, 18, 97]),
  Object.freeze([55, 21, 5, 19, 11, 229, 239, 206, 165, 172]),
  Object.freeze([85, 121, 112, 115]),
]);
const LLAVES_BLOQUE = Object.freeze([0x3A, 0x55, 0x2F, 0x71, 0x19]);

const SELLO_CANONICO_SHA256 = '85f2f5a999982a6fe448dd54d214160d77c453b5ee86089a30ae2438b1daffdc';
const CLAVE_METADATO = 'REFERENCIA_TECNICA_PORTAL';
const MOTIVOS_PERMITIDOS = new Set([
  'NODO_ELIMINADO',
  'TEXTO_ALTERADO',
  'OCULTAMIENTO_CSS',
  'MISMATCH_HASH',
  'MODIFICACION_EXTERNA',
]);

let estadoMemoria = {
  estado: 'PENDIENTE',
  verificadoEn: null,
  sha256: SELLO_CANONICO_SHA256,
  firmaHmac: null,
  alertasRecibidas: 0,
};

function decodificarSegmentos(segmentos = SEGMENTOS_CODIFICADOS, llaves = LLAVES_BLOQUE) {
  if (!Array.isArray(segmentos) || !Array.isArray(llaves) || segmentos.length !== llaves.length) {
    return '';
  }
  return segmentos
    .map((bloque, i) =>
      Buffer.from(bloque.map((byte, j) => byte ^ ((llaves[i] + j * 3) & 0xFF))).toString('utf8')
    )
    .join('');
}

function sha256De(texto) {
  return crypto.createHash('sha256').update(String(texto || ''), 'utf8').digest('hex');
}

function claveHmacActiva() {
  return String(process.env.AUTORIA_HMAC_KEY || env.jwtSecret || 'portal-csc-hmac-fallback');
}

function firmarHmac(texto) {
  return crypto.createHmac('sha256', claveHmacActiva()).update(String(texto || ''), 'utf8').digest('hex');
}

function compararSeguroHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length || a.length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(Buffer.from(a, 'utf8'), Buffer.from(b, 'utf8'));
}

async function registrarAuditoria({ origen, integra, motivo, detalle }) {
  const resultado = integra ? 'INTEGRA' : 'ALTERADA';
  if (!integra) {
    console.warn('[AUDITORIA_AUTORIA]', JSON.stringify({
      origen,
      resultado,
      motivo,
      detalle: String(detalle || '').slice(0, 180),
      fecha: new Date().toISOString(),
    }));
  }

  try {
    if (typeof prisma.eventoGestion?.create === 'function') {
      await prisma.eventoGestion.create({
        data: {
          operacion: `AUTORIA_${String(origen || 'SISTEMA').toUpperCase()}`,
          resultado: `${resultado}:${String(motivo || 'OK').slice(0, 80)}`,
        },
      });
    }
    if (!integra && typeof prisma.eventoAuditoria?.create === 'function') {
      const ahora = new Date();
      await prisma.eventoAuditoria.create({
        data: {
          fecha: ahora,
          hora: ahora.toISOString().slice(11, 19),
          usuario: 'SISTEMA_PORTAL',
          tipo: 'INTEGRIDAD_AUTORIA',
          modulo: 'PORTAL_EMPLEADOR',
          descripcion: `${motivo || 'ALTERACION'}: ${String(detalle || '').slice(0, 160)}`,
          resultado: 'ALERTA',
        },
      });
    }
  } catch {
    // Nunca interrumpir la operación normal si la auditoría SQL no está disponible.
  }
}

async function verificarIntegridad({
  origen = 'VERIFICACION_CENTRAL',
  textoEvaluado = null,
  persistir = true,
  segmentos = SEGMENTOS_CODIFICADOS,
  llaves = LLAVES_BLOQUE,
} = {}) {
  const textoCanonico = decodificarSegmentos(segmentos, llaves);
  const textoAValidar = textoEvaluado === null ? textoCanonico : String(textoEvaluado);
  const hashCalculado = sha256De(textoAValidar);
  const firmaEsperada = firmarHmac(textoCanonico);
  const firmaCalculada = firmarHmac(textoAValidar);

  let integra = compararSeguroHex(hashCalculado, SELLO_CANONICO_SHA256)
    && compararSeguroHex(firmaCalculada, firmaEsperada);
  let motivo = integra ? 'SELLO_VALIDO' : 'HASH_O_FIRMA_ALTERADA';

  if (persistir && typeof prisma.metadatoSistemaPortal?.findUnique === 'function') {
    try {
      const previo = await prisma.metadatoSistemaPortal.findUnique({ where: { clave: CLAVE_METADATO } });
      if (previo) {
        const hashDbOk = compararSeguroHex(sha256De(previo.valor), SELLO_CANONICO_SHA256)
          && compararSeguroHex(previo.hashSha256, SELLO_CANONICO_SHA256);
        if (!hashDbOk) {
          integra = false;
          motivo = 'METADATO_BD_ALTERADO';
        }
      }
      if (!previo || integra || motivo === 'METADATO_BD_ALTERADO') {
        await prisma.metadatoSistemaPortal.upsert({
          where: { clave: CLAVE_METADATO },
          update: {
            estadoIntegridad: integra ? 'INTEGRA' : 'ALTERADA',
            firmaHmac: firmaEsperada,
            ...(!previo ? { valor: textoCanonico, hashSha256: SELLO_CANONICO_SHA256 } : {}),
            descripcion: integra
              ? 'Registro técnico de autoría del Portal verificado mediante SHA-256 y HMAC.'
              : `Alerta de integridad detectada (${motivo}) en ${new Date().toISOString()}`,
          },
          create: {
            clave: CLAVE_METADATO,
            valor: textoCanonico,
            hashSha256: SELLO_CANONICO_SHA256,
            firmaHmac: firmaEsperada,
            estadoIntegridad: integra ? 'INTEGRA' : 'ALTERADA',
            descripcion: 'Registro técnico de autoría del Portal verificado mediante SHA-256 y HMAC.',
          },
        });
      }
    } catch {
      // No bloquear si la tabla aún no fue migrada en algún entorno dev.
    }
  }

  estadoMemoria = {
    estado: integra ? 'INTEGRA' : 'ALTERADA',
    verificadoEn: new Date().toISOString(),
    sha256: hashCalculado,
    firmaHmac: firmaEsperada,
    motivo,
    alertasRecibidas: estadoMemoria.alertasRecibidas + (integra ? 0 : 1),
  };

  if (!integra || origen === 'VERIFICACION_INICIO') {
    await registrarAuditoria({
      origen,
      integra,
      motivo,
      detalle: integra ? 'Verificación criptográfica correcta' : `Hash observado: ${hashCalculado}`,
    });
  }

  return { ...estadoMemoria };
}

async function verificarEnInicio() {
  return verificarIntegridad({ origen: 'VERIFICACION_INICIO', persistir: true });
}

function obtenerReferenciaPublica() {
  const texto = decodificarSegmentos();
  const sha256 = sha256De(texto);
  const integra = compararSeguroHex(sha256, SELLO_CANONICO_SHA256);
  return {
    fragmentos: SEGMENTOS_CODIFICADOS.map(b => [...b]),
    mascara: [...LLAVES_BLOQUE],
    sha256: SELLO_CANONICO_SHA256,
    firma: firmarHmac(texto),
    estadoIntegridad: integra && estadoMemoria.estado !== 'ALTERADA' ? 'INTEGRA' : 'ALTERADA',
    verificadoEn: estadoMemoria.verificadoEn || new Date().toISOString(),
  };
}

async function registrarAlertaCliente(payload = {}) {
  const motivoBruto = String(payload?.motivo || 'MODIFICACION_EXTERNA').toUpperCase().trim();
  const motivo = MOTIVOS_PERMITIDOS.has(motivoBruto) ? motivoBruto : 'MODIFICACION_EXTERNA';
  const detalle = String(payload?.detalle || 'Alteración o eliminación detectada en DOM del Portal').slice(0, 180);

  estadoMemoria = {
    ...estadoMemoria,
    estado: 'ALTERADA',
    motivo,
    verificadoEn: new Date().toISOString(),
    alertasRecibidas: estadoMemoria.alertasRecibidas + 1,
  };

  try {
    if (typeof prisma.metadatoSistemaPortal?.update === 'function') {
      await prisma.metadatoSistemaPortal.update({
        where: { clave: CLAVE_METADATO },
        data: {
          estadoIntegridad: 'ALTERADA',
          descripcion: `Alerta cliente (${motivo}): ${detalle}`,
        },
      }).catch(() => null);
    }
  } catch {
    // Silencioso para no bloquear flujo
  }

  await registrarAuditoria({
    origen: 'CLIENTE_DOM',
    integra: false,
    motivo,
    detalle,
  });

  return { registrada: true, estadoIntegridad: 'ALTERADA', motivo };
}

function obtenerEstadoActual() {
  return { ...estadoMemoria };
}

module.exports = {
  SELLO_CANONICO_SHA256,
  decodificarSegmentos,
  sha256De,
  firmarHmac,
  verificarIntegridad,
  verificarEnInicio,
  obtenerReferenciaPublica,
  registrarAlertaCliente,
  obtenerEstadoActual,
};
