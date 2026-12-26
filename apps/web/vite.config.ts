import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwind from '@tailwindcss/vite';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const API = process.env.KOLA_API_URL ?? 'http://localhost:3000';
/** `pnpm build:demo` : aperçu statique, sans serveur ni service worker. */
const DEMO = process.env.VITE_DEMO === '1';

export default defineConfig({
  base: DEMO ? './' : '/',
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    tailwind(),
    !DEMO &&
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'favicon.ico', 'icons/apple-touch-icon.png'],
        manifest: {
          name: 'Kola',
          short_name: 'Kola',
          description: 'Votre assistant commercial sur WhatsApp',
          lang: 'fr',
          start_url: '/',
          display: 'standalone',
          background_color: '#ffffff',
          theme_color: '#FFFFFF',
          icons: [
            ...[48, 72, 96, 128, 144, 152, 192, 256, 384, 512].map((n) => ({
              src: `/icons/icon-${n}.png`,
              sizes: `${n}x${n}`,
              type: 'image/png',
              purpose: 'any',
            })),
            { src: '/icons/maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
            { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: { navigateFallbackDenylist: [/^\/api\//, /^\/pay\//] },
      }),
  ],
  build: {
    outDir: DEMO ? 'dist-demo' : 'dist',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react', test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/ },
            { name: 'ui', test: /node_modules[\\/](radix-ui|@radix-ui|@phosphor-icons|sonner|@tanstack)[\\/]/ },
          ],
        },
      },
    },
  },
  server: { port: 5173, proxy: { '/api': API, '/pay': API } },
});
