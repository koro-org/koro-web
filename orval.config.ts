import { defineConfig } from 'orval';

/**
 * Backend sözleşmesinden (api/openapi.yaml) tip güvenli istemci üretir. Çıktı `src/lib/api/generated/`
 * altındadır, git'e girmez ve elle düzenlenmez. Güncellemek için: `npm run api:sync` (koro-mobile ile aynı düzen).
 *
 * - `koro`: TanStack Query hook'ları + istek fonksiyonları + URL yardımcıları (`get…Url`). Hook'lar tarayıcı
 *   istemcisini (`src/lib/api/client.ts`, aynı origin `/api`) kullanır. Sunucu bileşenleri hook kullanmaz;
 *   üretilen tip ve URL yardımcılarıyla `src/lib/api/server.ts`'i çağırır.
 * - `koroZod`: form ve yanıt doğrulaması için Zod 4 şemaları.
 */
export default defineConfig({
  koro: {
    input: { target: './api/openapi.yaml' },
    output: {
      mode: 'tags-split',
      target: './src/lib/api/generated/endpoints',
      schemas: './src/lib/api/generated/model',
      client: 'react-query',
      httpClient: 'fetch',
      clean: true,
      override: {
        mutator: { path: './src/lib/api/client.ts', name: 'apiClient' },
        // `useQuery` bilerek verilmez: Orval varsayılanı GET → useQuery, diğer yöntemler → useMutation.
        // (`useQuery: true` POST/PUT/DELETE'i de sorgu kancasına çeviriyordu; WEB-002.)
        query: { useInfinite: false, signal: true },
      },
      // Testlerde API taklidi: her uç için MSW işleyicisi (`*.msw.ts`, faker ile örnek yanıt). Yalnız testler
      // içe aktarır; uygulama paketine girmez.
      mock: { generators: [{ type: 'msw', delay: false }] },
    },
  },
  koroZod: {
    input: { target: './api/openapi.yaml' },
    output: {
      mode: 'tags-split',
      target: './src/lib/api/generated/zod',
      client: 'zod',
      fileExtension: '.zod.ts',
      clean: true,
    },
  },
});
