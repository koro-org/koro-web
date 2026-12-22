'use client';

import { useRef, useState } from 'react';

import { useKeyTranslator } from '@/lib/forms/key-translator';

import { okData } from './http';
import { useReportProblem } from './problem-boundary';
import { problemMessageKey } from './problems';

/**
 * İmleçli (`next_cursor`) kişisel listelerin "daha fazla" düğmesi. İlk sayfa sunucuda gelir (sayfa verisi,
 * `serverFetch`); sonraki sayfalar tarayıcıdan Orval'ın ham istek fonksiyonuyla eklenir. İmleç **URL'ye konmaz**
 * (Go'nun imleci kayıt kimliği/zamanı taşıyabilir; kişisel veri query string'e girmez) ve sorgu önbelleğine
 * girmez. Sayfa verisi yenilenince (`router.refresh()` → yeni ilk sayfa) eklenen sayfalar sıfırlanır.
 */
export type CursorPage<T> = { items: T[]; next_cursor?: string };

type FetchPage = (cursor: string) => Promise<{ status: number; data: unknown }>;

type State<T> = { first: CursorPage<T>; more: T[]; cursor?: string };

/** Aynı ilk sayfa mı: aynı imleç ve aynı öğeler (`===`). Satır içi yazılmış sabit sayfa sonsuz döngü yaratmaz. */
function samePage<T>(a: CursorPage<T>, b: CursorPage<T>): boolean {
  return (
    a === b ||
    (a.next_cursor === b.next_cursor &&
      a.items.length === b.items.length &&
      a.items.every((item, i) => item === b.items[i]))
  );
}

export function useCursorPages<T>(first: CursorPage<T>, fetchPage: FetchPage) {
  const { has, audience } = useKeyTranslator();
  const reportProblem = useReportProblem();
  const [state, setState] = useState<State<T>>({ first, more: [], cursor: first.next_cursor });
  const [loading, setLoading] = useState(false);
  const [errorKey, setErrorKey] = useState<string>();
  const inFlight = useRef(false);

  // Sunucudan yeni ilk sayfa geldi: render sırasında türetilmiş durumu sıfırla (React'in önerdiği kalıp).
  let current = state;
  if (!samePage(state.first, first)) {
    current = { first, more: [], cursor: first.next_cursor };
    setState(current);
  }

  const loadMore = async () => {
    const cursor = current.cursor;
    if (!cursor || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setErrorKey(undefined);
    try {
      const page = okData(await fetchPage(cursor)) as CursorPage<T>;
      setState((s) =>
        s.first === current.first
          ? { first: s.first, more: [...s.more, ...page.items], cursor: page.next_cursor }
          : s,
      );
    } catch (error) {
      reportProblem(error);
      setErrorKey(problemMessageKey(error, has, audience));
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  };

  return {
    items: [...current.first.items, ...current.more],
    hasMore: Boolean(current.cursor),
    loading,
    errorKey,
    loadMore,
  };
}
