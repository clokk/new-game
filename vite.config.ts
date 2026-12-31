import { defineConfig } from 'vite';

// (relative addresses: the game is played from many places)
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 2000 } });
