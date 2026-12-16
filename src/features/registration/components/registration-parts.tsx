import type { ReactNode } from 'react';

import { TakvimYapragi } from '@/components/koro/takvim-yapragi';
import { cn } from '@/lib/utils';

/**
 * Kayıt penceresinin özetini, kayıt kartının durum rozetini ve kayıt sonucunun küçük biletini çizen ortak parçalar
 * (koro-design S1 `koro-kayit-ozet`, `koro-durum`, `koro-bilet--mini`; WEB-109). Sunucu ve istemcide çalışır.
 */

/** Pencerede gösterilen etkinlik özeti: ad, başlangıç ve "Pzt 7 Ara · 18:30–20:30 · Kulüp odası". */
export type RegistrationSummary = {
  title: string;
  startsAt: string;
  timeZone: string;
  /** Tarih ve yer satırı (sunucuda `formatEventWhen` + yer). */
  when: string;
  /** Mini biletin satırı: "Pzt 7 Ara · 18:30 · Kulüp odası". */
  short: string;
};

/** Takvim dosyası (`data:` bağlantısı) ve adı; yayımlanmış etkinlikte. */
export type RegistrationCalendar = { href: string; fileName: string };

export function KayitOzeti({ summary }: { summary: RegistrationSummary }) {
  return (
    <div className="flex items-center gap-4 rounded-[20px] bg-secondary p-4 text-secondary-foreground">
      <TakvimYapragi date={summary.startsAt} timeZone={summary.timeZone} size="sm" />
      <div className="min-w-0">
        <p className="m-0 text-[17px] leading-[22px] font-bold">{summary.title}</p>
        <p className="m-0 text-sm leading-5 text-muted-foreground">{summary.when}</p>
      </div>
    </div>
  );
}

export type DurumTonu = 'kayitli' | 'bekleme' | 'dolu' | 'iptal';

const DURUM: Record<DurumTonu, string> = {
  kayitli: 'bg-koro-limon text-koro-limon-ustu',
  bekleme: 'bg-secondary text-secondary-foreground',
  dolu: 'border-[1.5px] border-input px-[13px] py-1.5 text-muted-foreground',
  iptal: 'border-[1.5px] border-destructive bg-card px-[12.5px] py-[5.5px] text-destructive',
};

/** Kayıt kartının durum rozeti (S1 `koro-durum`): durum sözcüktür, renk tek başına anlam taşımaz. */
export function DurumRozeti({ tone, children }: { tone: DurumTonu; children: ReactNode }) {
  return (
    <p data-slot="cta-status" className="m-0 flex">
      <span
        className={cn(
          'inline-flex items-center gap-1.5 rounded-full px-3.5 py-[7px] text-sm leading-[18px] font-semibold whitespace-nowrap',
          DURUM[tone],
        )}
      >
        {children}
      </span>
    </p>
  );
}

/**
 * Kayıt sonucunun küçük bileti (S1 `koro-bilet--mini`): beyaz gövdede ad ve kısa zaman satırı, sağda koçan ("Giriş"
 * ya da bekleme listesinde kesik çizgili "Sıra 3"), sırtın üstünde limon nokta. Süstür: metin yanındaki başlıkta da
 * okunur, bilet `aria-hidden` değildir ama başlık taşımaz.
 */
export function MiniBilet({
  summary,
  stub,
  waiting = false,
}: {
  summary: RegistrationSummary;
  stub: string;
  waiting?: boolean;
}) {
  return (
    <div className="relative flex min-h-28 w-full">
      <div
        className={cn(
          'flex min-w-0 flex-1 flex-col justify-center gap-1 rounded-[20px_8px_8px_20px] px-5 py-[18px]',
          waiting ? 'bg-secondary text-foreground' : 'bg-koro-beyaz text-koro-gece',
        )}
      >
        <span className="text-[17px] leading-[22px] font-bold">{summary.title}</span>
        <span className="text-sm leading-5">{summary.short}</span>
      </div>
      <div
        className={cn(
          'ml-1 flex w-19 shrink-0 items-center justify-center rounded-[8px_20px_20px_8px] text-[15px] font-bold sm:w-24',
          waiting
            ? 'border-2 border-dashed border-primary bg-card text-foreground'
            : 'bg-koro-mandalina text-koro-mandalina-ustu',
        )}
      >
        {stub}
      </div>
      <span
        aria-hidden="true"
        className={cn(
          'absolute -top-[18px] right-[calc(76px+2px-18px)] size-9 rounded-full sm:right-[calc(96px+2px-18px)]',
          waiting ? 'border-[3px] border-dashed border-foreground bg-secondary' : 'bg-koro-limon',
        )}
      />
    </div>
  );
}
