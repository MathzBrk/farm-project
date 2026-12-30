import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';
import { VitePWA, type VitePWAOptions } from 'vite-plugin-pwa';

import { APP_NAME } from './src/app-name.ts';
import { parseWebEnv } from './src/lib/env.schema.ts';

/** What makes the app installable, and opens it without internet. */
const INSTALLABLE: Partial<VitePWAOptions> = {
  // A new version waits until the app is closed: a reload would lose a form being filled in.
  registerType: 'prompt',
  injectRegister: 'script-defer',
  manifest: {
    name: APP_NAME,
    short_name: APP_NAME,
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

/** The builds with an invented herd start from another file, so it never enters the app of the family. */
const INVENTED: Partial<Record<string, { readonly entry: string; readonly title: string }>> = {
  // The app of the screen tests, with the herd of the design.
  sample: { entry: '/src/mock/main.tsx', title: APP_NAME },
  // The site for visitors.
  demo: { entry: '/src/demo/main.tsx', title: 'Caderno do Curral: demonstração' },
};

export default defineConfig(({ mode }) => {
  const invented = INVENTED[mode];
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
      // Only the app of the family is installed. The others have no server and no service worker.
      !invented && VitePWA(INSTALLABLE),
      invented && {
        name: 'invented-herd',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) =>
            html.replace('/src/main.tsx', invented.entry).replace('%APP_NAME%', invented.title),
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
