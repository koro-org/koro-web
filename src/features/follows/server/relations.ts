import 'server-only';

import { cache } from 'react';

import {
  getListMyOrgRelationsUrl,
  type listMyOrgRelationsResponse,
} from '@/lib/api/generated/endpoints/feed/feed';
import { listMyOrgRelationsQueryOrgIdMax } from '@/lib/api/generated/zod/feed/feed.zod';
import { okData } from '@/lib/api/http';
import { ApiError, serverFetch } from '@/lib/api/server';
import { isUuid } from '@/lib/ids';

import { type OrgRelation, toOrgRelation } from '../relations';

/**
 * Okurun takip/sessiz/üyelik durumu (`listMyOrgRelations`, BE-122): public org sayfası ve kart düğmelerinin başlangıç
 * durumu. Public org okumaları okur durumu taşımaz (anonim yanıt önbellekte kalsın diye); bu okuma **oturumla ve
 * önbelleksiz** (`serverFetch`), yalnız public sayfadaki önbellek dışı `<Suspense>` deliğinden (`OrgActions`).
 *
 * Sayfa başına tek toplu çağrı: aynı sayfanın her deliği **aynı kimlik listesini** verir; React `cache` istek ömrü
 * boyunca anahtar başına bir kez okur ("use cache" değil, kişisel veri istekler arasında saklanmaz). Sözleşme sınırı
 * (`org_id` en çok 50) aşılırsa parçalara bölünür.
 *
 * Sonuç: `null` = oturum geçersiz (401; çağıran giriş bağlantısını gösterir). Başka hata → boş harita (düğmeler açma
 * eylemiyle başlar; uçlar idempotent). Go istenen her kimliğe bir öğe döndürür.
 */
export type OrgRelations = ReadonlyMap<string, OrgRelation>;

const loadRelations = cache(async (key: string): Promise<OrgRelations | null> => {
  const ids = key.split(',');
  const chunks: string[][] = [];
  for (let i = 0; i < ids.length; i += listMyOrgRelationsQueryOrgIdMax) {
    chunks.push(ids.slice(i, i + listMyOrgRelationsQueryOrgIdMax));
  }
  try {
    const relations = new Map<string, OrgRelation>();
    for (const org_id of chunks) {
      const page = okData(
        await serverFetch<listMyOrgRelationsResponse>(getListMyOrgRelationsUrl({ org_id })),
      );
      for (const r of page.items) relations.set(r.org_id, toOrgRelation(r));
    }
    return relations;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    return new Map();
  }
});

export async function myOrgRelations(orgIds: readonly string[]): Promise<OrgRelations | null> {
  const ids = [...new Set(orgIds.filter(isUuid))];
  if (ids.length === 0) return new Map();
  return loadRelations(ids.join(','));
}
