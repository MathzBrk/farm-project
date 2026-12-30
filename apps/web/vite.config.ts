import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa';

import { APP_NAME, APP_SHORT_NAME } from './src/app-name.ts';
import { parseWebEnv } from './src/lib/env.schema.ts';

/** What makes the app installable, and opens it without internet. */
const INSTALLABLE: Partial<VitePWAOptions> = {
  // A new version waits until the app is closed: a reload would lose a form being filled in.
  registerType: 'prompt',
  injectRegister: 'script-defer',
  manifest: {
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: 'O caderno do rebanho da família',
    lang: 'pt-BR',
    display: 'standalone',
    start_url: '/',
    background_color: '#ffffff',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  },
  workbox: {
    // Only the files of the app. The records are in the store of the phone, never in this cache.
    globPatterns: ['**/*.{js,css,html,woff2,jpg,png,svg}'],
    navigateFallback: '/index.html',
    navigateFallbackDenylist: [/^\/api/],
  },
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, '');
  // Fails here, and not on the phone of the family, where the app would open blank.
  parseWebEnv({ ...env, MODE: mode });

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
      mode !== 'sample' && VitePWA(INSTALLABLE),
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
