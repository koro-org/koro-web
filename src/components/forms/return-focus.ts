import { focusMain, isDisplayed, visibleMain } from '@/components/shell/skip-link';

/**
 * Tetikleyicisiz, programdan açılan pencerenin odağı geri vermesi (WEB-217, WEB-219). Radix modal içeriği kapanınca
 * odağı yalnız `DialogTrigger`'a verir; tetikleyici yoksa hiçbir yere vermez ve odak `body`'ye düşer. Ortak
 * pencereler (`ui/dialog`, `ui/alert-dialog`, `ui/sheet`, `koro-sheet`) bunu kendileri yapar (`ui/opener-focus.tsx`);
 * istek yanıtıyla açılanlar açanı istekten önce alır (`useMfaStepUp`, `useTermsGate`). Yer pencere açılmadan alınır:
 * düğme sonradan DOM'dan gidebilir, bölümü o zaman bulunamaz.
 */
export type FocusPlace = {
  opener: HTMLElement | null;
  /** Açanı saran bölümler ve liste öğeleri, içten dışa. */
  around: readonly { element: HTMLElement; region: boolean; peers: readonly HTMLElement[] }[];
  path: string;
};

const REGION =
  'section, article, main, dialog, [role="region"], [role="dialog"], [role="alertdialog"]';
const ITEM = 'li, tr, article';

/** Odaktaki öğe; odak hiçbir yerde değilse `null`. */
export function focusedElement(): HTMLElement | null {
  const active = document.activeElement;
  return active instanceof HTMLElement && active !== document.body ? active : null;
}

/** Menü öğesinin yerine menünün düğmesi: menü pencere açılırken kapanır, öğe kalkar (Radix menüyü düğmesiyle adlandırır). */
function menuButton(element: HTMLElement | null): HTMLElement | null {
  const id = element?.closest('[role="menu"]')?.getAttribute('aria-labelledby');
  const owner = id ? document.getElementById(id) : null;
  return owner ? menuButton(owner) : element;
}

export function focusPlace(from: HTMLElement | null): FocusPlace {
  const opener = menuButton(from);
  const around: { element: HTMLElement; region: boolean; peers: readonly HTMLElement[] }[] = [];
  let element = opener?.closest<HTMLElement>(`${REGION}, ${ITEM}`);
  while (element) {
    around.push({
      element,
      region: element.matches(REGION),
      peers: element.matches(ITEM) ? peersOf(element) : [],
    });
    element = element.parentElement?.closest<HTMLElement>(`${REGION}, ${ITEM}`);
  }
  return { opener, around, path: location.pathname };
}

/** Listedeki öteki öğeler: önce sonrakiler, sonra en yakından başlayarak öncekiler. */
function peersOf(item: HTMLElement): HTMLElement[] {
  const all = [...(item.parentElement?.children ?? [])].filter(
    (el): el is HTMLElement => el instanceof HTMLElement && el.tagName === item.tagName,
  );
  const index = all.indexOf(item);
  return [...all.slice(index + 1), ...all.slice(0, index).reverse()];
}

/**
 * Odağı açan öğeye verir; öğe devre dışı, gizli ya da DOM'dan gitmişse listedeki komşusuna (satırı da gittiyse) ya da
 * en yakın görünen bölümüne, o da yoksa `main`'e. Odak bu arada başka bir öğeye geçtiyse (ör. formun hata özeti)
 * yerinde bırakılır; sayfa değiştiyse yeni sayfanın odağına karışılmaz.
 */
export function returnFocus(place: FocusPlace): void {
  if (focusedElement() || location.pathname !== place.path) return;
  const opener = place.opener?.isConnected ? place.opener : redrawn(place);
  opener?.focus();
  if (opener && document.activeElement === opener) keepUntilMoved({ ...place, opener });
  else focusNearest(place);
}

/** Satırı yerinde, kendisi yeniden kurulmuş öğe (tablo hücresi yeniden çizilir): aynı satırdaki tek eşi. */
function redrawn({ opener, around }: FocusPlace): HTMLElement | undefined {
  const row = around[0]?.element;
  if (!opener || !row?.isConnected) return undefined;
  const same = [...row.querySelectorAll<HTMLElement>(opener.tagName)].filter(
    (el) =>
      el.textContent === opener.textContent &&
      ['href', 'aria-label'].every((name) => el.getAttribute(name) === opener.getAttribute(name)),
  );
  return same.length === 1 ? same[0] : undefined;
}

const present = (element: HTMLElement) => element.isConnected && isDisplayed(element);

function focusNearest({ around }: FocusPlace) {
  let target: HTMLElement | null | undefined;
  for (const { element, region, peers } of around) {
    if (!element.isConnected) target = peers.find(present);
    else if (region && present(element)) target = element;
    if (target) break;
  }
  target ??= visibleMain();
  // Sayfa kaymaz: bölüm ekrandan uzun olabilir.
  if (target) focusMain(target, { preventScroll: true });
}

/**
 * Pencerenin eylemi bitince açan düğme kalkabilir (kayıt silinir, sayfa yeniden okunur, onay sorusu kapanır): odak
 * hâlâ ondaysa en yakın yere geçer. Okur odağı kendi taşıdıysa ya da sayfa değiştiyse karışılmaz.
 */
function keepUntilMoved(place: FocusPlace & { opener: HTMLElement }) {
  const observer = new MutationObserver(() => {
    if (document.activeElement === place.opener) return;
    observer.disconnect();
    if (!place.opener.isConnected) returnFocus(place);
  });
  observer.observe(document.body, { childList: true, subtree: true });
}
