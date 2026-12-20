'use client';

import { createContext, type ReactNode, use, useCallback, useMemo, useState } from 'react';

import { themeAttribute, themeColors, themeCookie, type ThemeChoice } from './theme';

type ThemeState = { choice: ThemeChoice; setChoice: (choice: ThemeChoice) => void };

const ThemeContext = createContext<ThemeState | null>(null);

/**
 * Tema tercihinin istemci durumu (WEB-183). Başlangıç değeri sunucunun çerezden okuduğu tercihtir (`readThemeChoice`;
 * `<html data-theme>` ile aynı, hidrasyon uyuşur). Seçim çerezi yazar, `<html data-theme>`'i hemen değiştirir
 * (yenileme yok) ve tarayıcı çubuğu rengini (`<meta name="theme-color">`, React `<head>`'e taşır) seçimle günceller.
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
      document.cookie = themeCookie(next, window.location.protocol === 'https:');
    } catch {
      // Çerezler kapalıysa seçim yalnız bu sayfada geçerli olur.
    }
    const value = themeAttribute(next);
    if (value) document.documentElement.dataset.theme = value;
    else delete document.documentElement.dataset.theme;
    setState(next);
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
