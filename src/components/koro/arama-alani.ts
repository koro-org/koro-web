/**
 * Arama alanının ortak sınıfları (koro-design `koro-girdi--arama`; koro-design#3 A5, WEB-125). Büyüteç yalnız süstür
 * (`aria-hidden`, tıklamayı girdiye bırakır). JS'siz GET süzgecinin gönderimi Enter'dır; formun varsayılan gönder
 * düğmesi yine vardır (iki ve daha çok alanlı formda örtük gönderim onu ister, ekran okuyucu onu "Ara" diye bulur).
 * Alan boşken görünmez; klavyeyle odaklanınca ya da alana metin yazılınca girdinin sağ ucunda belirir (WEB-181,
 * `mobil-ara`: telefonda klavye kapanınca Enter'a ulaşılamıyor; odak görünür kalır, WCAG 2.4.7).
 */

/** Girdinin solundaki süs büyüteç; yatay konum (`left-*`) çağıranın. */
export const aramaSimgesiClass =
  'pointer-events-none absolute top-1/2 size-5 -translate-y-1/2 text-foreground';

/**
 * Arama girdisine eklenir: gönder düğmesinin görünürlüğünü taşır (`peer`; düğme girdiden sonra gelir) ve metin
 * yazılınca sağda düğmenin yerini açar.
 */
export const aramaGirdisiClass = 'peer [&:not(:placeholder-shown)]:pr-20';

/** Gönder düğmesi; sarmalayıcı `relative` olmalı, girdi `aramaGirdisiClass` taşımalı ve yer tutucusu olmalı. */
export const aramaGonderClass =
  'pointer-events-none absolute top-1/2 right-1.5 inline-flex min-h-9 -translate-y-1/2 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-foreground opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring peer-[:not(:placeholder-shown)]:pointer-events-auto peer-[:not(:placeholder-shown)]:opacity-100';

/** Sayfanın birincil arama girdisinin işareti: üst çubuktaki büyüteç bu alanı odaklar (`AramaBaglantisi`). */
export const ARAMA_HEDEFI_ATTR = 'data-arama-hedefi';

/** Birincil arama girdisine yayılır (`<input {...aramaHedefiProps}>`). */
export const aramaHedefiProps = { [ARAMA_HEDEFI_ATTR]: '' } as const;

/** Büyütecin başka sayfadan getirdiği adres parçası (`/etkinlikler#ara`): hedef sayfa açılınca arama alanı odaklanır. */
export const ARAMA_HASH = 'ara';
