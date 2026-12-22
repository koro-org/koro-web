import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      // `server-only` paketi React Server ortamı dışında import'ta hata fırlatır; testte boş modül.
      'server-only': fileURLToPath(new URL('./src/test/server-only.ts', import.meta.url)),
    },
  },
  test: {
    environment: 'node',
    // next-intl'in ESM derlemesi `next/server`'ı uzantısız import eder; Vite üzerinden çözülsün.
    server: { deps: { inline: ['next-intl'] } },
    include: ['src/**/*.test.ts', 'src/**/*.test.tsx', 'lighthouse/**/*.test.ts'],
    // Mac yük kuralı: tek işçi (koro-files CLAUDE.md). CI'da dosyalar dört işe bölünür (`--shard`, ci.yml `unit`; OPS-043).
    maxWorkers: 1,
    fileParallelism: false,
  },
});
