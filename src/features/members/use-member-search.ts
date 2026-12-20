'use client';

import { useEffect, useState } from 'react';

import { listOrgMembers, queryOrgMembers } from '@/lib/api/generated/endpoints/orgs/orgs';
import type {
  ListOrgMembersParams,
  MemberList,
  QueryOrgMembersInputBody,
} from '@/lib/api/generated/model';
import { ApiError, okData } from '@/lib/api/http';
import { useReportProblem } from '@/lib/api/problem-boundary';
import { problemMessageKey } from '@/lib/api/problems';
import { NO_STORE } from '@/lib/download';
import { useKeyTranslator } from '@/lib/forms/use-api-form';

import { memberSearchInput } from './search';

/** Yazmanın bitmesi beklenir; her tuşta istek atılmaz (Go `search` sınıfı: dakikada 60). */
export const MEMBER_SEARCH_DELAY_MS = 300;

export type MemberFilter = Pick<ListOrgMembersParams, 'status' | 'role'>;

type Search = Omit<QueryOrgMembersInputBody, 'cursor'>;
type Settled = { key: string; search: Search } & ({ first: MemberList } | { error: unknown });

/** Listenin o an gösterdiği kaynak: ilk sayfa ve devamını okuyan istek (imleç hangi uçtan geldiyse oraya döner). */
export type MemberSource = {
  first: MemberList;
  fetchPage: (cursor: string) => Promise<{ status: number; data: unknown }>;
};

export type MemberSearchState =
  | { phase: 'none' }
  | { phase: 'short' }
  | { phase: 'searching' }
  | { phase: 'found' }
  | { phase: 'failed'; errorKey: string };

/**
 * Üye listesinde ada göre arama (WEB-190; BE-285 `queryOrgMembers`). Kutu boşken liste, sunucudan gelen ilk sayfa +
 * `listOrgMembers` devamıdır. Katlanmış iki harften sonra `MEMBER_SEARCH_DELAY_MS` beklenir ve aynı süzgeçle (durum,
 * rol) Go'da aranır; yeni harf bekleyen ya da süren isteği iptal eder. Sonuç gelene dek önceki görünüm kalır
 * ("Aranıyor…"). Devam sayfası **o sonucu getiren** sorguyla okunur, `next_cursor` gövdede gider (Go imleci sorguya
 * bağlar; adrese yazılmaz). **KVKK:** ad yalnız bu bileşenin belleğinde ve istek gövdesinde; adres, geçmiş, sorgu
 * önbelleği, depo ve log yok. Sayfa sunucuda yenilenince (`router.refresh()`, ör. satır eylemi sonrası) arama yeniden
 * koşar. 429 kibar bir "bekle" iletisidir; öteki hatalar sözleşmenin hata metni.
 */
export function useMemberSearch({
  orgId,
  filter,
  pageSize,
  first,
}: {
  orgId: string;
  filter: MemberFilter;
  pageSize: number;
  first: MemberList;
}) {
  const { has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const [value, setValue] = useState('');
  const [settled, setSettled] = useState<Settled>();
  const input = memberSearchInput(value);
  const { status, role } = filter;
  const search: Search | undefined =
    input.kind === 'query'
      ? { q: input.q, limit: pageSize, ...(status ? { status } : {}), ...(role ? { role } : {}) }
      : undefined;
  const key = search && JSON.stringify(search);

  useEffect(() => {
    if (key === undefined) return;
    const body = JSON.parse(key) as Search;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      queryOrgMembers(orgId, body, { ...NO_STORE, signal: controller.signal })
        .then((response) => {
          if (!controller.signal.aborted)
            setSettled({ key, search: body, first: okData(response) });
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted) return;
          reportProblem(error);
          setSettled({ key, search: body, error });
        });
    }, MEMBER_SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
    // `first` değişince (sayfa sunucuda yenilendi) arama yeniden koşar.
  }, [orgId, key, first, reportProblem]);

  const list: MemberSource = {
    first,
    fetchPage: (cursor) => listOrgMembers(orgId, { ...filter, limit: pageSize, cursor }),
  };
  if (key === undefined) {
    const state: MemberSearchState = { phase: input.kind === 'short' ? 'short' : 'none' };
    return { value, setValue, state, source: list };
  }
  // Sonuç gelene dek son arama sonucu (yoksa liste) görünür; devamı o sonucu getiren sorguyla okunur.
  const shown = settled && 'first' in settled ? settled : undefined;
  const source: MemberSource = shown
    ? {
        first: shown.first,
        fetchPage: (cursor) => queryOrgMembers(orgId, { ...shown.search, cursor }, NO_STORE),
      }
    : list;
  const state: MemberSearchState =
    settled?.key !== key
      ? { phase: 'searching' }
      : 'error' in settled
        ? { phase: 'failed', errorKey: searchErrorKey(settled.error, has, audience) }
        : { phase: 'found' };
  return { value, setValue, state, source };
}

function searchErrorKey(
  error: unknown,
  has: (key: string) => boolean,
  audience: Parameters<typeof problemMessageKey>[2],
): string {
  if (error instanceof ApiError && error.status === 429) return 'members.search.rateLimited';
  return problemMessageKey(error, has, audience);
}
