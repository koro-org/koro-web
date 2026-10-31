'use client';

import { useTranslations } from 'next-intl';
import { type FormEvent, useId } from 'react';

import { ClientForm, ClientSubmitButton } from '@/components/forms/client-form';
import { filterQuery } from '@/features/org/list';
import { useRouter } from '@/i18n/navigation';

/**
 * Katalog arama kutusu (WEB-013): teklif başlığındaki sözcükler sayfa adresine (`?ara=`) yazılır ve sunucu yeniden
 * okur; diğer süzgeçler korunur. Yalnız herkese açık katalog için (kişisel veri aranan listelerde kullanılmaz: orada
 * arama bileşen belleğindedir).
 */
export function QueryForm({
  path,
  name,
  current,
  query,
  maxLength,
}: {
  path: string;
  name: string;
  current?: string;
  query: Readonly<Record<string, string | undefined>>;
  maxLength: number;
}) {
  const t = useTranslations('purchases.catalog');
  const router = useRouter();
  const id = useId();
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get(name) ?? '').trim();
    router.push({ pathname: path, query: filterQuery(query, name, value || undefined) });
  };
  return (
    <ClientForm role="search" onSubmit={submit}>
      <label htmlFor={id}>{t('search')}</label>
      <input id={id} name={name} type="search" defaultValue={current} maxLength={maxLength} />
      <ClientSubmitButton>{t('searchSubmit')}</ClientSubmitButton>
    </ClientForm>
  );
}
