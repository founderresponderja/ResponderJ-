// Ecrã da área de cliente para os testes E2E (RJ-8.1): o mesmo Clerk falso da verificação de acessibilidade.
import path from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const repo = path.resolve(__dirname, '../..');
export default defineConfig({
  root: __dirname,
  plugins: [react()],
  css: { postcss: repo },
  resolve: { alias: { '@clerk/clerk-react': path.resolve(repo, 'scripts/a11y-check/clerk-stub.tsx'), '@': repo, '@shared': path.resolve(repo, 'shared') } },
  build: { outDir: '/tmp/rj-e2e-app', emptyOutDir: true },
});
