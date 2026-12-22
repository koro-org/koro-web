import { ChevronDownIcon, SearchIcon } from 'lucide-react';
import { getTranslations } from 'next-intl/server';
import type { ReactNode } from 'react';

import {
  aramaGirdisiClass,
  aramaGonderClass,
  aramaHedefiProps,
  aramaSimgesiClass,
} from '@/components/koro/arama-alani';
import { AramaHedefi } from '@/components/koro/arama-odagi';
import { AramaTaslagi } from '@/components/koro/arama-taslagi';
import { CipBaglanti, CipGrubu } from '@/components/koro/cip';
import { FilterAutoSubmit } from '@/components/koro/filter-auto-submit';
import { compactQuery, withParam } from '@/components/koro/filter-query';
import { cn } from '@/lib/utils';

export type ListeSecenegi = { value: string; label: string };

/** Tek seçimli grup: "Tüm …" + seçenekler. Çip kipinde seçenek çoksa (`CHIP_LIMIT`) yerine seçici çizilir. */
export type ListeCipGrubu = {
  /** Adres parametresi (Türkçe). */
  name: string;
  /** Grubun erişilebilir adı ("Üniversite", "Şehir"). */
  label: string;
  /** Süzgeçsiz seçeneğin metni ("Tüm üniversiteler"). */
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

const listeAramaGirdisiClass =
  'h-12 w-full rounded-full border-[1.5px] border-input bg-card pr-4 pl-12 text-base text-foreground placeholder:text-muted-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring [&::-webkit-search-cancel-button]:hidden';

const formSinifi = {
  satir: cn(
    'mb-6 grid min-w-0 grid-cols-2 items-center gap-2',
    'sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:gap-x-3',
    'lg:grid-cols-[minmax(0,1.5fr)_minmax(180px,1fr)_minmax(180px,1fr)_auto] lg:gap-3',
  ),
  cip: 'mb-8 flex min-w-0 flex-col gap-3',
} as const;
const satirAramaSinifi = 'col-span-2 sm:col-span-3 lg:col-span-1';
const satirSonucSinifi =
  'col-span-2 m-0 justify-self-end text-sm leading-5 font-semibold whitespace-nowrap text-muted-foreground tabular-nums sm:col-span-1 lg:pl-2';
const cipAramaSatiriSinifi = 'flex min-w-0 flex-col gap-3 md:flex-row md:items-center';

function AramaAlani({
  search,
  submit,
  className,
}: {
  search: ListeAramasi;
  submit: string;
  className?: string;
}) {
  return (
    <div className={cn('relative min-w-0 w-full', className)}>
      <label htmlFor={fieldId(search.name)} className="sr-only">
        {search.label}
      </label>
      <AramaHedefi />
      <input
        id={fieldId(search.name)}
        {...aramaHedefiProps}
        type="search"
        name={search.name}
        defaultValue={search.value ?? ''}
        placeholder={search.label}
        minLength={search.minLength}
        maxLength={search.maxLength}
        autoComplete="off"
        enterKeyHint="search"
        className={cn(listeAramaGirdisiClass, aramaGirdisiClass)}
      />
      <SearchIcon aria-hidden="true" className={cn(aramaSimgesiClass, 'left-4')} />
      <button type="submit" className={aramaGonderClass}>
        {submit}
      </button>
    </div>
  );
}

/**
 * Herkese açık dizin listelerinin süzgeci (koro-design S1 `koro-liste-filtre`, WEB-112). JS'siz GET süzgeci (mimari
 * test izin listesi): büyüteç süs, Enter gönderir (`arama-alani.ts`, A5); gönderim sayfa sayısını/imleci düşürür.
 * Kişisel alan yok. İki düzen:
 *
 * - `cip` (Şirketler): en çok 520 px arama kutusu, altında tek seçimli çip şeritleri (dar ekranda yatay kayar, 1024
 *   px'te sarılır); çipler bağlantıdır (seçili `aria-current` + onay simgesi), değerleri formda gizli alanla taşınır.
 * - `satir` (Kulüpler, Üniversiteler; WEB-172, koro-design v1.2 F1 `koro-filtre-satiri`): tek satır: arama + yerel
 *   `<select>`'ler + sağda sonuç sayısı (`aria-live="polite"`). 360 px'te arama tam genişlik, seçiciler altında yan
 *   yana, sayı alt sağda; 640 px'te seçiciler ve sayı aynı satırda; 1024 px'te hepsi tek satır. JS açıkken seçim hemen
 *   uygulanır (`FilterAutoSubmit`; boş seçim ve boş arama adrese yazılmaz). Sayı yalnız bilinen toplamdır (`sonuc`;
 *   çağıran listenin tamamını okuduysa verir): liste yanıtında toplam yok, uydurulmaz; bilinmiyorsa canlı bölge boş
 *   kalır.
 */
export async function ListeFiltresi({
  path,
  search,
  groups,
  selector,
  duzen = 'cip',
  sonuc,
}: {
  /** Süzgeçsiz liste yolu. */
  path: string;
  search: ListeAramasi;
  groups: readonly ListeCipGrubu[];
  /** Aramadan sonra çizilen kendi alanı olan süzgeç (şirketlerde aramalı sektör seçici; kendi değerini taşır). */
  selector?: ReactNode;
  duzen?: 'cip' | 'satir';
  /** Satır düzeninde sonuç sayısının metni ("3 kulüp"); toplam bilinmiyorsa verilmez. */
  sonuc?: string;
}) {
  const t = await getTranslations('public.filters');
  const query = compactQuery({
    [search.name]: search.value,
    ...Object.fromEntries(groups.map((group) => [group.name, group.value])),
  });
  const anahtar = JSON.stringify(query);
  const satir = duzen === 'satir';
  const chipGroups = groups.filter((group) => group.options.length <= CHIP_LIMIT);
  const selectGroups = groups.filter((group) => group.options.length > CHIP_LIMIT);
  // Çip kipinde çip ya da temizleme yumuşak gezinmedir: anahtar süzgeç değişince formu yeniden kurar, yazılmış değer
  // kalmaz. Satır kipinde form kalıcıdır (canlı bölge gezinmede yerinde kalsın ve sayı değişimini okusun); yalnız
  // alanlar aynı anahtarla yeniden kurulur.
  return (
    <form
      key={satir ? undefined : anahtar}
      method="get"
      role="search"
      aria-label={search.label}
      className={formSinifi[duzen]}
    >
      {satir ? (
        <>
          <FilterAutoSubmit dropEmpty />
          <AramaAlani
            key={anahtar}
            search={search}
            submit={t('submit')}
            className={satirAramaSinifi}
          />
          {groups.map((group) => (
            <div key={group.name} className="relative min-w-0">
              <label htmlFor={fieldId(group.name)} className="sr-only">
                {group.label}
              </label>
              <select
                key={anahtar}
                id={fieldId(group.name)}
                name={group.name}
                defaultValue={group.value ?? ''}
                data-auto-submit=""
                className="h-12 w-full cursor-pointer appearance-none truncate rounded-full border-[1.5px] border-input bg-card pr-8 pl-3 text-[13px] font-semibold text-foreground focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring sm:pr-10 sm:pl-4 sm:text-[15px] lg:pl-4.5"
              >
                <option value="">{group.all}</option>
                {group.options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDownIcon
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-2.5 size-4.5 -translate-y-1/2 text-foreground sm:right-3.5"
              />
            </div>
          ))}
          <p aria-live="polite" className={satirSonucSinifi}>
            {sonuc}
          </p>
        </>
      ) : (
        <>
          {selectGroups.length > 0 ? <FilterAutoSubmit /> : null}
          {chipGroups.length > 0 ? (
            <AramaTaslagi name={search.name} inputId={fieldId(search.name)} />
          ) : null}
          {chipGroups.map((group) =>
            group.value ? (
              <input key={group.name} type="hidden" name={group.name} value={group.value} />
            ) : null,
          )}
          <div className={cipAramaSatiriSinifi}>
            <AramaAlani search={search} submit={t('submit')} className="max-w-130" />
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
        </>
      )}
    </form>
  );
}

const iskeletAlaniSinifi = 'block w-full rounded-full border-[1.5px] border-input bg-card';

/**
 * Süzgecin yükleniyor hâli (WEB-211): aynı ızgarada boş alanlar, aynı yükseklik; liste gelince kartlar yerinden
 * oynamaz. Süstür (`aria-hidden`): seçenekler (üniversiteler, şehirler) Go'dan gelir, o ana dek alan etkin değildir.
 * `cip`: arama + sektör seçici, altında şehir süzgeci.
 */
export function ListeFiltresiIskeleti({ duzen }: { duzen: 'cip' | 'satir' }) {
  return (
    <div aria-hidden="true" data-slot="liste-filtresi-iskeleti" className={formSinifi[duzen]}>
      {duzen === 'satir' ? (
        <>
          <span className={cn(iskeletAlaniSinifi, 'h-12', satirAramaSinifi)} />
          <span className={cn(iskeletAlaniSinifi, 'h-12')} />
          <span className={cn(iskeletAlaniSinifi, 'h-12')} />
          {/* Sonuç sayısı satırı: ilk sayfa listenin tamamı değilse sayı yazılmaz, satır boştur. */}
          <span className={satirSonucSinifi} />
        </>
      ) : (
        <>
          <div className={cipAramaSatiriSinifi}>
            <span className={cn(iskeletAlaniSinifi, 'h-12 max-w-130')} />
            <span className={cn(iskeletAlaniSinifi, 'h-11 sm:max-w-80 md:shrink-0')} />
          </div>
          <span className={cn(iskeletAlaniSinifi, 'h-11 max-w-60')} />
        </>
      )}
    </div>
  );
}
