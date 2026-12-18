'use client';

import { useTranslations } from 'next-intl';
import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

import { LoadMore } from '@/components/load-more';
import { buttonVariants } from '@/components/ui/button';
import { CardList, CardListItem } from '@/components/ui/card-list';
import { EmptyState } from '@/components/ui/empty-state';
import { Input } from '@/components/ui/input';
import { type CursorPage, useCursorPages } from '@/lib/api/cursor-pages';
import { problemMessageKey } from '@/lib/api/problems';
import { useKeyTranslator } from '@/lib/forms/use-api-form';
import { FORM_ERROR_KEYS } from '@/lib/forms/zod-messages';

/**
 * Seçmeli arama (ortak parça; WEB-052): etkinlik araması (`EventSearch`, WEB-022/046) ve şirket segmentinin üniversite,
 * bölüm, kulüp seçicileri aynı kalıbı kullanır. Arama bir liste ucunun `q`'sudur (kişisel olmayan metin; ham istek
 * fonksiyonu, sorgu önbelleği yok); metin ve sonuçlar yalnız bileşen belleğinde (adres, geçmiş yok). Yalnız düğmeyle ya
 * da Enter'la; arama kutusu çevreleyen formun alanı değildir (gövdeye girmez, iç içe form yok, Enter formu göndermez).
 * Hangi sonucun seçilebildiğini çağıran Go'nun bayrağıyla söyler (`pickable`); seçilemeyen sonuç görünür, nedeni
 * yazılır.
 */
export type SearchRow = { value: string; pickable: boolean };

export type SearchPage<R extends SearchRow> = (
  q: string,
  cursor?: string,
) => Promise<CursorPage<R>>;

/** Sözleşmenin ortak `q` alt sınırı ("Free text, 2-100 characters"). */
export const SEARCH_Q_MIN = 2;
export const SEARCH_PAGE_SIZE = 20;

/** Arama metninin ön denetimi (sözleşme: 2–`max` karakter); ileti çeviri anahtarı. */
export function searchQueryError(text: string, max: number): string | undefined {
  if (text.length === 0) return FORM_ERROR_KEYS.required;
  if (text.length < SEARCH_Q_MIN) return FORM_ERROR_KEYS.tooShort;
  if (text.length > max) return FORM_ERROR_KEYS.tooLong;
  return undefined;
}

export type ItemSearchProps<R extends SearchRow> = {
  search: SearchPage<R>;
  onPick: (row: R) => void;
  title: string;
  intro: string;
  /** Arama kutusunun etiketi ve ipucu; `max` sözleşmenin `q` üst sınırı. */
  query: { label: string; hint: string; max: number };
  empty: string;
  /** Seçilemeyen sonucun yanındaki not. */
  unavailable: string;
  /** Sonuç satırının metni (seçim düğmesi ayrıca eklenir). */
  renderRow: (row: R) => ReactNode;
  /** Seçim düğmesinin erişilebilir adı. */
  pickLabel: (row: R) => string;
  /**
   * Sıkı görünüm (WEB-121, şirket kitle düzenleyicisi): başlık, giriş ve ipucu yalnız ekran okuyucuya; görünen yalnız
   * arama kutusu + "Ara" (prototipte boyut başına yalnız etiket ve seçimler var).
   */
  compact?: boolean;
};

type Found<R> = { q: string; first: CursorPage<R>; generation: number };

