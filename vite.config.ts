import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { devvit } from '@devvit/start/vite';

export default defineConfig({
  plugins: [react(), devvit()],
  build: {
    // Phaser is loaded lazily as its own chunk (~1.2 MB minified, ~300 KB gzipped) and can't be split further.
    chunkSizeWarningLimit: 1400,
  },
});
