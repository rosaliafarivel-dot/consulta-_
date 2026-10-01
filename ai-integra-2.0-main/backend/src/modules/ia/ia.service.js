const env = require('../../config/env');
const ApiError = require('../../utils/api-error');

async function extraer({ systemPrompt, userMessage }) {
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
    throw new ApiError(502, 'deepseek_error', cuerpo?.error?.message || 'Error al contactar DeepSeek');
  }

  const contenido = cuerpo?.choices?.[0]?.message?.content ?? '{}';
  return { content: contenido };
}

async function transcribir({ buffer, filename, mimetype, language }) {
  const form = new FormData();
  form.append('file', new Blob([buffer], { type: mimetype || 'audio/webm' }), filename || 'dictado.webm');
  form.append('model', env.openai.model);
  if (language) form.append('language', language);

  let respuesta;
  try {
    respuesta = await fetch(`${env.openai.baseUrl}/v1/audio/transcriptions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.openai.apiKey}` },
      body: form,
    });
  } catch (err) {
    throw new ApiError(502, 'openai_inalcanzable', 'No se pudo contactar el servicio de transcripción (OpenAI)');
  }

  const cuerpo = await respuesta.json().catch(() => ({}));
  if (!respuesta.ok) {
    throw new ApiError(502, 'openai_error', cuerpo?.error?.message || 'Error al transcribir con OpenAI');
  }

  return { text: (cuerpo.text || '').trim() };
}

module.exports = { extraer, transcribir };