export function ItemSearch<R extends SearchRow>({
  search,
  onPick,
  title,
  intro,
  query,
  empty,
  unavailable,
  renderRow,
  pickLabel,
  compact = false,
}: ItemSearchProps<R>) {
  const t = useTranslations('itemSearch');
  const { tk, has } = useKeyTranslator();
  const id = useId();
  const [q, setQ] = useState('');
  const [errorKey, setErrorKey] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [found, setFound] = useState<Found<R>>();

  const run = async () => {
    if (busy) return;
    const text = q.trim();
    const invalid = searchQueryError(text, query.max);
    setErrorKey(invalid);
    if (invalid) return;
    setBusy(true);
    try {
      const first = await search(text);
      setFound((s) => ({ q: text, first, generation: (s?.generation ?? 0) + 1 }));
    } catch (error) {
      setErrorKey(problemMessageKey(error, has));
    } finally {
      setBusy(false);
    }
  };

  const inputId = `${id}-q`;
  const hintId = `${id}-hint`;
  const errorId = `${id}-error`;
  const results = (
    <div aria-live="polite">
      {found ? (
        <SearchResults
          key={found.generation}
          q={found.q}
          first={found.first}
          search={search}
          onPick={onPick}
          empty={empty}
          unavailable={unavailable}
          renderRow={renderRow}
          pickLabel={pickLabel}
        />
      ) : null}
    </div>
  );
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Enter çevreleyen formu göndermez, aramayı yapar.
    if (event.key === 'Enter') {
      event.preventDefault();
      void run();
    }
  };
  if (compact) {
    return (
      <div role="search" aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
        <p id={`${id}-title`} className="sr-only">
          {title}
        </p>
        <label htmlFor={inputId} className="sr-only">
          {query.label}
        </label>
        <p id={hintId} className="sr-only">
          {query.hint}
        </p>
        {errorKey ? (
          <p id={errorId} className="m-0 panel-govde-kucuk text-destructive">
            {tk(errorKey)}
          </p>
        ) : null}
        <div className="flex max-w-120 gap-2">
          <Input
            id={inputId}
            type="search"
            value={q}
            autoComplete="off"
            maxLength={query.max}
            aria-invalid={errorKey ? true : undefined}
            aria-describedby={errorKey ? `${hintId} ${errorId}` : hintId}
            onChange={(event) => setQ(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={query.label}
            className="min-w-0 flex-1"
          />
          <button
            type="button"
            onClick={() => void run()}
            aria-disabled={busy || undefined}
            className={buttonVariants({ variant: 'secondary' })}
          >
            {busy ? t('searching') : t('submit')}
          </button>
        </div>
        {results}
      </div>
    );
  }
  return (
    <div role="search" aria-labelledby={`${id}-title`}>
      <p id={`${id}-title`}>{title}</p>
      <p>{intro}</p>
      <label htmlFor={inputId}>{query.label}</label>
      <p id={hintId}>{query.hint}</p>
      {errorKey ? <p id={errorId}>{tk(errorKey)}</p> : null}
      <input
        id={inputId}
        type="search"
        value={q}
        autoComplete="off"
        maxLength={query.max}
        aria-invalid={errorKey ? true : undefined}
        aria-describedby={errorKey ? `${hintId} ${errorId}` : hintId}
        onChange={(event) => setQ(event.target.value)}
        onKeyDown={onKeyDown}
      />{' '}
      <button
        type="button"
        onClick={() => void run()}
        aria-disabled={busy || undefined}
        className={buttonVariants({ variant: 'outline' })}
      >
        {busy ? t('searching') : t('submit')}
      </button>
      {results}
    </div>
  );
}

function SearchResults<R extends SearchRow>({
  q,
  first,
  search,
  onPick,
  empty,
  unavailable,
  renderRow,
  pickLabel,
}: {
  q: string;
  first: CursorPage<R>;
} & Pick<
  ItemSearchProps<R>,
  'search' | 'onPick' | 'empty' | 'unavailable' | 'renderRow' | 'pickLabel'
>) {
  const t = useTranslations('itemSearch');
  const pages = useCursorPages<R>(first, async (cursor) => ({
    status: 200,
    data: await search(q, cursor),
  }));
  if (pages.items.length === 0) return <EmptyState title={empty} />;
  return (
    <>
      <CardList>
        {pages.items.map((row) => (
          <CardListItem key={row.value}>
            <p>
              {renderRow(row)}{' '}
              {row.pickable ? (
                <button
                  type="button"
                  aria-label={pickLabel(row)}
                  onClick={() => onPick(row)}
                  className={buttonVariants({ variant: 'outline' })}
                >
                  {t('pick')}
                </button>
              ) : (
                <span>{unavailable}</span>
              )}
            </p>
          </CardListItem>
        ))}
      </CardList>
      <LoadMore pages={pages} />
    </>
  );
}
