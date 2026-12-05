import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  // Tauri's devUrl (src-tauri/tauri.conf.json) expects the dev server on 5173.
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
    watch: { ignored: ['**/src-tauri/**'] },
  },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // Registration is done manually in src/main.tsx (skipped under Tauri).
      injectRegister: false,
      includeAssets: ['icon.svg', 'apple-touch-icon.png'],
      manifest: {
        name: 'Kyube Timer — Precision Speedcubing Timer',
        short_name: 'Kyube Timer',
        description:
          'WCA-standard speedcubing timer with real-time 2D scramble visualization, deep statistics, phase splits, metronome, and offline PWA support.',
        theme_color: '#0b0d12',
        background_color: '#0b0d12',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        scope: '/',
        categories: ['games', 'utilities', 'productivity'],
        shortcuts: [
          {
            name: 'WCA Competition Round',
            short_name: 'Comp Round',
            description: 'Start a 5-solve official WCA Ao5 round',
            url: '/?mode=comp',
          },
          {
            name: '1v1 Battle Arena',
            short_name: '1v1 Battle',
            description: 'Race head-to-head on the same scramble',
            url: '/?mode=battle',
          },
          {
            name: 'CFOP Drill Trainer',
            short_name: 'Drill Trainer',
            description: 'Practice 57 OLL, 21 PLL & 3BLD Speffz',
            url: '/?mode=tools',
          },
          {
            name: '3D Virtual Cube',
            short_name: 'Virtual 3D',
            description: 'Solve a 3D speedcube with keyboard controls',
            url: '/?mode=virtual',
          },
        ],
        icons: [
          {
            src: 'pwa-192x192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512x512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-maskable-512x512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          {
            src: 'icon.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff,woff2}'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: {
        enabled: false,
      },
    }),
  ],
  build: {
    target: 'es2022',
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks: {
          vendor: ['react', 'react-dom', 'lucide-react'],
        },
      },
    },
  },
});
