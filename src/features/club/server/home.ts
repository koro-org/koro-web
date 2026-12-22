import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type getClubRegistrationTrendResponse,
  type getClubStatsResponse,
  getGetClubRegistrationTrendUrl,
  getGetClubStatsUrl,
  getGetOrgHomeSummaryUrl,
  type getOrgHomeSummaryResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

/**
 * Kulüp ana sayfasının okumaları (WEB-197). Go 403 (rol) ya da 404 (hassas kulüpte platform personeli) → `null`:
 * içgörü çizilmez. MFA eksikse fırlar (`surfaceMfa`, sayfa kapısı
 * doğrulama adımını gösterir). 5xx ve ağ hatası fırlar, çağıran yerinde "Yüklenemedi." der. `cache`: kabuktaki bekleyenler ve
 * sayfa aynı istekte tek okuma; istekler arası saklama yok.
 */
const HIDDEN = { missing: [403, 404], surfaceMfa: true };

/** Bekleyenler + son 30 günün sayıları (`getOrgHomeSummary`). */
export const loadClubHomeSummary = cache(async (orgId: string) =>
  fetchMine<getOrgHomeSummaryResponse>(getGetOrgHomeSummaryUrl(orgId), HIDDEN),
);

/** Kulüp istatistiği: verilen dönem (özetin `range`'i) ya da Go'nun varsayılanı (son 12 takvim ayı). */
export async function loadClubStats(orgId: string, range?: { from: string; to: string }) {
  return fetchMine<getClubStatsResponse>(
    getGetClubStatsUrl(orgId, range && { from: range.from, to: range.to }),
    HIDDEN,
  );
}

/** Sıradaki ve önceki etkinliğin gün gün toplam kaydı (BE-293); kişi yok. */
export async function loadRegistrationTrend(orgId: string) {
  return fetchMine<getClubRegistrationTrendResponse>(getGetClubRegistrationTrendUrl(orgId), HIDDEN);
}
