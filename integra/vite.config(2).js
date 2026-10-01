import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: '0.0.0.0',
    port: 4211,
    strictPort: false,
    allowedHosts: true,
    client: {
      webSocketURL: 'auto://0.0.0.0:0/ws'
    }
  }
});
