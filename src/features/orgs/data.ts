import 'server-only';

import { cacheLife, cacheTag } from 'next/cache';

import { fetchPublic } from '@/features/public/fetch';
import { getGetOrgBySlugUrl } from '@/lib/api/generated/endpoints/orgs/orgs';
import type { OrgPublicDTO } from '@/lib/api/generated/model';
import { orgTag } from '@/lib/cache-tags';
import { serverEnv } from '@/lib/env';

import { isPublicOrg, type OrgView, toOrgView } from './view';

/**
 * Slug → org (public profil). Önbellek: `club:<slug>` / `company:<slug>` (Go org değişince geçersiz kılar).
 * Bulunamayan ya da public sayfası olmayan türdeki org kısa ömürlü önbelleklenir (etiketi yok; yeni açılan org
 * en geç birkaç dakikada görünür). Çağıran slug'ı `isOrgSlug` ile doğrulamış olmalı.
 */
export async function loadOrgBySlug(slug: string): Promise<OrgView | null> {
  'use cache';
  const dto = await fetchPublic<OrgPublicDTO>(getGetOrgBySlugUrl(slug));
  const tag = dto ? orgTag(dto.kind, dto.slug) : undefined;
  if (!dto || !isPublicOrg(dto)) {
    cacheLife('minutes');
    return null;
  }
  if (tag) cacheTag(tag);
  else cacheLife('minutes');
  return toOrgView(dto, serverEnv().KORO_PUBLIC_MEDIA_ORIGIN);
}
