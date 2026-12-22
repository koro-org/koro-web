import 'server-only';

import { cache } from 'react';

import { fetchMine } from '@/features/me/server/fetch';
import {
  type getCompanyStatsResponse,
  getGetCompanyStatsUrl,
  getGetOrgHomeSummaryUrl,
  type getOrgHomeSummaryResponse,
} from '@/lib/api/generated/endpoints/stats/stats';

/**
 * Şirketin ana sayfa özeti (`getOrgHomeSummary`: bekleyenler + son 30 günün dört sayısı). Kabuk (üst çubuktaki
 * bekleyenler, WEB-167) ve ana sayfa (WEB-168) aynı istekte okur: `cache` aynı sunucu isteğinde tek okumaya indirir;
 * istekler arası saklama yok (`fetchMine`, no-store). Go 403 → `null` (rol; bölüm çizilmez), MFA eksikse fırlar
 * (`surfaceMfa`, sayfa kapısı doğrulama adımını gösterir). 5xx/ağ hatası fırlar, çağıran yerinde "Yüklenemedi." der.
 */
export const loadCompanyHomeSummary = cache(async (orgId: string) =>
  fetchMine<getOrgHomeSummaryResponse>(getGetOrgHomeSummaryUrl(orgId), {
    missing: [403],
    surfaceMfa: true,
  }),
);

/**
 * Şirket istatistiği, özetin dönemiyle (`HomeSummary.range`; Go'nun iki varsayılan dönemi ayrışmasın diye açıkça
 * verilir). Kabuktaki "teslim bekleyen" satırı ve ana sayfa aynı argümanlarla okur, `cache` tek okumaya indirir.
 * Go 403/404 → `null` (rol, MFA; bölüm çizilmez).
 */
export const loadCompanyHomeStats = cache(async (orgId: string, from: string, to: string) =>
  fetchMine<getCompanyStatsResponse>(getGetCompanyStatsUrl(orgId, { from, to }), {
    missing: [403, 404],
  }),
);
