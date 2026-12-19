import { SearchIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import { aramaGonderClass, aramaSimgesiClass } from '@/components/koro/arama-alani';
import { CipBaglanti, CipGrubu } from '@/components/koro/cip';
import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { compactQuery, withParam } from '@/components/koro/filter-query';
import { cn } from '@/lib/utils';

export type ListeSecenegi = { value: string; label: string };

/** Tek seçimli çip grubu: "Tüm …" çipi + seçenekler. Seçenek çoksa (`CHIP_LIMIT`) yerine seçici çizilir. */
export type ListeCipGrubu = {
  /** Adres parametresi (Türkçe). */
  name: string;
  /** Grubun erişilebilir adı ("Üniversite", "Şehir"). */
  label: string;
  /** Süzgeçsiz çipin metni ("Tüm üniversiteler"). */
  all: string;
  /** Adresteki geçerli değer. */
  value?: string;
  options: readonly ListeSecenegi[];
};

export type ListeAramasi = {
  /** Adres parametresi (`ara`). */
  name: string;
  /** Yer tutucu ve erişilebilir ad ("Kulüp ara"). */
  label: string;
  value?: string;
  minLength?: number;
  maxLength: number;
};

/** Bu sayıdan çok seçenekli grup çip şeridi yerine seçicidir (yüzlerce üniversite ya da şehir çip olarak sığmaz). */
export const CHIP_LIMIT = 12;

const fieldId = (name: string) => `liste-${name}`;

/**
 * Herkese açık dizin listelerinin süzgeci (koro-design S1 `koro-liste-filtre`, WEB-112: Kulüpler, Üniversiteler,
 * Şirketler): en çok 520 px arama kutusu, altında tek seçimli çip şeritleri (dar ekranda yatay kayar, 1024 px'te
 * sarılır). JS'siz GET süzgeci (mimari test izin listesi): büyüteç süs, Enter gönderir (`arama-alani.ts`, A5); çipler
 * bağlantıdır (seçili `aria-current` + onay simgesi), çip değerleri formda gizli alanla taşınır. Gönderim ve çip sayfa
 * sayısını/imleci düşürür. Kişisel alan yok.
 */
export async function ListeFiltresi({
  path,
  search,
  groups,
  selector,
}: {
  /** Süzgeçsiz liste yolu. */
  path: string;
  search: ListeAramasi;
  groups: readonly ListeCipGrubu[];
  /** Aramadan sonra çizilen kendi alanı olan süzgeç (şirketlerde aramalı sektör seçici; kendi değerini taşır). */
  selector?: ReactNode;
}) {
  const t = await getTranslations('public.filters');
  const query = compactQuery({
    [search.name]: search.value,
    ...Object.fromEntries(groups.map((group) => [group.name, group.value])),
  });
  const chipGroups = groups.filter((group) => group.options.length <= CHIP_LIMIT);
  const selectGroups = groups.filter((group) => group.options.length > CHIP_LIMIT);
  // Çip ya da temizleme yumuşak gezinmedir: anahtar süzgeç değişince formu yeniden kurar, yazılmış değer kalmaz.
  return (
    <form
      key={JSON.stringify(query)}
      method="get"
      role="search"
      aria-label={search.label}
      className="mb-8 flex min-w-0 flex-col gap-3"
    >
      {selectGroups.length > 0 ? <FilterAutoSubmit /> : null}
      {chipGroups.map((group) =>
        group.value ? (
          <input key={group.name} type="hidden" name={group.name} value={group.value} />
        ) : null,
      )}
      <div className="flex min-w-0 flex-col gap-3 md:flex-row md:items-center">
        <div className="relative min-w-0 w-full max-w-130">
          <label htmlFor={fieldId(search.name)} className="sr-only">
            {search.label}
          </label>
          <input
            id={fieldId(search.name)}
            type="search"
            name={search.name}
            defaultValue={search.value ?? ''}
            placeholder={search.label}
            minLength={search.minLength}
            maxLength={search.maxLength}
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 w-full rounded-full border-[1.5px] border-input bg-card pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-search-cancel-button]:hidden"
          />
          <SearchIcon aria-hidden="true" className={cn(aramaSimgesiClass, 'left-4')} />
          <button type="submit" className={aramaGonderClass}>
            {t('submit')}
          </button>
        </div>
        {selector}
      </div>
      {selectGroups.map((group) => (
        <div key={group.name} className="min-w-0">
          <label htmlFor={fieldId(group.name)} className="sr-only">
            {group.label}
          </label>
          <select
            id={fieldId(group.name)}
            name={group.name}
            defaultValue={group.value ?? ''}
            data-auto-submit=""
            className="min-h-11 max-w-full rounded-full border-[1.5px] border-input bg-card px-4 text-[15px] font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring"
          >
            <option value="">{group.all}</option>
            {group.options.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      ))}
      {chipGroups.map((group) => (
        <CipGrubu
          key={group.name}
          label={group.label}
          className={cn(
            // Odak halkasının payı (`py-1`) satır aralığını büyütmez (S1 `koro-cipler--serit`: -4 px).
            '-mx-(--kenar) -my-1 flex-nowrap overflow-x-auto px-(--kenar) py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
            'lg:mx-0 lg:my-0 lg:flex-wrap lg:overflow-visible lg:px-0 lg:py-0',
          )}
        >
          <CipBaglanti
            selected={!group.value}
            href={{ pathname: path, query: withParam(query, group.name, undefined) }}
            className="shrink-0"
          >
            {group.all}
          </CipBaglanti>
          {group.options.map((option) => (
            <CipBaglanti
              key={option.value}
              selected={group.value === option.value}
              href={{ pathname: path, query: withParam(query, group.name, option.value) }}
              className="shrink-0"
            >
              {option.label}
            </CipBaglanti>
          ))}
        </CipGrubu>
      ))}
    </form>
  );
}
