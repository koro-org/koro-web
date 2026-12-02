import { ArrowUpRightIcon } from 'lucide-react';
import { useFormatter, useTranslations } from 'next-intl';

import { cn } from '@/lib/utils';

/**
 * Otomatik toplanan etkinliğin kaynağı (07 §6.2; Meta marka kuralları `docs/research/meta-marka-kurallari-…`).
 * - Kartta `KaynakRozeti`: düz metin "Instagram" (büyük I, çevre metinle aynı yazı tipi ve boyut) ya da alan adı.
 *   Simge yok, kartın en göze çarpan öğesi değil (`muted-foreground`, küçük).
 * - Detayda `KaynakSatiri`: "Kaynak: @kulup · Instagram · 28 Kas" ve "Instagram'da gör ↗" (web: "Sayfayı aç ↗").
 * "Otomatik toplandı", "içe aktarıldı", güven değeri gibi iç dil yazılmaz; ortaklık izlenimi veren ifade yok.
 */
export type EtkinlikKaynagi =
  | { kind: 'instagram'; handle?: string; url?: string; publishedAt?: string }
  | { kind: 'web'; host: string; url?: string; publishedAt?: string };

/** Yalnız mutlak http(s) adres bağlantı olur (`javascript:`, `data:` …) düşer. */
export function safeHttpUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

const INSTAGRAM_HOST = /(^|\.)instagram\.com$/i;
/** Kullanıcı adı: Instagram kuralı (harf, rakam, nokta, alt çizgi; en çok 30). Başka biçim gösterilmez. */
const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

/**
 * Go alanlarından kaynak (WEB-092 `source_host`/`source_url`; BE-230 `source_kind`/`source_handle`). Tür alanı yoksa
 * alan adına bakılır. Başında `@` olan kullanıcı adı kabul edilir, gösterimde tek `@` olur.
 */
export function toEtkinlikKaynagi(fields: {
  kind?: string;
  host?: string;
  handle?: string;
  url?: string;
  publishedAt?: string;
}): EtkinlikKaynagi | undefined {
  const url = safeHttpUrl(fields.url);
  const host = fields.host
    ?.trim()
    .toLowerCase()
    .replace(/^www\./, '');
  const isInstagram = fields.kind
    ? fields.kind === 'instagram'
    : !!host && INSTAGRAM_HOST.test(host);
  const optional = {
    ...(url ? { url } : {}),
    ...(fields.publishedAt ? { publishedAt: fields.publishedAt } : {}),
  };
  if (isInstagram) {
    const handle = fields.handle?.trim().replace(/^@/, '');
    return { kind: 'instagram', ...(handle && HANDLE.test(handle) ? { handle } : {}), ...optional };
  }
  return host ? { kind: 'web', host, ...optional } : undefined;
}

/** Kart rozeti: "Instagram" ya da alan adı, düz metin. Ekran okuyucu "Kaynak: …" duyar. */
export function KaynakRozeti({
  source,
  className,
}: {
  source: EtkinlikKaynagi;
  className?: string;
}) {
  const t = useTranslations('koro.source');
  return (
    <span data-slot="kaynak-rozeti" className={cn('text-sm text-muted-foreground', className)}>
      <span className="sr-only">{t('label')}: </span>
      {source.kind === 'instagram' ? t('instagram') : source.host}
    </span>
  );
}

/**
 * Detaydaki kaynak satırı (kayıt kartının altında). Bağlantı gönderiye ya da sayfaya, yeni sekmede, `nofollow`
 * (sıralama sinyali vermez) ve `noopener`. Adres yoksa yalnız metin.
 */
export function KaynakSatiri({
  source,
  timeZone,
  link = true,
  className,
}: {
  source: EtkinlikKaynagi;
  /** Paylaşım tarihinin gösterileceği saat dilimi. */
  timeZone: string;
  /** Birincil düğme zaten aynı adrese gidiyorsa `false`: aynı eylem için iki bağlantı olmaz (07 §1 ilke 3; WEB-099). */
  link?: boolean;
  className?: string;
}) {
  const t = useTranslations('koro.source');
  const format = useFormatter();
  const parts =
    source.kind === 'instagram'
      ? [source.handle ? `@${source.handle}` : null, t('instagram')]
      : [source.host];
  if (source.publishedAt) {
    parts.push(
      format.dateTime(new Date(source.publishedAt), { day: 'numeric', month: 'short', timeZone }),
    );
  }
  return (
    <p
      data-slot="kaynak-satiri"
      className={cn(
        'flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-muted-foreground',
        className,
      )}
    >
      <span>
        {t('label')}: {parts.filter(Boolean).join(' · ')}
      </span>
      {link && source.url ? (
        <a
          href={source.url}
          target="_blank"
          rel="nofollow noopener noreferrer"
          className="inline-flex items-center gap-0.5 font-semibold text-primary underline-offset-2 hover:underline"
        >
          {source.kind === 'instagram' ? t('viewOnInstagram') : t('openPage')}
          <ArrowUpRightIcon aria-hidden="true" className="size-4" />
          <span className="sr-only"> {t('newTab')}</span>
        </a>
      ) : null}
    </p>
  );
}
