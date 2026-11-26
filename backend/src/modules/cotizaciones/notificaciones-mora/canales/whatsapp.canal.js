/**
 * Canal WhatsApp. Con WHATSAPP_CLOUD_TOKEN y WHATSAPP_PHONE_NUMBER_ID envía por
 * Meta WhatsApp Cloud API; sin ellas registra SIMULADO y devuelve un enlace wa.me.
 * Nota Meta: fuera de la ventana de 24 h, un mensaje iniciado por la empresa
 * requiere una plantilla aprobada; el texto libre solo llega si el contacto escribió antes.
 */
const CANAL = 'WHATSAPP';
const GRAPH_VERSION = process.env.WHATSAPP_GRAPH_VERSION || 'v20.0';

/** `+591 67349403` -> `59167349403` (E.164 sin el signo +). null si no es un celular válido. */
function normalizarCelular(valor) {
  let d = String(valor ?? '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (/^[67]\d{7}$/.test(d)) d = `591${d}`;
  return /^591[67]\d{7}$/.test(d) ? d : null;
}

const obtenerDestinatario = (empresa) => normalizarCelular(empresa.celular ?? empresa.celularNotificaciones);
const construirEnlace = (numero, texto) => `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
const configurado = () => Boolean(process.env.WHATSAPP_CLOUD_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);

async function enviar({ payload }) {
  const { destinatario, mensaje } = payload;
  const whatsappUrl = construirEnlace(destinatario, mensaje);
  if (!configurado()) {
    return { estado: 'SIMULADO', proveedor: 'WHATSAPP_DEMO_LINK', respuestaExterna: { whatsappUrl }, errorDetalle: null };
  }
  try {
    const res = await fetch(`https://graph.facebook.com/${GRAPH_VERSION}/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ messaging_product: 'whatsapp', to: destinatario, type: 'text', text: { preview_url: false, body: mensaje } }),
      signal: AbortSignal.timeout(15000),
    });
    const cuerpo = await res.json().catch(() => ({}));
    if (!res.ok) {
      return { estado: 'FALLIDO', proveedor: 'META_WHATSAPP_CLOUD', respuestaExterna: { ...cuerpo, whatsappUrl }, errorDetalle: cuerpo?.error?.message || `HTTP ${res.status}` };
    }
    return { estado: 'ENVIADO', proveedor: 'META_WHATSAPP_CLOUD', respuestaExterna: cuerpo, errorDetalle: null };
  } catch (error) {
    return { estado: 'FALLIDO', proveedor: 'META_WHATSAPP_CLOUD', respuestaExterna: { whatsappUrl }, errorDetalle: error.message };
  }
}

module.exports = { canal: CANAL, normalizarCelular, obtenerDestinatario, construirEnlace, enviar };
