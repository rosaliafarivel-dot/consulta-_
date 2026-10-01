// Copy this file to environment.ts (and environment.prod.ts) and set the real backend URL.
// environment.ts / environment.prod.ts are gitignored so no secrets land in git history.
// Nota: las claves de DeepSeek/OpenAI ya no viven en el frontend — el backend
// (backend/.env) las usa para proxyear las llamadas de IA vía /api/ia/*.
export const environment = {
  production: false,
  // Relativo: el dev-server de Angular reenvía /api al backend vía proxy.conf.json.
  apiUrl: '/api'
};
