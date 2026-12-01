import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const repo = path.resolve(__dirname, '../..');
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  css: { postcss: repo },
  resolve: { alias: { '@clerk/clerk-react': path.resolve(__dirname, 'clerk-stub.tsx'), '@': repo, '@shared': path.resolve(repo, 'shared') } },
  build: { outDir: '/tmp/rjharness', emptyOutDir: true },
});
