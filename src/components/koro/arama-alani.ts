/**
 * Arama alanının ortak sınıfları (koro-design `koro-girdi--arama`; koro-design#3 A5, WEB-125). Büyüteç yalnız süstür
 * (`aria-hidden`, tıklamayı girdiye bırakır). JS'siz GET süzgecinin gönderimi Enter'dır; formun varsayılan gönder
 * düğmesi yine vardır (iki ve daha çok alanlı formda örtük gönderim onu ister, ekran okuyucu onu "Ara" diye bulur) ama
 * görünmez: yalnız klavyeyle odaklanınca girdinin sağ ucunda belirir (odak görünür kalır, WCAG 2.4.7).
 */

/** Girdinin solundaki süs büyüteç; yatay konum (`left-*`) çağıranın. */
export const aramaSimgesiClass =
  'pointer-events-none absolute top-1/2 size-5 -translate-y-1/2 text-foreground';

/** Görünmez gönder düğmesi; sarmalayıcı `relative` olmalı. */
export const aramaGonderClass =
  'pointer-events-none absolute top-1/2 right-1.5 inline-flex min-h-9 -translate-y-1/2 items-center rounded-full bg-secondary px-4 text-sm font-semibold text-foreground opacity-0 focus-visible:pointer-events-auto focus-visible:opacity-100 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-ring';
