import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath } from 'node:url';

// Le code source est dans app/ ; la version compilée est écrite à la RACINE du dépôt,
// pour que Hostinger (déploiement Git, sans étape de compilation) serve directement le site.
const root = fileURLToPath(new URL('./app', import.meta.url));
const out = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  base: './',
  build: { outDir: out, emptyOutDir: false, assetsDir: 'assets', chunkSizeWarningLimit: 900 },
  server: {
    // API PHP en local : php -S 127.0.0.1:8000 (voir npm run api)
    proxy: { '/api': 'http://127.0.0.1:8000' },
  },
  plugins: [
    react(),
    VitePWA({
      strategies: 'injectManifest',
      srcDir: 'src',
      filename: 'sw.ts',
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['icon.svg'],
      injectManifest: {
        globDirectory: out,
        globPatterns: ['index.html', 'manifest.webmanifest', 'icon*.{svg,png}', 'assets/*.{js,css,woff2}'],
        // seules les polices latines sont préchargées (les autres alphabets sont inutiles ici)
        globIgnores: ['assets/*cyrillic*', 'assets/*vietnamese*', 'assets/*greek*'],
        maximumFileSizeToCacheInBytes: 5_000_000,
      },
      manifest: {
        id: './',
        name: 'Kléos — Deutsch A1 → C2',
        short_name: 'Kléos',
        description: 'Deutsch lernen wie ein Spiel: geführter Lernpfad, Grammatik, Wortschatz, Sprechen, Spiele und Rangliste.',
        lang: 'de',
        start_url: './',
        scope: './',
        display: 'standalone',
        display_override: ['window-controls-overlay', 'standalone'],
        orientation: 'any',
        background_color: '#0e1621',
        theme_color: '#0e1621',
        categories: ['education'],
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [
          { name: 'Lernpfad fortsetzen', url: './#/', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Wortschatz-Karten', url: './#/vocabulaire/revision/tout', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
          { name: 'Sprechen', url: './#/oral', icons: [{ src: 'icon-192.png', sizes: '192x192' }] },
        ],
      },
    }),
  ],
});
