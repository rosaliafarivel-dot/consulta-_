/** Canal correo. Con SMTP_HOST, SMTP_USER y SMTP_PASS envía por SMTP; sin ellas queda SIMULADO. */
const CANAL = 'EMAIL';
const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const obtenerDestinatario = (empresa) => {
  const correo = String(empresa.correo ?? empresa.correoNotificaciones ?? '').trim().toLowerCase();
  return CORREO.test(correo) ? correo : null;
};
const configurado = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);

async function enviar({ payload }) {
  const { destinatario, asunto, mensaje, adjuntos } = payload;
  const remitente = process.env.SMTP_FROM || process.env.SMTP_USER || 'notificaciones@cscyra.local';
  const attachments = Array.isArray(adjuntos) && adjuntos.length
    ? adjuntos.map(a => ({ filename: a.filename, content: a.content, contentType: a.contentType || 'application/pdf' }))
    : undefined;
  if (!configurado()) {
    return {
      estado: 'SIMULADO',
      proveedor: 'DEMO_LOG',
      respuestaExterna: {
        from: remitente,
        to: destinatario,
        subject: asunto,
        text: mensaje,
        attachments: attachments ? attachments.map(a => a.filename) : [],
      },
      errorDetalle: null,
    };
  }
  try {
    const nodemailer = require('nodemailer');
    const puerto = Number(process.env.SMTP_PORT || 587);
    const transporte = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: puerto,
      secure: process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : puerto === 465,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
      connectionTimeout: 15000,
    });
    const info = await transporte.sendMail({ from: remitente, to: destinatario, subject: asunto, text: mensaje, attachments });
    return { estado: 'ENVIADO', proveedor: 'SMTP', respuestaExterna: { messageId: info.messageId, accepted: info.accepted, attachments: attachments ? attachments.map(a => a.filename) : [] }, errorDetalle: null };
  } catch (error) {
    return { estado: 'FALLIDO', proveedor: 'SMTP', respuestaExterna: null, errorDetalle: error.message };
  }
}

module.exports = { canal: CANAL, obtenerDestinatario, enviar };
