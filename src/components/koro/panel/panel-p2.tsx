import {
  CalendarIcon,
  CheckIcon,
  CircleAlertIcon,
  ClockIcon,
  InfoIcon,
  type LucideIcon,
  MinusIcon,
  SlidersHorizontalIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';

import { PanelSectionHeading } from '@/components/shell/panel-section';
import { UcSes } from '@/components/ui/uc-ses';
import { cn } from '@/lib/utils';

/**
 * Şirket paneli P2 "İçgörü hikâyesi" yapı taşları (koro-design `prototipler/panel/panel.css` `p1-*`/`p2-*`,
 * `ortak/proto.css` `koro-durum-cipi`; WEB-113). Sayfaya özgü prototip sınıfları burada bileşen içi stil olur; değer
 * yalnız token (Tailwind tema adları). Veri yok: sayılar ve metinler çağırandan. Gölge yok, çizgili beyaz kart, 16 köşe.
 */

/**
 * Sayfa gövdesi (`p2-sayfa`): kart akışı 960 px; tablolu sayfada (`genis`) tam genişlik. Bölümler arası boşluk yalnız
 * `gap`'ten: çocukların kendi dikey boşluğu (taban stilin `main form` altı, `DataTable`, sayfalama çubuğu) sıfırlanır,
 * yoksa üst üste biniyordu (WEB-142).
 */
export function PanelSayfa({
  genis = false,
  className,
  children,
}: {
  genis?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex flex-col gap-6 *:my-0', !genis && 'max-w-240', className)}>
      {children}
    </div>
  );
}

/**
 * Başlık satırı (`p1-baslik-satiri`): h1 solda, araçlar sağda; dar ekranda alta kırılır. Şirket panelinin sekme
 * sayfalarında (WEB-166, koro-design v1.2) h1 bölümün adıdır ve öğenin sekme şeridi başlığın altına gelir
 * (`PanelSectionHeading`); `children` o zaman yalnız öteki sayfalarda görünür. `children` verilmezse (yükleniyor hâli)
 * yalnız bölüm kipinde çizilir. `focus`: ilk görünüşte başlığa odak (rota hata hâli).
 */
export function PanelBaslik(props: {
  children?: ReactNode;
  sag?: ReactNode;
  id?: string;
  focus?: boolean;
}) {
  return <PanelSectionHeading {...props} />;
}

/** Kart akışı (`p2-akis`): kartlar alt alta, 16 px aralık. */
export function KartAkisi({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-4', className)}>{children}</div>;
}

const kartKabi = 'rounded-2xl bg-card ring-1 ring-border ring-inset';

/** Tek sütunlu kart (`p2-kart--yalin`): boş durum, hata, yapılacaklar, bilgi. */
export function YalinKart({
  children,
  className,
  ...props
}: {
  children: ReactNode;
  className?: string;
  'aria-labelledby'?: string;
  'aria-busy'?: boolean;
}) {
  return (
    <section
      // `m-0`: taban stilin `main section` alt boşluğu kart akışının 16 px aralığına eklenmesin.
      className={cn(
        kartKabi,
        'm-0 flex flex-col gap-2 p-5 lg:px-8 lg:py-6 [&>button]:self-start',
        className,
      )}
      {...props}
    >
      {children}
    </section>
  );
}

/** Kartın üst etiketi (`p2-kart__etiket`): 13/18, ikincil. */
export function KartEtiketi({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} className="m-0 panel-govde-kucuk font-semibold text-muted-foreground">
      {children}
    </p>
  );
}

/** İçgörü cümlesi (`p2-cumle`): 20/28, 700; içindeki sayılar `Vurgu` ile mor. */
export const cumleSinifi = 'm-0 text-xl leading-7 font-bold tracking-[-0.015em] text-balance';

/** Cümle içindeki sayı (`p2-cumle .proto-sayi`): vurgu rengi, sabit genişlikli rakam; niteleyici metin renginde. */
export function Vurgu({ children }: { children: ReactNode }) {
  return (
    <span className="text-primary tabular-nums [&_[data-niteleyici]]:text-foreground">
      {children}
    </span>
  );
}

/** Kart kapsamı rozeti (`p2-kapsam`): demografik filtre bu karta uygulanır mı (04 §4.20). */
export function KapsamRozeti({ children }: { children: ReactNode }) {
  return (
    <span className="-mt-1 inline-flex items-center gap-1.5 text-xs leading-4 text-muted-foreground">
      <SlidersHorizontalIcon aria-hidden="true" className="size-4" />
      {children}
    </span>
  );
}

/**
 * İçgörü kartı (`p2-kart`): solda etiket + tek cümle (h2) + kapsam + tek eylem, sağda tek grafik; < 1024 px tek
 * sütun. Grafiğin kendi başlığı gizlidir (cümle anlatır).
 */
export function IcgoruKarti({
  id,
  etiket,
  cumle,
  kapsam,
  eylem,
  children,
}: {
  /** Başlık kimliği (sayfada benzersiz). */
  id: string;
  etiket: ReactNode;
  cumle: ReactNode;
  kapsam?: ReactNode;
  eylem?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <article
      aria-labelledby={id}
      className={cn(
        kartKabi,
        'grid grid-cols-1 gap-4 p-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-10 lg:gap-y-6 lg:px-8 lg:py-6',
      )}
    >
      <div className="flex flex-col items-start gap-3">
        <KartEtiketi>{etiket}</KartEtiketi>
        <h2 id={id} className={cumleSinifi}>
          {cumle}
        </h2>
        {kapsam}
        {eylem ? <div className="lg:mt-auto">{eylem}</div> : null}
      </div>
      <div className="flex min-w-0 flex-col justify-center gap-4">{children}</div>
    </article>
  );
}

/** Küçük ikincil metin (`p1-ikincil`): 13/18. */
export function Ikincil({
  children,
  className,
  id,
}: {
  children: ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <p id={id} className={cn('m-0 panel-govde-kucuk text-muted-foreground', className)}>
      {children}
    </p>
  );
}

/** Sayı kutuları (`p1-istat`): açık mavi kutuda ad + 22/28 sayı. */
export function IstatKutulari({
  ogeler,
  className,
}: {
  ogeler: readonly { anahtar: string; ad: ReactNode; deger: ReactNode }[];
  className?: string;
}) {
  return (
    <dl className={cn('m-0 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-3', className)}>
      {ogeler.map((o) => (
        <div key={o.anahtar} className="flex flex-col gap-0.5 rounded-2xl bg-muted px-4 py-3">
          <dt className="panel-govde-kucuk font-normal text-muted-foreground">{o.ad}</dt>
          <dd className="m-0 text-[22px] leading-7 font-bold tabular-nums">{o.deger}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Dönem çipi (`p1-donem`): takvim simgesi + "Son 30 gün · 3 Kas – 2 Ara". */
export function DonemCipi({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-2 rounded-full bg-muted px-4 text-sm font-medium">
      <CalendarIcon aria-hidden="true" className="size-4 text-muted-foreground" />
      {children}
    </span>
  );
}

export type DurumTonu = 'notr' | 'vurgu' | 'basari' | 'uyari' | 'hata';

const TON: Record<DurumTonu, string> = {
  notr: 'bg-muted text-foreground ring-input',
  vurgu: 'text-primary ring-primary',
  basari: 'text-success ring-success',
  uyari: 'bg-warning text-warning-foreground ring-warning-foreground/50',
  hata: 'text-destructive ring-destructive',
};

/**
 * Durum çipi (`koro-durum-cipi`; öneri): 24 px hap, 12/16 600. Renk tek başına anlam taşımaz: metin durumu söyler,
 * gerekirse `simge` (teslim çipleri: saat, bilgi, onay, uyarı, eksi).
 */
export function DurumCipi({
  ton = 'notr',
  simge,
  children,
  className,
}: {
  ton?: DurumTonu;
  simge?: 'saat' | 'bilgi' | 'onay' | 'uyari' | 'eksi' | 'hata';
  children: ReactNode;
  className?: string;
}) {
  const Simge = simge ? SIMGELER[simge] : undefined;
  return (
    <span
      className={cn(
        'inline-flex min-h-6 w-fit items-center gap-1 rounded-full px-2.5 py-0.5 text-xs leading-4 font-semibold whitespace-nowrap ring-1 ring-inset',
        TON[ton],
        className,
      )}
    >
      {Simge ? <Simge aria-hidden="true" className="size-3.5 shrink-0" /> : null}
      {children}
    </span>
  );
}

const SIMGELER: Record<'saat' | 'bilgi' | 'onay' | 'uyari' | 'eksi' | 'hata', LucideIcon> = {
  saat: ClockIcon,
  bilgi: InfoIcon,
  onay: CheckIcon,
  uyari: TriangleAlertIcon,
  eksi: MinusIcon,
  hata: CircleAlertIcon,
};

/** Sayfa başı bandı (`p4-bant`; en çok bir): simge + tek cümle, `role="note"`. */
export function PanelBant({
  children,
  ton = 'bilgi',
}: {
  children: ReactNode;
  ton?: 'bilgi' | 'uyari';
}) {
  const Simge = ton === 'uyari' ? TriangleAlertIcon : InfoIcon;
  return (
    <p
      role="note"
      className={cn(
        'm-0 flex items-start gap-2 rounded-2xl px-4 py-3 panel-govde',
        ton === 'uyari' ? 'bg-warning text-warning-foreground' : 'bg-muted text-foreground',
      )}
    >
      <Simge aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}

/** İskelet çizgisi (`koro-iskelet__cizgi`): genişlik `koro-oran-N` sınıfıyla. */
function Cizgi({ oran, baslik = false }: { oran: string; baslik?: boolean }) {
  return (
    <span
      className={cn(
        'block w-(--oran) bg-muted',
        baslik ? 'h-5 rounded-[10px]' : 'h-3.5 rounded-[7px]',
        oran,
      )}
    />
  );
}

/**
 * Yükleniyor: kart iskeletleri (`iskeletKartlari`; spinner yok). Yalnız ilk kartta canlı üç ses (`label`, ekran okuyucu
 * adı); öbürleri süs.
 */
export function KartIskeletleri({ adet = 3, label }: { adet?: number; label: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-4">
      {Array.from({ length: adet }, (_, i) => (
        <div
          key={i}
          aria-hidden={i === 0 ? undefined : true}
          className={cn(
            kartKabi,
            'grid grid-cols-1 gap-4 p-5 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-x-10 lg:px-8 lg:py-6',
          )}
        >
          <div className="flex flex-col gap-3">
            {i === 0 ? <UcSes animated label={label} className="w-14" /> : null}
            <Cizgi oran="koro-oran-30" />
            <Cizgi oran="koro-oran-90" baslik />
            <Cizgi oran="koro-oran-60" baslik />
          </div>
          <div className="flex flex-col justify-center gap-3">
            <Cizgi oran="koro-oran-100" />
            <Cizgi oran="koro-oran-80" />
            <Cizgi oran="koro-oran-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Yükleniyor: tablo iskeleti (`iskeletTablo`): canlı üç ses + satırlar. */
export function TabloIskeleti({ satir = 6, label }: { satir?: number; label: string }) {
  return (
    <div aria-busy="true" className={cn(kartKabi, 'flex flex-col gap-3 p-5')}>
      <div className="flex justify-center">
        <UcSes animated label={label} className="w-14" />
      </div>
      {Array.from({ length: satir }, (_, i) => (
        <div
          key={i}
          aria-hidden="true"
          className="grid grid-cols-[2fr_1fr_1fr] items-center gap-4 border-t py-2"
        >
          <Cizgi oran="koro-oran-100" />
          <Cizgi oran="koro-oran-60" />
          <Cizgi oran="koro-oran-40" />
        </div>
      ))}
    </div>
  );
}
