const env = require('../../config/env');
const ApiError = require('../../utils/api-error');

function claveConfigurada(valor) {
  const clave = String(valor || '').trim();
  return !!clave && !clave.startsWith('REPLACE_WITH_');
}

async function extraer({ systemPrompt, userMessage }) {
  if (!claveConfigurada(env.deepseek.apiKey)) {
    throw new ApiError(503, 'deepseek_no_configurado', 'El llenado asistido por voz no está configurado. Solicite al administrador configurar DEEPSEEK_API_KEY en el servidor.');
  }
  let respuesta;
  try {
    respuesta = await fetch(`${env.deepseek.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.deepseek.apiKey}`,
      },
      body: JSON.stringify({
        model: env.deepseek.model,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userMessage },
        ],
        response_format: { type: 'json_object' },
        temperature: 0.1,
        max_tokens: 1024,
      }),
    });
  } catch (err) {
    throw new ApiError(502, 'deepseek_inalcanzable', 'No se pudo contactar el servicio de IA (DeepSeek)');
  }

  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    if (respuesta.status === 401 || respuesta.status === 403) {
      throw new ApiError(503, 'deepseek_credenciales_invalidas', 'El servicio de llenado asistido rechazó las credenciales. Consulte al administrador.');
    }
    throw new ApiError(502, 'deepseek_error', cuerpo?.error?.message || 'Error al contactar DeepSeek');
  }

  const contenido = cuerpo?.choices?.[0]?.message?.content ?? '{}';
  return { content: contenido };
}

async function transcribir({ buffer, filename, mimetype, language }) {
  const usaGroq = env.voz.proveedor === 'groq';
  if (!usaGroq && env.voz.proveedor !== 'openai') {
    throw new ApiError(503, 'voz_no_configurada', 'El proveedor de dictado no está configurado correctamente.');
  }
  const proveedor = usaGroq ? 'Groq' : 'OpenAI';
  const apiKey = usaGroq ? env.voz.groqApiKey : env.openai.apiKey;
  const endpoint = usaGroq ? 'https://api.groq.com/openai/v1/audio/transcriptions'
    : `${env.openai.baseUrl.replace(/\/+$/, '')}/v1/audio/transcriptions`;
  if (!claveConfigurada(apiKey)) {
    throw new ApiError(503, 'voz_no_configurada', `El dictado por voz no tiene una clave válida de ${proveedor}. Consulte al administrador.`);
  }
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype || 'audio/webm' }), filename || 'dictado.webm');
  form.append('model', usaGroq ? env.voz.groqModel : env.openai.model);
  if (language) form.append('language', language);

  let respuesta;
  try {
    respuesta = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey.trim()}` },
      body: form,
    });
  } catch (err) {
    throw new ApiError(502, 'voz_inalcanzable', `No se pudo contactar el servicio de transcripción (${proveedor}).`);
  }

  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    if (respuesta.status === 401 || respuesta.status === 403) {
      throw new ApiError(503, 'voz_credenciales_invalidas', `El servicio de transcripción (${proveedor}) rechazó las credenciales. Consulte al administrador.`);
    }
    throw new ApiError(502, 'voz_error', `No se pudo transcribir el audio con ${proveedor}. Intente nuevamente.`);
  }

  return { text: (cuerpo.text || '').trim() };
}

module.exports = { extraer, transcribir };
