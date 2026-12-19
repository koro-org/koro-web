'use client';

import { useTransition } from 'react';

import { useHydrated } from '@/components/forms/client-form';
import { type FilterQuery, withParam } from '@/components/koro/filter-query';
import { Combobox } from '@/components/ui/combobox';
import { useRouter } from '@/i18n/navigation';

import type { SectorOption } from '../sectors';

const ID = 'sirket-sektor';
const CONTROL =
  'min-h-11 w-full rounded-full sm:max-w-80 border-[1.5px] border-input bg-card px-4 text-[15px] font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';

/**
 * Şirketler listesinin sektör süzgeci (WEB-129; koro-design#3 A17: çok seçenekte çip değil seçici). Listenin GET formu
 * içindedir: JS'siz `<select>` (Enter ile gönderilir), hidrasyondan sonra aramalı seçici; seçince çipler gibi yeni
 * adrese gider (öteki süzgeçler korunur, sayfa sayısı düşer). Değer form gönderilince de taşınır (gizli alan).
 */
export function SectorFilter({
  path,
  query,
  name,
  label,
  all,
  value = '',
  options,
}: {
  path: string;
  query: FilterQuery;
  /** Adres parametresi. */
  name: string;
  label: string;
  /** Süzgeçsiz seçeneğin metni ("Tüm sektörler"). */
  all: string;
  value?: string;
  options: readonly SectorOption[];
}) {
  const hydrated = useHydrated();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <div className="min-w-0 md:w-80 md:shrink-0">
      <label htmlFor={ID} className="sr-only">
        {label}
      </label>
      {hydrated ? (
        <>
          {value ? <input type="hidden" name={name} value={value} /> : null}
          <Combobox
            id={ID}
            options={options}
            value={value}
            onChange={(next) =>
              startTransition(() =>
                router.push({ pathname: path, query: withParam(query, name, next || undefined) }),
              )
            }
            placeholder={all}
            empty={all}
            label={label}
            aria-busy={pending || undefined}
            className={CONTROL}
          />
        </>
      ) : (
        <select id={ID} name={name} defaultValue={value} className={CONTROL}>
          <option value="">{all}</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
