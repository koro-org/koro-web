import { CheckIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Link } from '@/i18n/navigation';
import { cn } from '@/lib/utils';

import { chipClassName } from './cip';
import { addDays, DATE_PARAM, datePresetRange, type DatePreset } from './dates';

/** Yerinde süzen çiplerin değerleri; `bu-hafta` "Tümü" (gün listesinin tamamı). */
const PRESETS = [
  'bu-hafta',
  'bugun',
  'yarin',
  'hafta-sonu',
] as const satisfies readonly DatePreset[];
const LABEL_KEYS = {
  'bu-hafta': 'all',
  bugun: 'today',
  yarin: 'tomorrow',
  'hafta-sonu': 'weekend',
} as const;

/** Süzülen çiplerin günleri (CSS süzgeci yalnız bunları tanır; `globals.css` `.koro-hafta-suzgec`). */
export const SUZULEN_GUNLER = ['bugun', 'yarin', 'hafta-sonu'] as const;
export type SuzulenGun = (typeof SUZULEN_GUNLER)[number];

/** Bir günün (YYYY-MM-DD) hangi çiplere düştüğü: `data-gun` değeri. Bugün Cumartesi ise "bugun hafta-sonu". */
export function gunEtiketleri(day: string, today: string, timeZone: string): SuzulenGun[] {
  // Gün öğlen UTC'de: Türkiye saatinde de aynı gün (çip aralığı istek anının gününden hesaplanır).
  const now = new Date(`${today}T12:00:00Z`).getTime();
  return SUZULEN_GUNLER.filter((preset) => {
    const { from, to } = datePresetRange(preset, now, timeZone);
    return day >= from && day <= to;
  });
}

/** Hiç günü olmayan çipler: o çip seçilince boş durum görünür (`data-bos`). */
export function bosCipler(days: readonly string[], today: string, timeZone: string): SuzulenGun[] {
  const hit = new Set(days.flatMap((day) => gunEtiketleri(day, today, timeZone)));
  return SUZULEN_GUNLER.filter((preset) => !hit.has(preset));
}

/** Yarın (YYYY-MM-DD): gün başlığı "Yarın". */
export const yarin = (today: string) => addDays(today, 1);

/** Yerinde seçilen çipin bağlantısını gösterir. Tümü, kampüste okulun tamamı, ana sayfada bu haftadır. */
export function HaftaBaglantilari({
  href,
  label,
  className,
}: {
  href: { pathname: string; query: Record<string, string> };
  label: string;
  className: string;
}) {
  return PRESETS.map((preset) => (
    <Link
      key={preset}
      data-tarih={preset}
      href={
        preset === 'bu-hafta' ? href : { ...href, query: { ...href.query, [DATE_PARAM]: preset } }
      }
      className={className}
    >
      {label}
    </Link>
  ));
}

/**
 * Yerinde süzen tarih çipleri (koro-design S1 `koro-tarih-cipleri`; ana sayfa "Bu hafta", kampüs sayfası): Tümü ·
 * Bugün · Yarın · Hafta sonu. Çip radyo düğmesidir (`fieldset` + görünmez `legend` "Tarih"); seçili çip `mor` dolgu ve
 * onay simgesi (renk tek başına durumu taşımaz). Süzme `globals.css` `.koro-hafta-suzgec` kuralıyla, JS'siz ve adres
 * değişmeden; kabı (`section`) bu sınıfı taşır. Dar ekranda yatay kayar, kenardan kenara.
 */
export function HaftaCipleri({ className }: { className?: string }) {
  const t = useTranslations('public.filters.dates');
  return (
    <fieldset
      className={cn(
        'm-0 -mx-(--kenar) flex min-w-0 flex-nowrap gap-2.5 overflow-x-auto border-0 px-(--kenar) py-1 [scrollbar-width:none] md:mx-0 md:px-1',
        className,
      )}
    >
      <legend className="sr-only">{t('label')}</legend>
      {PRESETS.map((preset) => (
        <label
          key={preset}
          className={cn(
            chipClassName,
            'relative shrink-0 cursor-pointer hover:border-primary',
            'has-checked:border-koro-mor has-checked:bg-koro-mor has-checked:text-koro-mor-ustu',
            'has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring',
          )}
        >
          <input
            type="radio"
            name="tarih"
            value={preset}
            id={`tarih-${preset}`}
            defaultChecked={preset === 'bu-hafta'}
            className="absolute inset-0 m-0 size-full cursor-pointer appearance-none rounded-full opacity-0"
          />
          <CheckIcon
            aria-hidden="true"
            className="hidden size-4 shrink-0 [label:has(:checked)_&]:block"
          />
          {t(LABEL_KEYS[preset])}
        </label>
      ))}
    </fieldset>
  );
}
