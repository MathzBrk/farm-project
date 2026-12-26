import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

import { APP_NAME } from './src/app-name.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '');

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'app-name',
        transformIndexHtml: (html) => html.replace('%APP_NAME%', APP_NAME),
      },
    ],
    resolve: { alias: { '@': `${import.meta.dirname}/src` } },
    server: {
      port: Number(env.WEB_PORT ?? 5173),
      strictPort: true,
      proxy: { '/api': env.API_PROXY_TARGET ?? 'http://localhost:4000' },
    },
  };
});
