import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  // Caminhos relativos: o build pode ser publicado em qualquer subpasta do servidor interno.
  base: './',
  plugins: [react()],
  // Versão exibida no topo; o histórico vem do CHANGELOG.md.
  define: { __APP_VERSION__: JSON.stringify(pkg.version) },
  worker: { format: 'es' },
  build: { chunkSizeWarningLimit: 1500 },
  test: { include: ['tests/**/*.test.ts'] },
})
