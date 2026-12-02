import 'server-only';

import { readIngestSummary, settle } from '@/features/admin/home/server/read';
import type { IngestSummaryDTO } from '@/lib/api/generated/model';

/**
 * Toplama ekranlarının özeti (BE-231 `adminGetIngestSummary`; genel bakışla aynı okuma): şerit ve sekme sayaçları için
 * ikincil okuma. Go 403/404/429 ya da başka Go hatası → `null` (şerit ve sayaçlar görünmez, sayfa düşmez).
 */
export async function readStripSummary(): Promise<IngestSummaryDTO | null> {
  const result = await settle(readIngestSummary());
  return result.ok ? result.value : null;
}
