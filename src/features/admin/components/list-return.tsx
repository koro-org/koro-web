'use client';

import {
  createContext,
  type MouseEvent,
  type ReactNode,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';

import { Link } from '@/i18n/navigation';

export type ListSource = {
  path: string;
  /** Yalnız liste sayfasında doğrulanmış, adreste kullanılabilir süzgeçler. */
  query: Record<string, string | undefined>;
  label?: string;
};

type Origin = {
  list: string;
  href: string;
  label?: string;
  target: string;
  entry?: string;
  depth: number;
};

const ReturnContext = createContext<{ origin?: Origin; remember: (origin: Origin) => void } | null>(
  null,
);

/** Yalnız bu yönetim oturumu. Form değerleri, imleç ve sonuçlar kendi bileşenlerinde kalır. */
export function ListReturnProvider({ children }: { children: ReactNode }) {
  const [origin, remember] = useState<Origin>();
  return <ReturnContext value={{ origin, remember }}>{children}</ReturnContext>;
}

function plainClick(event: MouseEvent) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.shiftKey
  );
}

/**
 * Next, geri/ileri geçişinde listeyi ek sayfalarıyla birlikte React Activity içinde saklar.
 * Aynı satır ana liste ve arama sonuçlarında bulunabilir. Gerçek bağlantıya odaklan.
 */
export function ListMain({ source, children }: { source: ListSource; children: ReactNode }) {
  const context = useContext(ReturnContext);
  const position = useRef<{ link: HTMLAnchorElement; top: number; entry?: string }>(null);

  function capture(event: MouseEvent<HTMLElement>) {
    if (!plainClick(event) || !(event.target instanceof Element)) return;
    const link = event.target.closest('a');
    if (
      !link ||
      link.target ||
      link.origin !== window.location.origin ||
      !link.pathname.startsWith(window.location.pathname + '/')
    ) {
      return;
    }
    const entry = window.navigation?.currentEntry?.key;
    position.current = { link, top: window.scrollY, entry };
    const filters = new URLSearchParams();
    for (const [name, value] of Object.entries(source.query)) {
      if (value) filters.set(name, value);
    }
    context?.remember({
      list: source.path,
      href: filters.size ? source.path + '?' + filters : source.path,
      label: source.label,
      target: link.pathname,
      entry,
      depth: window.history.length,
    });
  }

  useEffect(() => {
    const pos = position.current;
    if (!pos || (pos.entry && pos.entry !== window.navigation.currentEntry?.key)) return;
    const frame = requestAnimationFrame(() => {
      if (!pos.link.isConnected) return;
      pos.link.focus({ preventScroll: true });
      window.scrollTo({ top: pos.top, behavior: 'instant' });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <main id="main" onClickCapture={capture}>
      {children}
    </main>
  );
}

function subscribe(onChange: () => void) {
  window.navigation?.addEventListener('currententrychange', onChange);
  window.addEventListener('popstate', onChange);
  return () => {
    window.navigation?.removeEventListener('currententrychange', onChange);
    window.removeEventListener('popstate', onChange);
  };
}

function previousEntry() {
  const nav = window.navigation;
  return nav?.currentEntry ? nav.entries()[nav.currentEntry.index - 1] : undefined;
}

/** Doğrudan açılışta veya başka bir yerden gelindiğinde listenin varsayılan adresi. */
export function useListReturn(path: string) {
  const origin = useContext(ReturnContext)?.origin;
  const matches = useSyncExternalStore(
    subscribe,
    () =>
      origin?.list === path &&
      origin.target === window.location.pathname &&
      (!origin.entry || previousEntry()?.key === origin.entry),
    () => false,
  );
  return {
    href: matches && origin ? origin.href : path,
    label: matches ? origin?.label : undefined,
    canGoBack: () => {
      if (!matches || !origin || origin.target !== window.location.pathname) return false;
      // Eski tarayıcılarda aynı oturumdaki bağlantının tek bir yeni giriş açtığını denetle.
      // Geçmiş kısalmışsa ya da doluysa doğrulanmış süzgeçli bağlantıya bırak.
      return origin.entry
        ? previousEntry()?.key === origin.entry
        : window.history.length === origin.depth + 1;
    },
  };
}

export function ListReturnLink({
  href,
  label,
  className,
}: {
  href: string;
  label: string;
  className: string;
}) {
  const back = useListReturn(href);
  return (
    <Link
      href={back.href}
      className={className}
      onClick={(event) => {
        // Yalnız doğrulanmış, bitişik liste kaydına dön. Diğer tıklamalarda normal bağlantı.
        if (!plainClick(event) || !back.canGoBack()) return;
        event.preventDefault();
        window.history.back();
      }}
    >
      {back.label ?? label}
    </Link>
  );
}
