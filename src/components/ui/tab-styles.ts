// Sınıf sabitleri `'use client'` dosyasında durmaz: sunucu bileşeni (`LinkTabs`) içe aktarınca dizge değil istemci
// başvurusu alır. `Tabs` ve `LinkTabs` buradan okur.

/**
 * Sekme görünümü (koro-design `KulupBasligi` sekmeleri, 07 Ç-13): seçili sekme `primary` (vurgu metin) renkte, kalın,
 * altında 10 px limon nokta; çizgi altı ya da dolgu yok. Sayaç adın yanında ("Bekleyen 12"). `LinkTabs` de kullanır.
 */
export const tabTriggerClassName =
  'relative inline-flex min-h-11 shrink-0 items-center gap-1.5 px-3 pb-4 pt-2 text-sm font-semibold whitespace-nowrap text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-3 focus-visible:-outline-offset-3 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-60 aria-selected:font-bold aria-selected:text-primary aria-[current=page]:font-bold aria-[current=page]:text-primary after:absolute after:bottom-1 after:left-1/2 after:size-2.5 after:-translate-x-1/2 after:rounded-full after:bg-koro-limon after:opacity-0 aria-selected:after:opacity-100 aria-[current=page]:after:opacity-100 panel:min-h-9 [&_svg]:size-4 [&_svg]:shrink-0';

/** Sekme dizisinin kabı: dar ekranda yatay kayar, altında çizgi kıl. */
export const tabListClassName = 'flex max-w-full gap-1 overflow-x-auto border-b';

/**
 * Site sayfalarının sekme şeridi (koro-design S1 `koro-sekmeler--panel` + `koro-sekme`; Biletler, Kulüplerim,
 * Mesajlar): 16 px, yatay dolgu yok (ilk sekme başlıkla hizalı), 60 px; çizgi yalnız şeridin üstünde, altta listenin
 * ilk satırının çizgisi var. Aralık
 * sayfaya göre (`gap-*`) çağıranda. Yalnız `tabListClassName`/`tabTriggerClassName`'in üstüne eklenir.
 */
export const siteTabListClassName = 'border-t-[1.5px] border-b-0';
export const siteTabTriggerClassName =
  'min-w-11 justify-center px-0 pt-3.5 pb-5.5 text-base after:bottom-[7px]';

/**
 * Bölüm sekmeleri (koro-design v1.2 panel `p2-ust-sekmeler`; şirket panelinde bölüm başlığının altındaki şerit,
 * WEB-166): tek satır, yatay kayar, 24 px aralık, altta kıl çizgi; sekme 40 px (1024 px altında 44), yatay dolgu 2 px,
 * 500 ağırlık ikincil renk; seçili sekme ana metin renginde 600 ağırlık ve altında 2 px vurgu çizgisi. Limon nokta
 * yok. Ayrıntı sayfasında seçili sekme `aria-current="true"` ile aynı görünür (WEB-196). `tabListClassName`/`tabTriggerClassName`'in üstüne eklenir.
 */
export const sectionTabListClassName = 'gap-6';
export const sectionTabTriggerClassName =
  '-mb-px min-h-11 border-b-2 border-transparent px-0.5 py-0 font-medium after:hidden aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-foreground aria-[current=true]:border-primary aria-[current=true]:font-semibold aria-[current=true]:text-foreground panel:min-h-11 lg:panel:min-h-10';

/**
 * Görünüm anahtarı (koro-design panel `p2-gorunum`: Kartlar | Tablo, Haklar | Kullanım): tonlu hap içinde 32 px
 * seçenekler (toplam 36; 1024 px altında 44), seçili olan kart renginde. `Tabs` üstünde de bağlantı listesinde de aynı;
 * sekme stilinin dolgusunu ve limon noktasını kaldırır.
 */
export const gorunumListClassName =
  'm-0 inline-flex list-none gap-0.5 rounded-full border-0 bg-muted p-0.5';
export const gorunumTriggerClassName =
  'inline-flex min-h-11 items-center gap-1.5 rounded-full border-0 px-4 py-0 text-sm font-semibold text-foreground no-underline after:hidden focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring aria-selected:bg-card aria-selected:font-semibold aria-selected:text-primary aria-selected:ring-1 aria-selected:ring-border aria-selected:ring-inset aria-[current=page]:bg-card aria-[current=page]:font-semibold aria-[current=page]:text-primary aria-[current=page]:ring-1 aria-[current=page]:ring-border aria-[current=page]:ring-inset panel:min-h-11 lg:panel:min-h-8 [&_svg]:size-4';
