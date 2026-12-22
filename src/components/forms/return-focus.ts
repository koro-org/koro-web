import { focusMain, isDisplayed, visibleMain } from '@/components/shell/skip-link';

/**
 * Tetikleyicisiz, programdan açılan pencerenin (`StepUpProvider`: istek 403 alınca açılır) odağı geri vermesi (WEB-217).
 * Radix modal içeriği kapanınca odağı yalnız `DialogTrigger`'a verir; tetikleyici yoksa hiçbir yere vermez ve odak
 * `body`'ye düşer. Yer pencere açılmadan alınır: düğme sonradan DOM'dan gidebilir, bölümü o zaman bulunamaz.
 */
export type FocusPlace = {
  opener: HTMLElement | null;
  /** Açanı saran bölümler, içten dışa. */
  regions: readonly HTMLElement[];
  path: string;
};

const REGION =
  'section, article, main, dialog, [role="region"], [role="dialog"], [role="alertdialog"]';

/** Odaktaki öğe; odak hiçbir yerde değilse `null`. */
export function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

export function focusPlace(opener: HTMLElement | null): FocusPlace {
  const regions: HTMLElement[] = [];
  let region = opener?.closest<HTMLElement>(REGION);
  while (region) {
    regions.push(region);
    region = region.parentElement?.closest<HTMLElement>(REGION);
  }
  return { opener, regions, path: location.pathname };
}

/**
 * Odağı açan öğeye verir; öğe devre dışı, gizli ya da DOM'dan gitmişse en yakın görünen bölümüne, o da yoksa `main`'e.
 * Odak bu arada başka bir öğeye geçtiyse (ör. formun hata özeti) yerinde bırakılır.
 */
export function returnFocus(place: FocusPlace): void {
  if (focusedElement()) return;
  place.opener?.focus();
  if (place.opener && document.activeElement === place.opener) {
    keepUntilMoved(place.opener, place);
  } else {
    focusRegion(place);
  }
}

function focusRegion({ regions }: FocusPlace) {
  const target = regions.find((region) => region.isConnected && isDisplayed(region));
  const region = target ?? visibleMain();
  // Sayfa kaymaz: bölüm ekrandan uzun olabilir.
  if (region) focusMain(region, { preventScroll: true });
}

/**
 * Yinelenen istek bitince açan düğme kalkabilir (sayfa yeniden okunur, onay sorusu kapanır): odak hâlâ ondaysa bölümüne
 * geçer. Okur odağı kendi taşıdıysa ya da sayfa değiştiyse karışılmaz.
 */
function keepUntilMoved(opener: HTMLElement, place: FocusPlace) {
  const observer = new MutationObserver(() => {
    if (document.activeElement === opener) return;
    observer.disconnect();
    if (opener.isConnected || focusedElement() || location.pathname !== place.path) return;
    focusRegion(place);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
