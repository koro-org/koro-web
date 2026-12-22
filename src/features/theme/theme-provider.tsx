'use client';

import {
  createContext,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from 'react';

import { hasPlainCookie } from '@/lib/site-cookie';

import {
  parseThemeCookie,
  THEME_COOKIE,
  themeAttribute,
  themeColors,
  themeCookies,
  type ThemeChoice,
} from './theme';

type ThemeState = { choice: ThemeChoice; setChoice: (choice: ThemeChoice) => void };

const ThemeContext = createContext<ThemeState | null>(null);

const isHttps = () => window.location.protocol === 'https:';

function write(choice: ThemeChoice) {
  for (const line of themeCookies(choice, isHttps())) document.cookie = line;
}

/**
 * Tema tercihinin istemci durumu (WEB-183). Başlangıç değeri sunucunun çerezden okuduğu tercihtir (`readThemeChoice`;
 * `<html data-theme>` ile aynı, hidrasyon uyuşur). Seçim çerezi yazar, `<html data-theme>`'i hemen değiştirir
 * (yenileme yok) ve tarayıcı çubuğu rengini (`<meta name="theme-color">`, React `<head>`'e taşır) seçimle günceller.
 * Eski adlı çerezi sunucu da okur (ilk boyama aynı kalır), açılışta yeni ada taşınır (WEB-223).
 */
export function ThemeProvider({
  initial,
  children,
}: {
  initial: ThemeChoice;
  children: ReactNode;
}) {
  const [choice, setState] = useState(initial);
  const setChoice = useCallback((next: ThemeChoice) => {
    try {
      write(next);
    } catch {
      // Çerezler kapalıysa seçim yalnız bu sayfada geçerli olur.
    }
    const value = themeAttribute(next);
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
    setState(next);
  }, []);
  useEffect(() => {
    try {
      if (isHttps() && hasPlainCookie(document.cookie, THEME_COOKIE)) {
        write(parseThemeCookie(document.cookie));
      }
    } catch {
      // Çerezler kapalı: taşınacak tercih de yok.
    }
  }, []);
  const state = useMemo(() => ({ choice, setChoice }), [choice, setChoice]);
  return (
    <ThemeContext value={state}>
      {themeColors(choice).map(({ media, color }) => (
        <meta key={media ?? 'all'} name="theme-color" media={media} content={color} />
      ))}
      {children}
    </ThemeContext>
  );
}

/** Sağlayıcı dışında (birim testi, önizleme) seçici yine çizilir; seçim yalnız sağlayıcıyla saklanır. */
export function useTheme(): ThemeState {
  return use(ThemeContext) ?? FALLBACK;
}

const FALLBACK: ThemeState = { choice: 'sistem', setChoice: () => undefined };
