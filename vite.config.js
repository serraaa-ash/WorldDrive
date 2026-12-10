import { defineConfig } from 'vite';

// En GitHub Pages el juego vive en /WorldDrive/; en tu PC (npm run dev) en la raíz.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/WorldDrive/' : '/',
}));
