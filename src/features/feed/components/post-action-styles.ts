// Sınıf sabiti `'use client'` dosyasında durmaz: sunucu bileşeni (`PostViewerActions`) içe aktarınca dizge değil istemci
// başvurusu alır. `PostActionsBar` ve anonim okurun giriş bağlantıları buradan okur.

/** Gönderi eylem satırının simge düğmesi (koro-design `koro-akis-gonderi__eylemler`): 44 px, kalp/yer imi/`⋯`. */
export const postActionIconClassName =
  'inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-full px-2.5 text-[15px] font-bold text-foreground hover:bg-secondary focus-visible:outline-3 focus-visible:outline-ring aria-disabled:opacity-60 [&_svg]:size-5';
