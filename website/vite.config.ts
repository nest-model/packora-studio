import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// База публикации: на GitHub Pages сайт живёт в /packora-studio/.
// Для собственного хостинга достаточно задать PACKORA_BASE=/ (или любой другой путь).
const base = process.env.PACKORA_BASE ?? '/';

export default defineConfig({
  base,
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 1600,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('@react-three')) return 'r3f';
          return undefined;
        },
      },
    },
  },
  server: { port: 5173 },
});
