import { z } from 'zod';

import type { ClubDTO, UpdateClubInputBody } from '@/lib/api/generated/model';
import {
  UpdateClubBody,
  updateClubBodyFoundedYearMax,
} from '@/lib/api/generated/zod/directory/directory.zod';
import { blankAsUndefined } from '@/lib/forms/schema';

/**
 * Kulübün katalog bilgisi (`updateClub`; WEB-010) — form değerleri ↔ gövde (saf; birim testli). Kurallar sözleşmeden
 * (`UpdateClubBody`); ağ adı biçimi, https zorunluluğu ve hassas kategori kuralı (`directory.sensitivity_required`)
 * Go'da. Bağlantı listesi gövdede **bütünüyle** gider (sözleşme: "replaces every link"; `{}` temizler); kuruluş yılı
 * boşaltılırsa `0` (sözleşme: "0 clears it"). Yalnız değişen alanlar gönderilir.
 */
const B = UpdateClubBody.shape;

export const CLUB_CATEGORIES = B.category.unwrap().options;
export const JOIN_POLICIES = B.join_policy.unwrap().options;
/** Sözleşmede bağlantı sayısı sınırı açıklamada ("at most 10"); Go yine denetler. */
export const MAX_SOCIAL_LINKS = 10;

export const catalogSchema = z.object({
  category: B.category.unwrap(),
  join_policy: B.join_policy.unwrap(),
  founded_year: blankAsUndefined(z.coerce.number().pipe(B.founded_year.unwrap()).optional()),
  links: z
    .array(z.object({ network: z.string().trim(), url: z.string().trim() }))
    .max(MAX_SOCIAL_LINKS),
});

export type CatalogInput = z.input<typeof catalogSchema>;
export type CatalogValues = z.output<typeof catalogSchema>;

export const FOUNDED_YEAR_MAX = updateClubBodyFoundedYearMax;

/** Formun gördüğü kulüp alanları (istemciye yalnız bunlar verilir). */
export type CatalogClub = Pick<
  ClubDTO,
  'club_id' | 'category' | 'join_policy' | 'founded_year' | 'social_links'
>;

export function catalogDefaults(club: CatalogClub): CatalogInput {
  return {
    category: club.category as CatalogInput['category'],
    join_policy: club.join_policy,
    founded_year: club.founded_year ? String(club.founded_year) : '',
    links: Object.entries(club.social_links ?? {})
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([network, url]) => ({ network, url })),
  };
}

type Dirty = Partial<Record<keyof CatalogValues, unknown>>;

export function catalogBody(values: CatalogValues, dirty: Dirty): UpdateClubInputBody {
  const body: UpdateClubInputBody = {};
  if (dirty.category) body.category = values.category;
  if (dirty.join_policy) body.join_policy = values.join_policy;
  if (dirty.founded_year) body.founded_year = values.founded_year ?? 0;
  if (dirty.links) {
    body.social_links = Object.fromEntries(
      values.links.filter((l) => l.network || l.url).map((l) => [l.network, l.url]),
    );
  }
  return body;
}
