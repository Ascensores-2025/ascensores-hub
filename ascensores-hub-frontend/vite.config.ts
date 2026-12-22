import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type ProxyOptions } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ command, isPreview, mode }) => {
  if (command === 'build') return { plugins: [react()] };
  const env = loadEnv(mode, process.cwd(), ['PORTAL_TLS_', 'PORTAL_API_PORT']);
  const keyPath = env.PORTAL_TLS_KEY_FILE;
  const certPath = env.PORTAL_TLS_CERT_FILE;
  if (!keyPath || !certPath) {
    throw new Error('Configura PORTAL_TLS_KEY_FILE y PORTAL_TLS_CERT_FILE para servir el portal por HTTPS.');
  }
  const https = { key: readFileSync(keyPath), cert: readFileSync(certPath) };
  const apiPort = Number(env.PORTAL_API_PORT || 8000);
  if (!Number.isInteger(apiPort) || apiPort < 1 || apiPort > 65535) throw new Error('PORTAL_API_PORT debe ser un puerto válido.');
  const apiProxy: ProxyOptions = {
    target: `http://127.0.0.1:${apiPort}`,
    configure(proxy) {
      proxy.on('proxyReq', (upstream, request) => {
        upstream.setHeader('X-Forwarded-Proto', 'https');
        upstream.setHeader('X-Forwarded-For', request.socket.remoteAddress ?? '127.0.0.1');
      });
    },
  };
  const options = { https, port: 5173, strictPort: true, proxy: { '/api/v1': apiProxy } };
  return { plugins: [react()], ...(isPreview ? { preview: options } : { server: options }) };
});
