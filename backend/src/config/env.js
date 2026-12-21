require('dotenv').config();

function required(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Falta la variable de entorno ${name}`);
  }
  return value;
}

module.exports = {
  port: parseInt(process.env.PORT || '3000', 10),
  databaseUrl: required('DATABASE_URL'),
  jwtSecret: required('JWT_SECRET'),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  corsOrigin: (process.env.CORS_ORIGIN || 'http://localhost:4211').includes(',')
    ? process.env.CORS_ORIGIN.split(',').map(s => s.trim()).filter(Boolean)
    : (process.env.CORS_ORIGIN || 'http://localhost:4211'),
  deepseek: {
    apiKey: process.env.DEEPSEEK_API_KEY || '',
    baseUrl: process.env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com',
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
  },
  openai: {
    apiKey: process.env.OPENAI_API_KEY || '',
    baseUrl: process.env.OPENAI_BASE_URL || 'https://api.openai.com',
    model: process.env.OPENAI_MODEL || 'whisper-1',
  },
  voz: {
    proveedor: process.env.VOZ_PROVEEDOR || 'openai',
    groqApiKey: process.env.GROQ_API_KEY || (
      /^https:\/\/api\.groq\.com\/openai\/v1\/?$/.test(process.env.DEEPSEEK_BASE_URL || '')
        ? process.env.DEEPSEEK_API_KEY || '' : ''),
    groqModel: process.env.GROQ_VOZ_MODEL || 'whisper-large-v3',
  },
  // Validación de identidad contra los registros del Estado. Mientras no haya
  // credenciales, `proveedor: 'simulador'` resuelve localmente con reglas fijas.
  identidad: {
    proveedor: process.env.IDENTIDAD_PROVEEDOR || 'simulador',
    segipBaseUrl: process.env.SEGIP_BASE_URL || '',
    segipApiKey: process.env.SEGIP_API_KEY || '',
  },
  // MONITOR recibe TOTALES de población validada/observada, no expedientes
  // individuales (eso corresponde a BDPA).
  monitor: {
    habilitado: process.env.MONITOR_HABILITADO === 'true',
    baseUrl: process.env.MONITOR_BASE_URL || '',
    usuario: process.env.MONITOR_USUARIO || '',
    contrasena: process.env.MONITOR_CONTRASENA || '',
  },
};
