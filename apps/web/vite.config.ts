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
      // `--mode sample` is the app of the screen tests, with the herd of the design and no server.
      // It starts from another file, so the sample never enters the app of the family.
      mode === 'sample' && {
        name: 'sample-entry',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) => html.replace('/src/main.tsx', '/src/mock/main.tsx'),
        },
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
